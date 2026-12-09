/**
 * ForensicAI — Backend Multi-Model AI Service
 *
 * Runs securely on the Node.js Express server so Gemini & Groq API keys
 * never leak to the browser client bundle.
 */

import { GoogleGenAI } from "@google/genai";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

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

export const GEMINI_CANDIDATES = [
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash"
];

let geminiAI = null;
let isGeminiAvailable = false;
let activeGeminiModel = "gemini-3.5-flash-lite";
let groqApiKey = "";
let isGroqAvailable = false;
let activeChatModel = "qwen/qwen3.8-27b";
let activeGuideModel = "qwen/qwen3.8-27b";
let initialized = false;

export function getModelDisplayName(modelId) {
  if (!modelId) return "AI Assistant";
  if (modelId.includes("gemini-3.5-flash-lite")) return "Gemini 3.5 Flash Lite";
  if (modelId.includes("gemini-2.5-flash")) return "Gemini 2.5 Flash";
  if (modelId.includes("qwen")) return "Qwen 3.8 27B";
  if (modelId.includes("gpt-oss-120b")) return "GPT-OSS 120B";
  if (modelId.includes("gpt-oss-20b")) return "GPT-OSS 20B";
  if (modelId.includes("llama-3.3")) return "Llama 3.3 70B";
  if (modelId.includes("llama-3.1-70b") || modelId.includes("llama3-70b")) return "Llama 3.1 70B";
  if (modelId.includes("llama-3.1-8b") || modelId.includes("llama3-8b")) return "Llama 3.1 8B";
  return modelId.split("/").pop();
}

export function initAIService() {
  if (initialized) return;
  initialized = true;

  const geminiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || "";
  groqApiKey = process.env.GROQ_API_KEY || process.env.VITE_GROQ_API_KEY || "";

  if (geminiKey) {
    try {
      geminiAI = new GoogleGenAI({ apiKey: geminiKey });
      isGeminiAvailable = true;
      console.log(`[AI Backend] ✓ Gemini initialized (${getModelDisplayName(activeGeminiModel)})`);
    } catch (err) {
      console.error("[AI Backend] ✗ Gemini initialization failed:", err.message);
    }
  } else {
    console.warn("[AI Backend] ⚠ Gemini API key missing — using Groq/heuristic fallback");
  }

  isGroqAvailable = !!groqApiKey && groqApiKey !== "YOUR_KEY_HERE";
  if (isGroqAvailable) {
    console.log(
      `[AI Backend] ✓ Groq API initialized (Chat: ${getModelDisplayName(activeChatModel)}, Guide: ${getModelDisplayName(activeGuideModel)})`
    );
  } else {
    console.warn("[AI Backend] ⚠ Groq API key missing — chatbot & guidance will use Gemini/static fallback");
  }
}

export function getAIStatus() {
  initAIService();
  return {
    available: isGeminiAvailable || isGroqAvailable,
    models: {
      gemini: {
        available: isGeminiAvailable,
        model: getModelDisplayName(activeGeminiModel),
        role: "Deep Analysis & Reports",
        tokenLimit: "1M"
      },
      groqChat: {
        available: isGroqAvailable,
        model: getModelDisplayName(activeChatModel),
        role: "AI Chatbot (via Groq)",
        tokenLimit: "131K"
      },
      groqGuide: {
        available: isGroqAvailable,
        model: getModelDisplayName(activeGuideModel),
        role: "Screen Guidance (via Groq)",
        tokenLimit: "131K"
      }
    }
  };
}

async function callGemini(prompt) {
  initAIService();
  if (!isGeminiAvailable || !geminiAI) {
    throw new Error("Gemini API is not configured.");
  }
  const models = [activeGeminiModel, ...GEMINI_CANDIDATES.filter((m) => m !== activeGeminiModel)];
  let lastError = null;
  for (const model of models) {
    try {
      const response = await Promise.race([
        geminiAI.models.generateContent({
          model,
          contents: prompt
        }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`Gemini '${model}' request timed out after 12s`)), 12000)
        )
      ]);
      activeGeminiModel = model;
      return (response.text || "").trim();
    } catch (err) {
      lastError = err;
      const msg = String(err?.message || "");
      if (msg.includes("404") || msg.includes("NOT_FOUND")) {
        console.warn(`[AI Backend] Gemini model '${model}' unavailable, trying next candidate...`);
        continue;
      }
      throw err;
    }
  }
  throw lastError || new Error("All Gemini model candidates failed.");
}

