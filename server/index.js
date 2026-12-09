/**
 * ForensicAI — Express.js Backend Server
 *
 * Central Node.js backend providing:
 * - Secure server-side AI inference proxy & orchestration (Gemini 2.5 Flash + Groq)
 * - Persistent forensic case & scenario storage
 * - UFDR / UFDRX binary container ingestion & normalization
 * - Investigator authentication sessions & live statistics
 * - Tamper-evident audit logging & SHA-256 cryptographic hashing
 * - Production static serving for the compiled React frontend (dist/)
 */

import "dotenv/config";
import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { Buffer } from "node:buffer";
import { fileURLToPath } from "url";

import { processUfdrUpload, MAX_UPLOAD_BYTES } from "./ufdrBackendService.js";
import {
  initStore,
  getAllCases,
  getCaseById,
  saveAllCases,
  upsertCase,
  getScenarioFile,
  getAuditLogs,
  addAuditLog,
  createSession,
  getSession,
  deleteSession,
  getInvestigatorProfile,
  computeInvestigatorStats
} from "./storeService.js";
import {
  initAIService,
  getAIStatus,
  analyzeForensicQuery,
  generateDetailedReport,
  chatWithAI,
  getScreenGuidance,
  parseAndStructureCaseWithAI
} from "./aiService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");

const PORT = Number(process.env.PORT || 3001);

