/**
 * ForensicAI — Backend-Connected AI Engine Client
 *
 * All AI inference (Gemini 2.5 Flash + Groq models) and prompt construction
 * execute securely on the Node.js Express backend (/api/ai/*), keeping API keys
 * off the browser bundle.
 */

export const GROQ_CHAT_CANDIDATES = [
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-120b",
  "llama-3.3-70b-versatile",
  "llama-3.1-70b-versatile",
  "llama3-70b-8192"
];

export const GROQ_GUIDE_CANDIDATES = [
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
  "allam-2-7b",
  "llama-3.1-8b-instant",
  "llama3-8b-8192"
];

export function getModelDisplayName(modelId) {
  if (!modelId) return "AI Assistant";
  if (modelId.includes("qwen")) return "Qwen 3.8 27B";
  if (modelId.includes("gpt-oss-120b")) return "GPT-OSS 120B";
  if (modelId.includes("gpt-oss-20b")) return "GPT-OSS 20B";
  if (modelId.includes("llama-3.3")) return "Llama 3.3 70B";
  if (modelId.includes("llama-3.1-70b") || modelId.includes("llama3-70b")) return "Llama 3.1 70B";
  if (modelId.includes("llama-3.1-8b") || modelId.includes("llama3-8b")) return "Llama 3.1 8B";
  return modelId.split("/").pop();
}

export let isAIAvailable = true;
export const aiModelsStatus = {
  gemini: { available: true, model: "Gemini 3.5 Flash Lite", role: "Deep Analysis & Reports", tokenLimit: "1M" },
  groqChat: { available: true, model: "Qwen 3.8 27B", role: "AI Chatbot (via Groq)", tokenLimit: "131K" },
  groqGuide: { available: true, model: "Qwen 3.8 27B", role: "Screen Guidance (via Groq)", tokenLimit: "131K" }
};

function syncAIStatus(statusPayload) {
  if (!statusPayload) return;
  if (typeof statusPayload.available === "boolean") {
    isAIAvailable = statusPayload.available;
  }
  if (statusPayload.models) {
    if (statusPayload.models.gemini) {
      Object.assign(aiModelsStatus.gemini, statusPayload.models.gemini);
    }
    if (statusPayload.models.groqChat) {
      Object.assign(aiModelsStatus.groqChat, statusPayload.models.groqChat);
    }
    if (statusPayload.models.groqGuide) {
      Object.assign(aiModelsStatus.groqGuide, statusPayload.models.groqGuide);
    }
  }
}

export async function fetchAIStatus() {
  try {
    const res = await fetch("/api/ai/status");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    syncAIStatus(data);
    return aiModelsStatus;
  } catch (err) {
    console.warn("[AI Client] Failed fetching backend AI status:", err.message);
    return aiModelsStatus;
  }
}

async function postAI(endpoint, body) {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    throw new Error(data.error || `Backend AI request failed (${res.status})`);
  }
  if (data.aiStatus) {
    syncAIStatus(data.aiStatus);
  }
  return data;
}

// 1. FORENSIC NLP QUERY — executed via backend /api/ai/query
export async function analyzeForensicQuery(query, caseData) {
  const data = await postAI("/api/ai/query", { query, caseData });
  return data.result;
}

// 2. COMPREHENSIVE REPORT — executed via backend /api/ai/report
export async function generateDetailedReport(caseData, queryHistory = [], appendedItems = [], username = "Investigator", userRole = "Investigator") {
  const data = await postAI("/api/ai/report", {
    caseData,
    queryHistory,
    appendedItems,
    username,
    userRole
  });
  return data.report;
}

// 3. AI CHATBOT — executed via backend /api/ai/chat
export async function chatWithAI(message, caseData, conversationHistory = []) {
  const data = await postAI("/api/ai/chat", {
    message,
    caseData,
    conversationHistory
  });
  return data.reply;
}

