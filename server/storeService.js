/**
 * ForensicAI — Backend Persistent Store & Session Service
 *
 * Manages server-side persistence for:
 * - Forensic cases (seeded from public/forensic_scenarios/*.json + uploaded UFDRs)
 * - Cryptographically timestamped audit logs
 * - Investigator authentication sessions & live statistics
 */

import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { SCENARIOS } from "../src/ufdr_scenarios.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_DIR =
  process.env.FORENSIC_DATA_DIR ||
  (process.env.VERCEL ? path.join(os.tmpdir(), "forensicai_data") : path.join(__dirname, "data"));
const CASES_FILE = path.join(DATA_DIR, "cases.json");
const AUDIT_FILE = path.join(DATA_DIR, "audit_logs.json");
const SESSIONS_FILE = path.join(DATA_DIR, "sessions.json");
const SCENARIOS_DIR = path.join(ROOT_DIR, "public", "forensic_scenarios");

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`[StoreService] Failed reading ${path.basename(filePath)}:`, err.message);
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  ensureDataDir();
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, filePath);
}

/**
 * Seed initial cases from public/forensic_scenarios/*.json or SCENARIOS fallback
 */
function buildInitialCases() {
  const seeded = {};
  const scenarioFiles = {
    crypt_shepherd: "crypt_shepherd_ufdr.json",
    blue_lotus: "blue_lotus_ufdr.json",
    phish_hook: "phish_hook_ufdr.json",
    project_aegis: "project_aegis_ufdr.json"
  };

  for (const [key, fileName] of Object.entries(scenarioFiles)) {
    const scenarioPath = path.join(SCENARIOS_DIR, fileName);
    const parsed = readJsonSafe(scenarioPath, null);
    if (parsed) {
      seeded[key] = parsed;
    } else if (SCENARIOS[key]) {
      seeded[key] = SCENARIOS[key];
    }
  }

  // Ensure all SCENARIOS keys are available
  for (const [key, value] of Object.entries(SCENARIOS)) {
    if (!seeded[key]) {
      seeded[key] = value;
    }
  }

  return seeded;
}

export function initStore() {
  ensureDataDir();
  if (!fs.existsSync(CASES_FILE)) {
    const initial = buildInitialCases();
    writeJsonSafe(CASES_FILE, initial);
    console.log(`[StoreService] Seeded ${Object.keys(initial).length} forensic cases into ${CASES_FILE}`);
  }
  if (!fs.existsSync(AUDIT_FILE)) {
    writeJsonSafe(AUDIT_FILE, []);
  }
  if (!fs.existsSync(SESSIONS_FILE)) {
    writeJsonSafe(SESSIONS_FILE, {});
  }
}

// ─── Cases Persistence ───
export function getAllCases() {
  initStore();
  return readJsonSafe(CASES_FILE, {});
}

export function getCaseById(caseId) {
  const cases = getAllCases();
  return cases[caseId] || null;
}

export function saveAllCases(casesMap) {
  initStore();
  if (!casesMap || typeof casesMap !== "object") {
    throw new Error("Invalid cases payload.");
  }
  writeJsonSafe(CASES_FILE, casesMap);
  return casesMap;
}

export function upsertCase(caseId, caseObj) {
  const cases = getAllCases();
  cases[caseId] = caseObj;
  writeJsonSafe(CASES_FILE, cases);
  return caseObj;
}

export function getScenarioFile(fileName) {
  const safeName = path.basename(fileName);
  const scenarioPath = path.join(SCENARIOS_DIR, safeName);
  const data = readJsonSafe(scenarioPath, null);
  if (data) return data;

  // Fallback to SCENARIOS map if filename starts with a known scenario key
  const key = safeName.replace(/_ufdr\.json$/i, "");
  if (SCENARIOS[key]) return SCENARIOS[key];
  return null;
}

// ─── Audit Logs Persistence ───
export function getAuditLogs() {
  initStore();
  const logs = readJsonSafe(AUDIT_FILE, []);
  return [...logs].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
}

