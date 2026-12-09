import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "forensicai_server_test_"));
process.env.FORENSIC_DATA_DIR = tempDataDir;

const { createApp } = await import("./index.js");

describe("ForensicAI Express Backend Server", () => {
  let server;
  let baseUrl;

  beforeAll(async () => {
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    fs.rmSync(tempDataDir, { recursive: true, force: true });
  });

  it("GET /api and GET /api/status return online Express backend health", async () => {
    const rootRes = await fetch(`${baseUrl}/api`);
    expect(rootRes.status).toBe(200);
    const rootData = await rootRes.json();
    expect(rootData.status).toBe("online");
    expect(rootData.endpoints).toBeDefined();

    const res = await fetch(`${baseUrl}/api/status`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.status).toBe("online");
    expect(data.backend).toContain("Express");
  });

  it("GET /api/cases returns seeded forensic scenarios", async () => {
    const res = await fetch(`${baseUrl}/api/cases`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(Object.keys(data.cases).length).toBeGreaterThanOrEqual(4);
  });

  it("POST /api/auth/login, GET /api/auth/session, and POST /api/auth/logout manage sessions", async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "agent_jenkins",
        role: "Investigator",
        password: "secret",
        twoFactorToken: "123456"
      })
    });
    expect(loginRes.status).toBe(200);
    const loginData = await loginRes.json();
    expect(loginData.success).toBe(true);
    expect(loginData.sessionToken).toBeTruthy();

    const sessionRes = await fetch(`${baseUrl}/api/auth/session`, {
      headers: { "x-session-token": loginData.sessionToken }
    });
    expect(sessionRes.status).toBe(200);
    const sessionData = await sessionRes.json();
    expect(sessionData.authenticated).toBe(true);
    expect(sessionData.user.username).toBe("agent_jenkins");

    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { "x-session-token": loginData.sessionToken }
    });
    expect(logoutRes.status).toBe(200);

    const expiredRes = await fetch(`${baseUrl}/api/auth/session`, {
      headers: { "x-session-token": loginData.sessionToken }
    });
    expect(expiredRes.status).toBe(401);
  });

  it("POST /api/audit-logs and GET /api/audit-logs persist audit entries", async () => {
    const postRes = await fetch(`${baseUrl}/api/audit-logs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "Backend Test Action",
        details: "Verified server-side audit persistence",
        actor: "agent_jenkins",
        role: "Investigator",
        caseName: "CryptShepherd"
      })
    });
    expect(postRes.status).toBe(201);
    const postData = await postRes.json();
    expect(postData.log.checksum).toMatch(/^[a-f0-9]{64}$/);

    const getRes = await fetch(`${baseUrl}/api/audit-logs`);
    expect(getRes.status).toBe(200);
    const getData = await getRes.json();
    expect(getData.logs.some((l) => l.action === "Backend Test Action")).toBe(true);
  });

  it("GET /api/investigator/stats computes stats from persisted cases and logs", async () => {
    const res = await fetch(`${baseUrl}/api/investigator/stats`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.stats.evidenceProcessed).toBeGreaterThan(0);
    expect(Array.isArray(data.stats.monthlyActivity)).toBe(true);
  });

  it("POST /api/crypto/hash computes SHA-256 checksum via Node crypto", async () => {
    const res = await fetch(`${baseUrl}/api/crypto/hash`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "ForensicAI Evidence", algo: "SHA-256" })
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.hash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("POST /api/upload-ufdr ingests synthetic_case.ufdr and persists parsed case", async () => {
    const fixturePath = path.resolve(process.cwd(), "fixtures", "synthetic_case.ufdr");
    const buffer = fs.readFileSync(fixturePath);
    const formData = new FormData();
    formData.append("file", new Blob([buffer]), "synthetic_case.ufdr");

    const uploadRes = await fetch(`${baseUrl}/api/upload-ufdr`, {
      method: "POST",
      body: formData
    });
    expect(uploadRes.status).toBe(200);
    const uploadData = await uploadRes.json();
    expect(uploadData.success).toBe(true);
    expect(uploadData.case.isExternalUfdr).toBe(true);
    expect(uploadData.summary.totalArtifacts).toBeGreaterThan(0);

    const caseRes = await fetch(`${baseUrl}/api/cases/${encodeURIComponent(uploadData.case.id)}`);
    expect(caseRes.status).toBe(200);
  });

  it("GET /api/ai/status and POST /api/ai/query respond through backend AI service", { timeout: 30000 }, async () => {
    const statusRes = await fetch(`${baseUrl}/api/ai/status`);
    expect(statusRes.status).toBe(200);
    const statusData = await statusRes.json();
    expect(statusData.models.gemini).toBeDefined();
    expect(statusData.models.groqChat).toBeDefined();

    const casesRes = await fetch(`${baseUrl}/api/cases`);
    const { cases } = await casesRes.json();
    const firstCase = Object.values(cases)[0];

    const queryRes = await fetch(`${baseUrl}/api/ai/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "BTC", caseData: firstCase })
    });
    expect(queryRes.status).toBe(200);
    const queryData = await queryRes.json();
    expect(queryData.success).toBe(true);
    expect(queryData.result.summary).toBeTruthy();
  });
});