export function createApp() {
  initStore();
  initAIService();

  const app = express();

  app.use(cors());

  // ─── Binary UFDR Multipart Upload (must precede JSON body parsers) ───
  app.post("/api/upload-ufdr", async (req, res) => {
    try {
      const chunks = [];
      let totalLength = 0;
      let aborted = false;

      req.on("data", (chunk) => {
        if (aborted) return;
        totalLength += chunk.length;
        if (totalLength > MAX_UPLOAD_BYTES) {
          aborted = true;
          res.status(413).json({
            success: false,
            error: "Uploaded file exceeds 500MB size limit."
          });
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });

      req.on("end", async () => {
        if (aborted) return;
        try {
          const fullBuffer = Buffer.concat(chunks);
          const contentType = req.headers["content-type"] || "";
          let fileBuffer = fullBuffer;
          let fileName = req.headers["x-file-name"] || "extraction.ufdr";

          if (contentType.includes("multipart/form-data")) {
            const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
            if (boundaryMatch) {
              const boundary = boundaryMatch[1] || boundaryMatch[2];
              const headerStr = fullBuffer.slice(0, 4096).toString("utf8");
              const filenameMatch = headerStr.match(/filename="([^"]+)"/i);
              if (filenameMatch) {
                fileName = filenameMatch[1];
              }

              const headerEndIndex = fullBuffer.indexOf(Buffer.from("\r\n\r\n"));
              if (headerEndIndex !== -1) {
                const bodyStart = headerEndIndex + 4;
                const bodyEnd = fullBuffer.indexOf(Buffer.from(`\r\n--${boundary}`), bodyStart);
                fileBuffer =
                  bodyEnd !== -1
                    ? fullBuffer.slice(bodyStart, bodyEnd)
                    : fullBuffer.slice(bodyStart);
              }
            }
          }

          const result = await processUfdrUpload(fileBuffer, fileName);
          if (result.success && result.case) {
            const caseId = result.case.id || `ufdr_${Date.now()}`;
            result.case.id = caseId;
            result.case.isExternalUfdr = true;
            upsertCase(caseId, result.case);

            addAuditLog({
              action: "Backend UFDR Ingestion",
              details: `Parsed '${fileName}' (${result.summary?.totalArtifacts || 0} artifacts) and persisted case '${caseId}'.`,
              actor: req.headers["x-actor"] || "system",
              role: req.headers["x-role"] || "Investigator",
              caseName: result.case.name || fileName
            });
          }

          res.status(result.success ? 200 : 400).json(result);
        } catch (parseErr) {
          res.status(500).json({ success: false, error: parseErr.message });
        }
      });

      req.on("error", (err) => {
        if (!aborted) {
          res.status(500).json({ success: false, error: err.message });
        }
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Serverless safety guard when platform pre-parses JSON req.body
  app.use((req, res, next) => {
    if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
      req._body = true;
    }
    next();
  });

  // Large JSON limit for full forensic case timelines
  app.use(express.json({ limit: "50mb" }));

  // ─── API Index & Health Status ───
  app.get(["/api", "/api/"], (req, res) => {
    const aiStatus = getAIStatus();
    const host = req.headers.host;
    const protocol = req.headers["x-forwarded-proto"] || (host && host.includes("localhost") ? "http" : "https");
    res.json({
      service: "ForensicAI Backend API",
      status: "online",
      backend: "Express.js / Node.js",
      aiAvailable: aiStatus.available,
      frontendUrl: host ? `${protocol}://${host}/` : "http://localhost:5173/",
      endpoints: {
        status: "GET /api/status",
        aiStatus: "GET /api/ai/status",
        cases: "GET /api/cases",
        scenarios: "GET /api/scenarios/:fileName",
        uploadUfdr: "POST /api/upload-ufdr",
        auditLogs: "GET /api/audit-logs",
        investigatorStats: "GET /api/investigator/stats",
        login: "POST /api/auth/login",
        aiQuery: "POST /api/ai/query",
        aiReport: "POST /api/ai/report",
        aiChat: "POST /api/ai/chat"
      },
      timestamp: new Date().toISOString()
    });
  });

  app.get("/api/status", (req, res) => {
    const aiStatus = getAIStatus();
    res.json({
      status: "online",
      backend: "Express.js / Node.js",
      parser: "ForensicAI UFDR Extraction Engine v2.5.0",
      aiAvailable: aiStatus.available,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString()
    });
  });

  // ─── Authentication & Investigator Sessions ───
  app.post("/api/auth/login", (req, res) => {
    try {
      const { username, role, password, twoFactorToken } = req.body || {};
      const session = createSession({ username, role, password, twoFactorToken });
      addAuditLog({
        action: "Authentication",
        details: `User authenticated via backend session API with role: ${session.role}.`,
        actor: session.username,
        role: session.role,
        caseName: "None"
      });
      res.json({
        success: true,
        sessionToken: session.token,
        user: {
          username: session.username,
          role: session.role,
          profile: session.profile
        }
      });
    } catch (err) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    const token = req.headers["x-session-token"] || req.body?.sessionToken;
    const session = getSession(token);
    deleteSession(token);
    addAuditLog({
      action: "Authentication",
      details: "User logged out / backend session terminated.",
      actor: session?.username || req.body?.username || "agent_jenkins",
      role: session?.role || req.body?.role || "Investigator",
      caseName: "None"
    });
    res.json({ success: true });
  });

  app.get("/api/auth/session", (req, res) => {
    const token = req.headers["x-session-token"];
    const session = getSession(token);
    if (!session) {
      return res.status(401).json({ authenticated: false });
    }
    return res.json({
      authenticated: true,
      user: {
        username: session.username,
        role: session.role,
        profile: session.profile
      }
    });
  });

  app.get("/api/investigator/profile", (req, res) => {
    const token = req.headers["x-session-token"];
    const session = getSession(token);
    const username = req.query.username || session?.username || "agent_jenkins";
    const role = req.query.role || session?.role || "Investigator";
    res.json({
      profile: getInvestigatorProfile(String(username), String(role))
    });
  });

  app.get("/api/investigator/stats", (req, res) => {
    try {
      const stats = computeInvestigatorStats();
      res.json({ success: true, stats });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // ─── Cases & Demo Scenarios ───
  app.get("/api/cases", (req, res) => {
    try {
      res.json({ success: true, cases: getAllCases() });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get("/api/cases/:id", (req, res) => {
    const caseObj = getCaseById(req.params.id);
    if (!caseObj) {
      return res.status(404).json({ success: false, error: "Case not found." });
    }
    return res.json({ success: true, case: caseObj });
  });

  app.put("/api/cases", (req, res) => {
    try {
      const { cases } = req.body || {};
      const saved = saveAllCases(cases);
      res.json({ success: true, count: Object.keys(saved).length });
    } catch (err) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post("/api/cases", (req, res) => {
    try {
      const { id, caseData } = req.body || {};
      if (!caseData) {
        return res.status(400).json({ success: false, error: "Missing caseData." });
      }
      const targetId = id || caseData.id || `case_${Date.now()}`;
      const saved = upsertCase(targetId, { ...caseData, id: targetId });
      return res.json({ success: true, id: targetId, case: saved });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get("/api/scenarios/:fileName", (req, res) => {
    const data = getScenarioFile(req.params.fileName);
    if (!data) {
      return res.status(404).json({ success: false, error: "Scenario file not found." });
    }
    return res.json(data);
  });

  // ─── Audit Logs ───
  app.get("/api/audit-logs", (req, res) => {
    try {
      res.json({ success: true, logs: getAuditLogs() });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post("/api/audit-logs", (req, res) => {
    try {
      const record = addAuditLog(req.body || {});
      res.status(201).json({ success: true, log: record });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // ─── Cryptographic Hashing ───
  app.post("/api/crypto/hash", (req, res) => {
    try {
      const { text = "", algo = "SHA-256" } = req.body || {};
      const normalizedAlgo = String(algo).toLowerCase().replace(/[^a-z0-9]/g, "");
      const supported = ["sha256", "sha384", "sha512", "md5"];
      const hashAlgo = supported.includes(normalizedAlgo) ? normalizedAlgo : "sha256";
      const digest = crypto.createHash(hashAlgo).update(String(text), "utf8").digest("hex");
      res.json({ success: true, algo: hashAlgo.toUpperCase(), hash: digest });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // ─── AI Engine Endpoints (Server-Side Gemini & Groq) ───
  app.get("/api/ai/status", (req, res) => {
    res.json(getAIStatus());
  });

  app.post("/api/ai/query", async (req, res) => {
    try {
      const { query, caseData, caseId } = req.body || {};
      const targetCase = caseData || (caseId ? getCaseById(caseId) : null);
      if (!query || !targetCase) {
        return res.status(400).json({ success: false, error: "Both query and caseData (or caseId) are required." });
      }
      const result = await analyzeForensicQuery(query, targetCase);
      return res.json({ success: true, result, aiStatus: getAIStatus() });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post("/api/ai/report", async (req, res) => {
    try {
      const { caseData, caseId, queryHistory = [], appendedItems = [], username, userRole } = req.body || {};
      const targetCase = caseData || (caseId ? getCaseById(caseId) : null);
      if (!targetCase) {
        return res.status(400).json({ success: false, error: "caseData (or caseId) is required." });
      }
      const report = await generateDetailedReport(targetCase, queryHistory, appendedItems, username, userRole);
      return res.json({ success: true, report, aiStatus: getAIStatus() });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post("/api/ai/chat", async (req, res) => {
    try {
      const { message, caseData, caseId, conversationHistory = [] } = req.body || {};
      const targetCase = caseData || (caseId ? getCaseById(caseId) : null);
      if (!message) {
        return res.status(400).json({ success: false, error: "Message is required." });
      }
      const reply = await chatWithAI(message, targetCase, conversationHistory);
      return res.json({ success: true, reply, aiStatus: getAIStatus() });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post("/api/ai/guidance", async (req, res) => {
    try {
      const { screenName, caseData, caseId } = req.body || {};
      const targetCase = caseData || (caseId ? getCaseById(caseId) : null);
      const tip = await getScreenGuidance(screenName, targetCase);
      return res.json({ success: true, tip, aiStatus: getAIStatus() });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post("/api/ai/parse-case", async (req, res) => {
    try {
      const { fileName, fileText } = req.body || {};
      const parsed = await parseAndStructureCaseWithAI(fileName, fileText);
      return res.json({ success: !!parsed, case: parsed });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // ─── JSON 404 for unknown /api routes ───
  app.use("/api", (req, res) => {
    res.status(404).json({
      success: false,
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
      hint: "Visit /api or /api/status for available endpoints."
    });
  });

  // ─── Serve Built Frontend in Production ───
  if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get(/^(?!\/api).*/, (req, res) => {
      res.sendFile(path.join(DIST_DIR, "index.html"));
    });
  }

  return app;
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMainModule) {
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`\n==================================================`);
    console.log(`  ForensicAI Backend Server listening on port ${PORT}`);
    console.log(`  API Base URL: http://localhost:${PORT}/api`);
    console.log(`==================================================\n`);
  });
}