export function addAuditLog(entry) {
  initStore();
  const logs = readJsonSafe(AUDIT_FILE, []);
  const timestamp = new Date().toISOString();
  const record = {
    id: `audit_${crypto.randomBytes(6).toString("hex")}`,
    action: entry?.action || "System Event",
    details: entry?.details || "",
    actor: entry?.actor || "system",
    role: entry?.role || "Investigator",
    caseName: entry?.caseName || "None",
    timestamp
  };
  record.checksum = crypto
    .createHash("sha256")
    .update(`${record.id}|${record.timestamp}|${record.action}|${record.actor}|${record.details}`)
    .digest("hex");

  logs.push(record);
  // Keep latest 5000 entries to bound disk growth
  const bounded = logs.length > 5000 ? logs.slice(-5000) : logs;
  writeJsonSafe(AUDIT_FILE, bounded);
  return record;
}

// ─── Authentication & Investigator Profile / Stats ───
export function createSession({ username, role, password, twoFactorToken }) {
  initStore();
  const cleanUser = String(username || "").trim();
  if (!cleanUser) {
    throw new Error("Investigator handle is required.");
  }
  if (!password || String(password).length < 1) {
    throw new Error("Access pin / password is required.");
  }
  if (twoFactorToken && !/^\d{6}$/.test(String(twoFactorToken))) {
    throw new Error("2FA Authorization Token must be 6 digits when provided.");
  }

  const token = crypto.randomBytes(24).toString("hex");
  const sessions = readJsonSafe(SESSIONS_FILE, {});
  const profile = getInvestigatorProfile(cleanUser, role);

  const session = {
    token,
    username: cleanUser,
    role: role || "Investigator",
    profile,
    createdAt: new Date().toISOString(),
    lastActiveAt: new Date().toISOString()
  };

  sessions[token] = session;
  writeJsonSafe(SESSIONS_FILE, sessions);
  return session;
}

export function getSession(token) {
  if (!token) return null;
  initStore();
  const sessions = readJsonSafe(SESSIONS_FILE, {});
  return sessions[token] || null;
}

export function deleteSession(token) {
  if (!token) return false;
  initStore();
  const sessions = readJsonSafe(SESSIONS_FILE, {});
  if (sessions[token]) {
    delete sessions[token];
    writeJsonSafe(SESSIONS_FILE, sessions);
    return true;
  }
  return false;
}

export function getInvestigatorProfile(username = "agent_jenkins", role = "Investigator") {
  const displayName = username === "agent_jenkins"
    ? "Agent Jenkins"
    : username.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const roleMap = {
    Investigator: "Senior Digital Forensics Investigator",
    Analyst: "Lead Forensic Data Analyst",
    Admin: "Forensic Systems Administrator",
    Supervisor: "Cyber Crime Unit Supervisor"
  };

  return {
    name: displayName,
    avatar: "🕵️",
    designation: roleMap[role] || "Senior Digital Forensics Investigator",
    employeeId: "DFI-2048",
    department: "Cyber Crime Investigation Unit",
    experience: "8 Years",
    securityClearance: "Level 5 (Highest)",
    location: "Digital Forensics Lab - HQ",
    email: `${username.toLowerCase().replace(/[^a-z0-9]/g, ".")}@forensicai.local`,
    status: "Active"
  };
}