async function callGroq(modelOrModels, messages, maxTokens = 1024, options = {}) {
  initAIService();
  const models = Array.isArray(modelOrModels) ? modelOrModels : [modelOrModels];
  let lastError = null;

  for (const model of models) {
    try {
      const payload = {
        model,
        messages,
        max_tokens: maxTokens,
        temperature: options.temperature !== undefined ? options.temperature : 0.7
      };
      if (options.jsonMode) {
        payload.response_format = { type: "json_object" };
      }

      const response = await fetch(GROQ_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqApiKey}`
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errBody = await response.text();
        if (response.status === 404 || response.status === 400 || response.status === 403) {
          console.warn(`[Groq] Candidate '${model}' rejected (${response.status}), trying next...`);
          lastError = new Error(`Groq ${model} error: ${errBody}`);
          continue;
        }
        throw new Error(`Groq API error ${response.status}: ${errBody}`);
      }

      const data = await response.json();
      const choice = data.choices?.[0]?.message;
      const content = choice?.content || choice?.reasoning || "";

      if (GROQ_CHAT_CANDIDATES.includes(model)) {
        activeChatModel = model;
      } else if (GROQ_GUIDE_CANDIDATES.includes(model)) {
        activeGuideModel = model;
      }

      return content;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error("All Groq model candidates failed.");
}

function buildCaseContext(caseData) {
  if (!caseData) return "No case data loaded.";

  const suspects = (caseData.suspects || [])
    .map((s) => `  - ${s.name || "Unknown"} (alias: ${s.alias || "N/A"}, phone: ${s.phone || "N/A"}, role: ${s.role || "N/A"})`)
    .join("\n");

  const timeline = (caseData.timeline || [])
    .map(
      (ev) =>
        `  [${ev.timestamp || "Unknown"}] (${ev.type || "unknown"}/${ev.severity || "normal"}), ${ev.actor || "Unknown"} → ${ev.recipient || "None"}: ${ev.content || ""} [via ${ev.channel || "Unknown"}]`
    )
    .join("\n");

  const anomalies = (caseData.anomalies || [])
    .map(
      (a) =>
        `  [${a.risk || "Medium"} Risk - ${a.category || "General"}] ${a.description || ""}\n    Evidence: ${a.evidence || "N/A"}\n    Recommendation: ${a.recommendation || "N/A"}`
    )
    .join("\n");

  const graph = ((caseData.graph && caseData.graph.links) || [])
    .map((l) => `  ${l.source} ↔ ${l.target}: ${l.value || 0} interactions (${l.type || "none"})`)
    .join("\n");

  const dev = caseData.device || {};
  const ext = caseData.extraction || {};
  const deletedArtifactsStr = (caseData.deletedArtifacts || [])
    .map((d) => `  - [${d.timestamp || "Unknown"}] ${d.summary || ""} (Source: ${d.recoverySource || "Database"})`)
    .join("\n");

  const uploadedFilesStr = ((caseData.metrics && caseData.metrics.uploadedFiles) || []).join(", ") || "None";
  const totalMessages = (caseData.metrics && caseData.metrics.totalMessages) || (caseData.messages && caseData.messages.length) || 0;
  const totalCalls = (caseData.metrics && caseData.metrics.totalCalls) || (caseData.calls && caseData.calls.length) || 0;
  const flaggedContacts = (caseData.metrics && caseData.metrics.flaggedContacts) || 0;
  const dataHealth = (caseData.metrics && caseData.metrics.dataHealth) || "Verified";

  return `
CASE: ${caseData.name || "Unnamed Case"}
ID: ${caseData.id || "N/A"}
STATUS: ${caseData.status || "Unknown"}
MODE: ${caseData.isExternalUfdr ? "External UFDR Extraction" : "Demo Scenario"}
TARGET DEVICE: ${dev.make || ""} ${dev.model || "Unknown"} (OS: ${dev.os || ""} ${dev.osVersion || ""}, IMEI: ${dev.imei || "N/A"})
ACQUISITION TOOL: ${ext.tool || "Cellebrite UFED"} (${ext.acquisitionType || "Physical Dump"})
DESCRIPTION: ${caseData.description || "No description"}
INVESTIGATOR: ${caseData.investigator || "Unknown"}
DATE CREATED: ${caseData.dateCreated || "Unknown"}

METRICS:
  Total Messages: ${totalMessages}
  Total Calls: ${totalCalls}
  Flagged Contacts: ${flaggedContacts}
  Data Health: ${dataHealth}
  Uploaded Files: ${uploadedFilesStr}

SUSPECTS & SUBJECT IDENTITIES:
${suspects || "  None identified."}

TIMELINE OF EVENTS (CHRONOLOGICAL):
${timeline || "  No timeline events recorded."}

RECOVERED DELETED ARTIFACTS:
${deletedArtifactsStr || "  None detected."}

ANOMALIES & FLAGS:
${anomalies || "  No anomalies flagged."}

COMMUNICATION GRAPH:
${graph || "  No network links plotted."}
`.trim();
}

function getForensicExplanation(content, type) {
  const text = (content || "").toLowerCase();
  if (text.includes("delete") || text.includes("wipe") || text.includes("clear") || text.includes("destroy")) {
    return "Critical risk of evidence tampering/anti-forensics. Actor coordinates deletion of local databases or chat history immediately following exfiltration indicators.";
  }
  if (text.includes("btc") || text.includes("wallet") || text.includes("bitcoin") || text.includes("payment") || text.includes("funds")) {
    return "Financially motivated incident indicator. Event references a cryptocurrency wallet or offshore transfer, correlating to a suspected quid-pro-quo exchange.";
  }
  if (text.includes(".tar") || text.includes(".zip") || text.includes(".gz") || text.includes("download") || text.includes("clone") || text.includes("repo")) {
    return "Potential corporate espionage or intellectual property theft. Unauthorized bulk exfiltration of system source code repositories or sensitive data archives.";
  }
  if (text.includes("sim") || text.includes("swap") || text.includes("imsi") || text.includes("carrier") || text.includes("burner")) {
    return "High-level identity theft indicator. Suspect coordinates an unauthorized SIM swap to hijack victim verification SMS logs immediately preceding withdrawals.";
  }
  if (text.includes("gps") || text.includes("coordinates") || text.includes("office") || text.includes("broadway") || text.includes("liaison")) {
    return "Physical co-location anomaly. Device location tracking places the suspect in immediate proximity to a competitor liaison office during non-work hours.";
  }
  return `Unusual communication pattern flagged. Highly correlated timing or encrypted channel routing fits the established ${type} risk model for this case.`;
}

function buildFallbackQueryResult(query, caseData) {
  const timeline = caseData?.timeline || [];
  const suspects = caseData?.suspects || [];
  const anomalies = caseData?.anomalies || [];
  const graph = caseData?.graph || { nodes: [], links: [] };

  const queryLower = query.toLowerCase();
  const matched = timeline.filter((ev) => {
    const text = `${ev.content} ${ev.actor} ${ev.recipient} ${ev.channel} ${ev.type}`.toLowerCase();
    return queryLower.split(/\s+/).some((word) => word.length > 2 && text.includes(word));
  });
  const results = matched.slice(0, 5).map((ev) => ({
    time: new Date(ev.timestamp).toLocaleString(),
    from: ev.actor,
    to: ev.recipient || "N/A",
    channel: ev.channel,
    message: ev.content
  }));

  return {
    intent: "Keyword search (Backend heuristic fallback)",
    translation: `SELECT * FROM events WHERE content MATCH '${query}'`,
    summary:
      results.length > 0
        ? `Server search found ${results.length} matching event(s) for "${query}" in the case timeline. Review the results below.`
        : `No timeline events matched the query "${query}". Try different keywords or check the anomalies panel.`,
    confidence: results.length > 0 ? 65 : 20,
    sources: [...new Set(matched.map((m) => m.channel))],
    results,
    suggestions: ["Try a more specific query", "Check the Suspicion & Anomalies panel"],
    suspectCount: suspects.length,
    anomalyCount: anomalies.length,
    graphLinksCount: graph.links.length
  };
}

function buildFallbackReport(caseData) {
  const timeline = caseData?.timeline || [];
  const suspects = caseData?.suspects || [];
  const anomalies = caseData?.anomalies || [];
  const graph = caseData?.graph || { nodes: [], links: [] };

  return {
    executiveSummary: `Forensic analysis of ${caseData.name}. ${caseData.description} Digital evidence spans ${timeline.length} logs including chat messages, cell logs, and geolocational data pings. Key findings expose coordinated exfiltration indicators and anti-forensic activities between primary targets.`,
    suspectProfiles: suspects.map((s) => {
      const isPrimary = (s.role || "").toLowerCase().includes("suspect") || (s.role || "").toLowerCase().includes("lead");
      const relatedEvents = timeline.filter(
        (e) => (e.actor === s.name || e.recipient === s.name) && e.severity === "Suspicious"
      );
      const flagReason =
        relatedEvents.length > 0
          ? getForensicExplanation(relatedEvents[0].content, "event")
          : "Associated entity appearing in case logs and communication graph.";
      const connections = graph.links
        .filter((l) => {
          const src = typeof l.source === "object" ? l.source.id : l.source;
          const tgt = typeof l.target === "object" ? l.target.id : l.target;
          return src === s.id || tgt === s.id || src === s.name || tgt === s.name;
        })
        .map((l) => {
          const src = typeof l.source === "object" ? l.source.id : l.source;
          const tgt = typeof l.target === "object" ? l.target.id : l.target;
          const otherId = src === s.id || src === s.name ? tgt : src;
          const other = suspects.find((sus) => sus.id === otherId || sus.name === otherId) || { name: otherId };
          return {
            suspect: other.name,
            type: l.type || "communication",
            description: `Connected via ${l.type || "communication"} (${l.value || "unknown"} interactions)`
          };
        });
      return {
        name: s.name,
        alias: s.alias,
        role: s.role,
        riskLevel: isPrimary ? "High" : "Medium",
        assessment: isPrimary
          ? `${s.name} (${s.alias}) holds a pivotal role in this operation. Digital footprints tie this account directly to suspicious communications, artifact transfers, and co-location events.`
          : `${s.name} (${s.alias}) acted as a coordinated contact. Maintained communication lines with the primary suspect immediately preceding high-risk actions.`,
        flaggedReason: flagReason,
        connections
      };
    }),
    suspiciousCommunications: timeline
      .filter((e) => e.severity === "Suspicious" && e.type === "chat")
      .map((e) => ({
        timestamp: e.timestamp,
        from: e.actor,
        to: e.recipient,
        channel: e.channel,
        content: e.content,
        reason: getForensicExplanation(e.content, "chat")
      })),
    suspiciousCallLogs: timeline
      .filter((e) => e.type === "call")
      .map((e) => ({
        timestamp: e.timestamp,
        caller: e.actor,
        receiver: e.recipient,
        duration: e.content,
        reason: getForensicExplanation(e.content, "call voice")
      })),
    suspiciousKeywords: timeline
      .filter((e) => /delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i.test(e.content || ""))
      .map((e) => {
        const m = (e.content || "").match(/delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i);
        return {
          keyword: m ? m[0] : "Unknown",
          context: e.content,
          speaker: e.actor,
          severity: "High",
          interpretation: getForensicExplanation(e.content, "keyword")
        };
      }),
    suspiciousMedia: timeline
      .filter((e) => e.type === "media" || /tar|zip|gz|png|jpg|exe/i.test(e.content || ""))
      .map((e) => ({
        timestamp: e.timestamp,
        actor: e.actor,
        description: e.content,
        reason: getForensicExplanation(e.content, "media/file exfiltration")
      })),
    suspiciousLocations: timeline
      .filter((e) => e.type === "location" || /gps|coords|broadway/i.test(e.content || ""))
      .map((e) => ({
        timestamp: e.timestamp,
        person: e.actor,
        coordinates: (e.content || "").match(/-?\d+\.\d+/g)?.join(", ") || "N/A",
        location: e.content,
        reason: getForensicExplanation(e.content, "geolocational ping")
      })),
    anomalySummary: anomalies.map((a) => ({
      category: a.category,
      risk: a.risk,
      description: a.description,
      evidence: a.evidence,
      recommendation: a.recommendation
    })),
    networkAnalysis: `The communication network involves ${graph.nodes.length} entities with ${graph.links.filter((l) => l.value > 0).length} active connections. Primary hubs show asymmetrical communication density, pointing directly to organized coordination.`,
    recommendations: [
      "Acquire cellular carrier tower registration logs surrounding the incident timeframe.",
      "Submit official subpoenas for encrypted chat database metadata backups.",
      "Conduct forensic disk imaging of local system drive structures to recover wiped DB-WAL transactions.",
      "Initiate domain takedown protocols for flagged phishing lookalikes."
    ],
    conclusion: `Investigation evidence package demonstrates a high likelihood of coordinated activity. The target data matches the anomaly footprint of ${caseData.name}.`
  };
}

export async function analyzeForensicQuery(query, caseData) {
  initAIService();
  if (!isGeminiAvailable && !isGroqAvailable) {
    return buildFallbackQueryResult(query, caseData);
  }

  const caseContext = buildCaseContext(caseData);
  const prompt = `You are ForensicAI, a specialized digital forensics AI investigator assistant. You analyze mobile device extraction data (Cellebrite UFED exports) to help law enforcement investigators.

CURRENT CASE DATA:
${caseContext}

INVESTIGATOR'S QUERY: "${query}"

Analyze the case data thoroughly and return a JSON response (and ONLY valid JSON, no markdown fences) with this exact structure:
{
  "intent": "Brief description of the detected intent (e.g., 'Identify extortion messages', 'Correlate GPS locations')",
  "translation": "A SQL-like structured query translation showing what the system searched for",
  "summary": "A detailed 2-4 sentence analytical summary of the findings, citing specific evidence, names, timestamps, and data points from the case",
  "confidence": <number 0-100 representing confidence>,
  "sources": ["list of data sources used, e.g. WhatsApp, SMS, GPS Logs"],
  "results": [
    {
      "time": "timestamp string",
      "from": "sender name",
      "to": "recipient name",
      "channel": "communication channel",
      "message": "relevant content/evidence"
    }
  ],
  "suggestions": ["2-3 follow-up investigation queries the investigator should consider"]
}

CRITICAL RULES:
- Search through ALL timeline events and anomalies to find relevant matches
- Results must contain ACTUAL data from the case — never fabricate events that don't exist in the timeline
- Different queries must produce different results based on what's relevant
- Return between 1-6 result rows depending on how many matches exist`;

  if (isGeminiAvailable) {
    try {
      const text = await callGemini(prompt);
      const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      return JSON.parse(cleaned);
    } catch (err) {
      console.warn("[AI Backend] Gemini query error, falling back to Groq:", err.message);
    }
  }

  if (isGroqAvailable) {
    try {
      const response = await callGroq(
        [activeChatModel, ...GROQ_CHAT_CANDIDATES],
        [
          {
            role: "system",
            content: "You are ForensicAI, an expert forensic query analyzer. Respond with valid JSON matching the schema."
          },
          { role: "user", content: prompt }
        ],
        1500,
        { temperature: 0.2, jsonMode: true }
      );
      const cleaned = response.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      return JSON.parse(cleaned);
    } catch (groqErr) {
      console.warn("[AI Backend] Groq query fallback failed:", groqErr.message);
    }
  }

  return buildFallbackQueryResult(query, caseData);
}

export async function generateDetailedReport(caseData, queryHistory = [], appendedItems = [], username = "Investigator", userRole = "Investigator") {
  initAIService();
  if (!isGeminiAvailable && !isGroqAvailable) {
    return buildFallbackReport(caseData);
  }

  const caseContext = buildCaseContext(caseData);
  const prompt = `You are ForensicAI, an expert digital forensics report generator. Generate a highly comprehensive, detailed forensic investigation report based on the case data below.

CASE DATA:
${caseContext}

QUERIES EXECUTED DURING INVESTIGATION: ${queryHistory.length > 0 ? queryHistory.join("; ") : "None recorded"}
EVIDENCE BLOCKS APPENDED: ${appendedItems.length > 0 ? appendedItems.join("; ") : "None appended"}
INVESTIGATING OFFICER: ${username} (${userRole})

Generate a complete forensic report in the following structure. Return ONLY valid JSON (no markdown fences):
{
  "executiveSummary": "A highly detailed 5-8 sentence overview of the case.",
  "suspectProfiles": [
    {
      "name": "suspect name",
      "alias": "alias",
      "role": "their role in the case",
      "riskLevel": "High/Medium/Low",
      "assessment": "Detailed 4-6 sentence assessment of their involvement and digital footprints.",
      "flaggedReason": "Specific reason this person was flagged as a suspect.",
      "connections": [
        { "suspect": "other suspect name", "type": "connection channel", "description": "how they are linked" }
      ]
    }
  ],
  "suspiciousCommunications": [
    { "timestamp": "when", "from": "sender", "to": "recipient", "channel": "platform", "content": "message", "reason": "explanation" }
  ],
  "suspiciousCallLogs": [
    { "timestamp": "when", "caller": "who", "receiver": "who", "duration": "duration", "reason": "analysis" }
  ],
  "suspiciousKeywords": [
    { "keyword": "term", "context": "message", "speaker": "who", "severity": "High/Medium/Low", "interpretation": "meaning" }
  ],
  "suspiciousMedia": [
    { "timestamp": "when", "actor": "who", "description": "file", "reason": "technical reason" }
  ],
  "suspiciousLocations": [
    { "timestamp": "when", "person": "who", "coordinates": "GPS", "location": "name", "reason": "context" }
  ],
  "anomalySummary": [
    { "category": "type", "risk": "High/Medium/Low", "description": "what", "evidence": "proof", "recommendation": "next step" }
  ],
  "networkAnalysis": "3-5 sentence analysis of the communication network.",
  "recommendations": ["Step 1", "Step 2", "Step 3", "Step 4", "Step 5"],
  "conclusion": "2-3 sentence final conclusion."
}

CRITICAL RULES:
- Use ONLY real data from the case — never fabricate events, names, or timestamps not in the data
- For every suspect, explain why they were flagged and how they connect to other suspects`;

  if (isGeminiAvailable) {
    try {
      const text = await callGemini(prompt);
      const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      return JSON.parse(cleaned);
    } catch (err) {
      console.warn("[AI Backend] Gemini report error, falling back to Groq:", err.message);
    }
  }

  if (isGroqAvailable) {
    try {
      const response = await callGroq(
        [activeChatModel, ...GROQ_CHAT_CANDIDATES],
        [
          {
            role: "system",
            content: "You are ForensicAI, an expert digital forensics report generator. Return ONLY valid JSON matching the exact schema."
          },
          { role: "user", content: prompt }
        ],
        3000,
        { temperature: 0.2, jsonMode: true }
      );
      const cleaned = response.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      return JSON.parse(cleaned);
    } catch (groqErr) {
      console.warn("[AI Backend] Groq report fallback failed:", groqErr.message);
    }
  }

  return buildFallbackReport(caseData);
}

export async function chatWithAI(message, caseData, conversationHistory = []) {
  initAIService();
  const caseContext = buildCaseContext(caseData);

  const systemPrompt = `You are ForensicAI Assistant, a highly knowledgeable digital forensics AI assistant. You help law enforcement investigators analyze mobile device extraction data. You are embedded in a forensic analysis dashboard.

CURRENT CASE DATA:
${caseContext}

Keep responses focused, professional, and under 200 words. Always reference specific case data when relevant.`;

  const messages = [
    { role: "system", content: systemPrompt },
    ...conversationHistory.slice(-10).map((m) => ({
      role: m.role === "user" ? "user" : "assistant",
      content: m.text
    })),
    { role: "user", content: message }
  ];

  if (isGroqAvailable) {
    try {
      const response = await callGroq([activeChatModel, ...GROQ_CHAT_CANDIDATES], messages, 512);
      if (response && response.trim()) {
        return response.trim();
      }
    } catch (err) {
      console.warn("[AI Backend] Groq chat failed, falling back to Gemini:", err.message);
    }
  }

  if (isGeminiAvailable) {
    try {
      const historyBlock = conversationHistory
        .slice(-10)
        .map((m) => `${m.role === "user" ? "INVESTIGATOR" : "AI"}: ${m.text}`)
        .join("\n");
      const prompt = `${systemPrompt}\n\nCONVERSATION HISTORY:\n${historyBlock || "(No previous messages)"}\n\nINVESTIGATOR'S MESSAGE: "${message}"`;
      return await callGemini(prompt);
    } catch (err) {
      console.error("[AI Backend] Gemini chat fallback also failed:", err.message);
    }
  }

  return "AI is currently unavailable. Please configure GEMINI_API_KEY or GROQ_API_KEY in the server .env file.";
}