// 4. SCREEN GUIDANCE — executed via backend /api/ai/guidance
export async function getScreenGuidance(screenName, caseData) {
  if (!caseData) {
    return "Upload UFDR extraction files or select a mock scenario to begin forensic analysis.";
  }
  try {
    const data = await postAI("/api/ai/guidance", { screenName, caseData });
    return data.tip;
  } catch (err) {
    console.warn("[AI Client] Backend screen guidance unavailable:", err.message);
    return `Reviewing ${caseData?.name || "case"}. Check flagged contacts and anomaly counts for priority areas.`;
  }
}

// 5. PRESET BUILDER & CASE PARSING
const GENERALIZED_PRESETS = [
  {
    query: "Identify high-risk keywords (delete, wipe, btc, account, secure)",
    intent: "Detect suspicious messages and actions",
    translation: "SELECT * FROM chat_logs WHERE message LIKE '%delete%' OR message LIKE '%wipe%' OR message LIKE '%btc%' OR message LIKE '%account%'",
    summary: "Scanning timeline for suspicious keywords. Findings listed below.",
    sources: ["Extraction Messages"],
    confidence: 85,
    results: [],
    suggestions: ["Examine timing of delete commands", "Check location logs for coordination"]
  },
  {
    query: "Analyze location co-occurrences and proximity timestamps",
    intent: "Trace GPS and tower location pings",
    translation: "SELECT timestamp, actor, content FROM location_logs WHERE severity = 'Suspicious'",
    summary: "Extracted suspicious location markers matching co-occurrence or liaison coordinates.",
    sources: ["GPS Logs"],
    confidence: 90,
    results: [],
    suggestions: ["Cross-reference with co-located devices", "Analyze timing spikes"]
  },
  {
    query: "Detect anti-forensic activities (airplane mode, Sim changed)",
    intent: "Flag device status changes",
    translation: "SELECT * FROM system_logs WHERE content LIKE '%sim%' OR content LIKE '%airplane%' OR content LIKE '%dark%'",
    summary: "Checking timeline for device status logs, including Airplane mode triggers and SIM card switches.",
    sources: ["Device System Logs"],
    confidence: 95,
    results: [],
    suggestions: ["Verify alternative burner phone IDs", "Examine cellular tower register logs"]
  }
];

export function getCasePresets(caseObj) {
  if (!caseObj) return GENERALIZED_PRESETS;
  if (!caseObj.presets || caseObj.presets.length === 0) {
    const timeline = Array.isArray(caseObj.timeline) ? caseObj.timeline : [];
    return GENERALIZED_PRESETS.map(preset => {
      const queryLower = preset.query.toLowerCase();
      let matchedEvents = [];
      if (queryLower.includes("keyword")) {
        matchedEvents = timeline.filter(e =>
          e.severity === "Suspicious" ||
          /delete|wipe|btc|account|wallet|chase|verify|payment/i.test(e.content || "")
        );
      } else if (queryLower.includes("location")) {
        matchedEvents = timeline.filter(e => e.type === "location");
      } else if (queryLower.includes("anti-forensic") || queryLower.includes("airplane") || queryLower.includes("sim")) {
        matchedEvents = timeline.filter(e =>
          e.type === "media" ||
          e.type === "system" ||
          /sim|airplane|offline|power|wiped/i.test(e.content || "")
        );
      }

      if (matchedEvents.length === 0) {
        matchedEvents = timeline.slice(0, 2);
      }

      return {
        ...preset,
        results: matchedEvents.slice(0, 3).map(e => ({
          time: e.timestamp ? new Date(e.timestamp).toLocaleString() : "Unknown Time",
          from: e.actor || "Unknown",
          to: e.recipient || "None",
          channel: e.channel || "Unknown",
          message: e.content || ""
        }))
      };
    });
  }
  return caseObj.presets;
}