export function computeInvestigatorStats() {
  const casesMap = getAllCases();
  const logs = getAuditLogs();
  const caseList = Object.values(casesMap);

  const isCompletedStatus = (status = "") => {
    const s = String(status).toLowerCase();
    return s.includes("complete") || s.includes("closed") || s.includes("solved");
  };

  const completedCases = caseList.filter((c) => isCompletedStatus(c.status)).length;
  const active = caseList.length - completedCases;

  // Real evidence artifacts count across all stored cases
  let totalEvidence = 0;
  caseList.forEach((c) => {
    const artifactCount =
      c.metrics?.totalArtifacts ||
      ((c.timeline?.length || 0) + (c.anomalies?.length || 0));
    totalEvidence += artifactCount;
  });

  // Real reports count from persisted audit logs (generated + exported)
  const reportActionsCount = logs.filter(
    (log) => log.action === "Report Exported" || log.action === "Report Generation"
  ).length;

  // Real completion / analysis rate across stored cases
  const analyzedOrCompleted = caseList.filter(
    (c) => isCompletedStatus(c.status) || (c.timeline?.length || 0) > 0
  ).length;
  const calculatedSuccessRate =
    caseList.length > 0
      ? parseFloat(((analyzedOrCompleted / caseList.length) * 100).toFixed(1))
      : 0;

  // Compute average timeline span in days across cases with valid timestamps
  let spanDaysTotal = 0;
  let spanCasesCount = 0;
  caseList.forEach((c) => {
    const times = (c.timeline || [])
      .map((e) => new Date(e.timestamp).getTime())
      .filter((t) => !isNaN(t));
    if (times.length >= 2) {
      const spanDays = (Math.max(...times) - Math.min(...times)) / (1000 * 60 * 60 * 24);
      spanDaysTotal += Math.max(0.1, spanDays);
      spanCasesCount++;
    }
  });
  const avgTime = spanCasesCount > 0 ? parseFloat((spanDaysTotal / spanCasesCount).toFixed(1)) : 0;

  // Real category coverage/expertise percentage derived from stored cases & anomalies
  const countCategory = (keywords) => {
    if (caseList.length === 0) return 0;
    const matched = caseList.filter((c) => {
      const text = `${c.name || ""} ${c.description || ""} ${(c.anomalies || []).map((a) => `${a.category} ${a.description}`).join(" ")}`.toLowerCase();
      return keywords.some((kw) => text.includes(kw));
    });
    if (matched.length === 0) return 0;
    const processed = matched.filter((c) => (c.timeline?.length || 0) > 0 || isCompletedStatus(c.status));
    return Math.round((processed.length / matched.length) * 100);
  };

  // Real latest case from cases.json sorted by dateCreated
  const sortedByDate = [...caseList].sort(
    (a, b) => new Date(b.dateCreated || 0) - new Date(a.dateCreated || 0)
  );
  const latestCaseObj = sortedByDate[0] || null;
  const lastSolvedName = latestCaseObj ? latestCaseObj.name : "No cases loaded";
  const lastSolvedTime = latestCaseObj?.dateCreated
    ? new Date(latestCaseObj.dateCreated).toLocaleString()
    : "N/A";

  // Real monthly activity breakdown from case timelines & audit logs
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthCounts = new Array(12).fill(0);
  caseList.forEach((c) => {
    (c.timeline || []).forEach((ev) => {
      const d = new Date(ev.timestamp);
      if (!isNaN(d)) monthCounts[d.getMonth()] += 1;
    });
    if (c.dateCreated) {
      const d = new Date(c.dateCreated);
      if (!isNaN(d)) monthCounts[d.getMonth()] += 1;
    }
  });
  logs.forEach((log) => {
    const d = new Date(log.timestamp);
    if (!isNaN(d)) monthCounts[d.getMonth()] += 1;
  });

  const nonZeroMonths = monthNames
    .map((month, idx) => ({ month, count: monthCounts[idx] }))
    .filter((m) => m.count > 0);
  const monthlyActivityRaw = nonZeroMonths.length > 0
    ? nonZeroMonths.slice(-7)
    : monthNames.slice(0, 7).map((month) => ({ month, count: 0 }));
  const maxMonthCount = Math.max(1, ...monthlyActivityRaw.map((m) => m.count));
  const monthlyActivity = monthlyActivityRaw.map((m) => ({
    month: m.month,
    count: m.count,
    val: Math.round((m.count / maxMonthCount) * 85)
  }));

  return {
    totalCases: caseList.length,
    casesSolved: completedCases,
    activeCases: active,
    evidenceProcessed: totalEvidence,
    aiReportsGenerated: reportActionsCount,
    avgInvestigationTime: avgTime,
    successRate: calculatedSuccessRate,
    expertise: {
      malware: countCategory(["malware", "spyware", "trojan", "exfil", "git", "apk"]),
      fraud: countCategory(["fraud", "phish", "extort", "btc", "wallet", "crypto", "bank"]),
      insiderThreat: countCategory(["insider", "aegis", "competitor", "leak", "sandalwood"]),
      ransomware: countCategory(["ransom", "wipe", "delete", "encrypt", "lock"])
    },
    latestCase: {
      name: lastSolvedName,
      timestamp: lastSolvedTime
    },
    monthlyActivity,
    totalAuditLogs: logs.length,
    syncedAt: new Date().toISOString()
  };
}