function getStaticGuidance(screenName, caseData) {
  const tips = {
    dashboard: `Reviewing ${caseData?.name || "case"}. Check flagged contacts and anomaly counts for priority areas.`,
    case_manager: "Upload UFDR extraction files or select a mock scenario to begin forensic analysis.",
    query: "Ask natural language questions about the case data. Try searching for suspicious messages, locations, or keywords.",
    timeline: "Scan the chronological timeline for suspicious events. Use filters to isolate specific communication types.",
    correlation: "Click on nodes to explore communication patterns between suspects and associates.",
    suspicion: "Review flagged anomalies by risk level. Click 'Verify in Timeline' to see related events.",
    report: "Generate a comprehensive AI report or manually build your forensic analysis document."
  };
  return tips[screenName] || "Navigate the dashboard to investigate the active case.";
}

export async function getScreenGuidance(screenName, caseData) {
  initAIService();
  if (!caseData) return getStaticGuidance(screenName, caseData);

  const screenDescriptions = {
    dashboard: "Dashboard Overview with case metrics and recent activity",
    case_manager: "Case & Data Manager where UFDR files are uploaded and parsed",
    query: "AI Query Interface for natural language forensic questions",
    timeline: "Evidence Timeline showing all chronological events",
    correlation: "Correlation Map showing communication network between suspects",
    suspicion: "Suspicion & Anomalies screen showing flagged risks",
    report: "Report Builder for the final forensic report"
  };

  const prompt = `You are ForensicAI. The investigator is viewing: ${screenDescriptions[screenName] || screenName}. Case: ${caseData.name}. Provide a single concise tip (under 25 words) relevant to this screen and case. No quotes, just the tip.`;

  if (isGroqAvailable) {
    try {
      const response = await callGroq(
        [activeGuideModel, ...GROQ_GUIDE_CANDIDATES],
        [
          { role: "system", content: "You are a forensic AI assistant. Give ultra-concise tips." },
          { role: "user", content: prompt }
        ],
        80,
        { temperature: 0.5 }
      );
      if (response && response.trim()) {
        return response.trim().replace(/^["']|["']$/g, "");
      }
    } catch (err) {
      console.warn("[AI Backend] Groq guidance failed:", err.message);
    }
  }

  if (isGeminiAvailable) {
    try {
      return await callGemini(prompt);
    } catch {
      // silent fallback
    }
  }

  return getStaticGuidance(screenName, caseData);
}

export async function parseAndStructureCaseWithAI(fileName, fileText) {
  initAIService();
  if (!isGeminiAvailable) {
    return null; // Caller will invoke fallback parser
  }

  const prompt = `You are ForensicAI, an advanced digital forensics data parser and analyst.
FILE NAME: ${fileName}
FILE CONTENT:
${String(fileText || "").slice(0, 120000)}

Output a single valid JSON object (no markdown fences) with keys: id, name, description, status, investigator, dateCreated, metrics, suspects, anomalies, timeline, graph, presets.`;

  try {
    const text = await callGemini(prompt);
    const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    return JSON.parse(cleaned);
  } catch (err) {
    console.error("[AI Backend] parseAndStructureCaseWithAI failed:", err.message);
    return null;
  }
}