export function buildFallbackCustomCase(fileName, fileText) {
  const lines = fileText.split(/\r?\n/).filter(line => line.trim().length > 0);
  const timeline = [];
  const suspectsSet = new Set();

  lines.forEach((line, index) => {
    let actor = "User_" + (index % 2 + 1);
    let content = line;
    let type = "chat";
    let channel = "Text Import";

    const colonIndex = line.indexOf(":");
    if (colonIndex > 0 && colonIndex < 30) {
      const part1 = line.substring(0, colonIndex).trim();
      const part2 = line.substring(colonIndex + 1).trim();
      const cleanPart1 = part1.replace(/^\[[^\]]+\]/, "").trim();
      if (cleanPart1.length > 0 && cleanPart1.length < 20) {
        actor = cleanPart1;
        content = part2;
      }
    }

    suspectsSet.add(actor);

    if (/gps|ping|location|coordinates|latitude|longitude/i.test(content)) {
      type = "location";
      channel = "GPS";
    } else if (/call|duration|dialed|missed/i.test(content)) {
      type = "call";
      channel = "Cellular";
    } else if (/download|uploaded|file|jpeg|png|pdf|tar/i.test(content)) {
      type = "media";
      channel = "WhatsApp";
    }

    timeline.push({
      id: `ev_custom_${index}`,
      timestamp: new Date(Date.now() - (lines.length - index) * 60000).toISOString(),
      type,
      actor,
      recipient: index % 2 === 0 ? "Associate" : "None",
      content,
      channel,
      severity: /danger|secret|kill|delete|pay|btc|wipe|burner|offshore|ledger/i.test(content) ? "Suspicious" : "Normal"
    });
  });

  const suspects = Array.from(suspectsSet).map((name, i) => ({
    id: `suspect_${i}`,
    name,
    phone: `+1 (555) 019-000${i}`,
    alias: name.toLowerCase().replace(/\s+/g, "_"),
    role: i === 0 ? "Primary Suspect" : "Associate",
    avatar: "👤"
  }));

  const anomalies = timeline.filter(ev => ev.severity === "Suspicious").map((ev, i) => ({
    id: `anom_custom_${i}`,
    risk: "Medium",
    category: "Keyword Match",
    description: `Suspicious activity flagged in message content: "${ev.content.substring(0, 50)}..."`,
    evidence: `${ev.actor}: "${ev.content}"`,
    recommendation: "Review communications around this timestamp.",
    linkedEventId: ev.id
  }));

  if (anomalies.length === 0 && timeline.length > 0) {
    anomalies.push({
      id: "anom_custom_0",
      risk: "Low",
      category: "Data Imported",
      description: "Custom data imported successfully. No automated keyword triggers fired.",
      evidence: `Imported ${lines.length} lines of text.`,
      recommendation: "Perform custom NLP queries to search for specific themes.",
      linkedEventId: "ev_custom_0"
    });
  }

  const nodes = suspects.map(s => ({
    id: s.name,
    type: s.role.toLowerCase() === "primary suspect" ? "suspect" : "associate",
    count: timeline.filter(e => e.actor === s.name).length
  }));
  const links = [];
  if (suspects.length > 1) {
    links.push({ source: suspects[0].name, target: suspects[1].name, value: 5, type: "direct" });
  }

  const generatedCase = {
    id: `custom_case_${Date.now()}`,
    name: `Custom Extraction: ${fileName.split(".")[0].replace(/[_-]/g, " ")}`,
    description: `Analyzed timeline extraction imported from raw file '${fileName}' containing ${lines.length} items.`,
    status: "Active - Parsing Completed",
    investigator: "System Parser",
    dateCreated: new Date().toISOString(),
    metrics: {
      totalMessages: timeline.filter(e => e.type === "chat").length,
      totalCalls: timeline.filter(e => e.type === "call").length,
      flaggedContacts: suspects.length,
      dataHealth: "Good (90%)",
      uploadedFiles: [fileName],
      filesCount: lines.length
    },
    suspects,
    anomalies,
    timeline,
    graph: { nodes, links }
  };

  generatedCase.presets = getCasePresets(generatedCase);
  return generatedCase;
}

export async function parseAndStructureCaseWithAI(fileName, fileText) {
  try {
    const res = await fetch("/api/ai/parse-case", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileName, fileText })
    });
    const data = await res.json();
    if (res.ok && data.success && data.case) {
      const parsed = data.case;
      if (!parsed.presets || parsed.presets.length === 0) {
        parsed.presets = getCasePresets(parsed);
      }
      return parsed;
    }
  } catch (err) {
    console.error("Backend parseAndStructureCaseWithAI failed, running fallback:", err);
  }
  return buildFallbackCustomCase(fileName, fileText);
}
