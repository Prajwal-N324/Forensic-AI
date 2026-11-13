/**
 * ForensicAI — Multi-Model AI Engine
 * 
 * Model Architecture (3 models, each specialized):
 * ┌──────────────────────────────────────────────────────────────┐
 * │ GEMINI 2.5 FLASH (Google)     — 1M token context            │
 * │ → Deep forensic analysis, NLP queries, report generation    │
 * │ → Best for: large-context case analysis with full dataset   │
 * ├──────────────────────────────────────────────────────────────┤
 * │ LLAMA 3.3 70B (Groq)          — 131K token context          │
 * │ → AI Chatbot assistant, conversational Q&A                  │
 * │ → Best for: instant responses (300+ tok/s), chat memory     │
 * ├──────────────────────────────────────────────────────────────┤
 * │ LLAMA 3.1 8B (Groq)           — 131K token context          │
 * │ → Screen guidance, quick tips, UI hints                     │
 * │ → Best for: ultra-fast micro-responses, low latency         │
 * └──────────────────────────────────────────────────────────────┘
 */
import { GoogleGenAI } from "@google/genai";

// ─── API Keys ───
const GEMINI_API_KEY = (typeof import.meta !== "undefined" && import.meta.env?.VITE_GEMINI_API_KEY) || (typeof process !== "undefined" && process.env?.VITE_GEMINI_API_KEY) || "";
const GROQ_API_KEY = (typeof import.meta !== "undefined" && import.meta.env?.VITE_GROQ_API_KEY) || (typeof process !== "undefined" && process.env?.VITE_GROQ_API_KEY) || "";

// ─── Initialize Gemini ───
let geminiAI = null;
let isGeminiAvailable = false;

try {
  if (GEMINI_API_KEY) {
    geminiAI = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
    isGeminiAvailable = true;
    console.log("✓ Gemini 2.5 Flash initialized (deep analysis & reports)");
  } else {
    console.warn("⚠ Gemini API key missing — deep analysis will use fallback");
  }
} catch (err) {
  console.error("✗ Gemini initialization failed:", err);
}

// ─── Groq REST API helper (no SDK needed — uses OpenAI-compatible endpoint) ───
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
let isGroqAvailable = !!GROQ_API_KEY;

// Candidate models in fallback order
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

let activeChatModel = "qwen/qwen3.8-27b";
let activeGuideModel = "qwen/qwen3.8-27b";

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

if (isGroqAvailable) {
  console.log("✓ Groq API initialized (Active Chat:", getModelDisplayName(activeChatModel), "+ Guidance:", getModelDisplayName(activeGuideModel) + ")");
} else {
  console.warn("⚠ Groq API key missing — chatbot & guidance will use Gemini fallback");
}

async function callGroq(modelOrModels, messages, maxTokens = 1024, options = {}) {
  const models = Array.isArray(modelOrModels) ? modelOrModels : [modelOrModels];
  let lastError = null;

  for (const model of models) {
    try {
      const payload = {
        model,
        messages,
        max_tokens: maxTokens,
        temperature: options.temperature !== undefined ? options.temperature : 0.7,
      };
      if (options.jsonMode) {
        payload.response_format = { type: "json_object" };
      }

      const response = await fetch(GROQ_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${GROQ_API_KEY}`
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errBody = await response.text();
        if (response.status === 404 || response.status === 400 || response.status === 403) {
          console.warn(`[Groq] Candidate model '${model}' rejected (${response.status}),, trying next candidate...`);
          lastError = new Error(`Groq ${model} error: ${errBody}`);
          continue;
        }
        throw new Error(`Groq API error ${response.status}: ${errBody}`);
      }

      const data = await response.json();
      const choice = data.choices?.[0]?.message;
      const content = choice?.content || choice?.reasoning || "";

      if (models.includes(model)) {
        if (GROQ_CHAT_CANDIDATES.includes(model)) {
          activeChatModel = model;
          aiModelsStatus.groqChat.model = getModelDisplayName(model);
        } else if (GROQ_GUIDE_CANDIDATES.includes(model)) {
          activeGuideModel = model;
          aiModelsStatus.groqGuide.model = getModelDisplayName(model);
        }
      }

      return content;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error("All Groq model candidates failed.");
}

// ─── Helper: serialize case data for AI context ───
function buildCaseContext(caseData) {
  if (!caseData) return "No case data loaded.";

  const suspects = (caseData.suspects || [])
    .map(s => `  - ${s.name || "Unknown"} (alias: ${s.alias || "N/A"}, phone: ${s.phone || "N/A"}, role: ${s.role || "N/A"}),`)
    .join("\n");

  const timeline = (caseData.timeline || [])
    .map(ev => `  [${ev.timestamp || "Unknown"}] (${ev.type || "unknown"}/${ev.severity || "normal"}), ${ev.actor || "Unknown"} → ${ev.recipient || "None"}: ${ev.content || ""} [via ${ev.channel || "Unknown"}]`)
    .join("\n");

  const anomalies = (caseData.anomalies || [])
    .map(a => `  [${a.risk || "Medium"} Risk - ${a.category || "General"}] ${a.description || ""}\n    Evidence: ${a.evidence || "N/A"}\n    Recommendation: ${a.recommendation || "N/A"}`)
    .join("\n");

  const graph = ((caseData.graph && caseData.graph.links) || [])
    .map(l => `  ${l.source} ↔ ${l.target}: ${l.value || 0} interactions (${l.type || "none"}),`)
    .join("\n");

  const dev = caseData.device || {};
  const ext = caseData.extraction || {};
  const deletedArtifactsStr = (caseData.deletedArtifacts || [])
    .map(d => `  - [${d.timestamp || "Unknown"}] ${d.summary || ""} (Source: ${d.recoverySource || "Database"}),`)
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
TARGET DEVICE: ${dev.make || ""} ${dev.model || "Unknown"} (OS: ${dev.os || ""} ${dev.osVersion || ""}, IMEI: ${dev.imei || "N/A"}),
ACQUISITION TOOL: ${ext.tool || "Cellebrite UFED"} (${ext.acquisitionType || "Physical Dump"}),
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

// ═══════════════════════════════════════════════════════════════
// 1. FORENSIC NLP QUERY — powered by Gemini 2.5 Flash (1M context)
//    Reason: needs full case dataset in context for deep analysis
// ═══════════════════════════════════════════════════════════════
export async function analyzeForensicQuery(query, caseData) {
  if (!isGeminiAvailable) {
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
- If the query asks about locations, return location events; if about messages, return chat events; etc.
- The summary must cite specific names, timestamps, and content from the case data
- Return between 1-6 result rows depending on how many matches exist
- Confidence should reflect how well the query matched available evidence`;

  // Try Gemini first if available
  if (isGeminiAvailable) {
    try {
      const response = await geminiAI.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
      });

      const text = response.text.trim();
      const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      return JSON.parse(cleaned);
    } catch (err) {
      console.warn("Gemini query error, falling back to Groq:", err.message);
    }
  }

  // Fallback: Groq for intelligent forensic query analysis
  if (isGroqAvailable) {
    try {
      const response = await callGroq([activeChatModel, ...GROQ_CHAT_CANDIDATES], [
        { role: "system", content: "You are ForensicAI, an expert forensic query analyzer. You must respond with valid JSON matching the schema." },
        { role: "user", content: prompt }
      ], 1500, { temperature: 0.2, jsonMode: true });

      const cleaned = response.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      return JSON.parse(cleaned);
    } catch (groqErr) {
      console.warn("Groq query fallback failed:", groqErr.message);
    }
  }

  return buildFallbackQueryResult(query, caseData);
}

// ═══════════════════════════════════════════════════════════════
// 2. COMPREHENSIVE REPORT — powered by Gemini 2.5 Flash (1M context)
//    Reason: report generation needs maximum context + structured JSON
// ═══════════════════════════════════════════════════════════════
export async function generateDetailedReport(caseData, queryHistory, appendedItems, username, userRole) {
  if (!isGeminiAvailable) {
    return buildFallbackReport(caseData);
  }

  const caseContext = buildCaseContext(caseData);

  const prompt = `You are ForensicAI, an expert digital forensics report generator. Generate a highly comprehensive, detailed forensic investigation report based on the case data below.

CASE DATA:
${caseContext}

QUERIES EXECUTED DURING INVESTIGATION: ${queryHistory.length > 0 ? queryHistory.join("; ") : "None recorded"}
EVIDENCE BLOCKS APPENDED: ${appendedItems.length > 0 ? appendedItems.join("; ") : "None appended"}
INVESTIGATING OFFICER: ${username} (${userRole}),

Generate a complete forensic report in the following structure. Return ONLY valid JSON (no markdown fences):
{
  "executiveSummary": "A highly detailed 5-8 sentence overview of the case, detailing the investigation vectors, critical findings, timestamps of key events, and the exact nature of the digital evidence discovered.",
  "suspectProfiles": [
    {
      "name": "suspect name",
      "alias": "alias",
      "role": "their role in the case",
      "riskLevel": "High/Medium/Low",
      "assessment": "Detailed 4-6 sentence assessment of their involvement, evidence implicating them, digital footprints, and relationship dynamics."
    }
  ],
  "suspiciousCommunications": [
    {
      "timestamp": "when",
      "from": "sender",
      "to": "recipient",
      "channel": "platform",
      "content": "the message",
      "reason": "Exhaustive explanation detailing exactly why this communication is flagged as suspicious, the context within the case timeline, potential coded language deciphered, and direct impact on the investigation."
    }
  ],
  "suspiciousCallLogs": [
    {
      "timestamp": "when",
      "caller": "who called",
      "receiver": "who received",
      "duration": "call duration",
      "reason": "Deep-dive analysis of why this call is suspicious, including timing anomalies (e.g. immediately before/after a data transfer), frequency, context, and logical relationships."
    }
  ],
  "suspiciousKeywords": [
    {
      "keyword": "the flagged word/phrase",
      "context": "the message containing it",
      "speaker": "who said it",
      "severity": "High/Medium/Low",
      "interpretation": "Detailed forensic interpretation of what this term means in the context of the suspected crime, anti-forensics, or coordination."
    }
  ],
  "suspiciousMedia": [
    {
      "timestamp": "when",
      "actor": "who",
      "description": "what the media/file is",
      "reason": "Technical reason for flagging, such as file extension discrepancies, suspicious sizes, file sharing timing, or exfiltration risks."
    }
  ],
  "suspiciousLocations": [
    {
      "timestamp": "when",
      "person": "who was there",
      "coordinates": "GPS coordinates",
      "location": "readable location name",
      "reason": "Contextual reason for flagging this location, such as proximity to rival offices, suspicious hours, co-location with other actors, or mapping deviations."
    }
  ],
  "anomalySummary": [
    {
      "category": "type of anomaly",
      "risk": "High/Medium/Low",
      "description": "what was detected",
      "evidence": "supporting evidence",
      "recommendation": "what to do about it"
    }
  ],
  "networkAnalysis": "3-5 sentence analysis of the communication network, who contacted whom, frequency patterns, and relationship dynamics",
  "recommendations": [
    "Specific actionable next step 1",
    "Specific actionable next step 2",
    "Specific actionable next step 3",
    "Specific actionable next step 4",
    "Specific actionable next step 5"
  ],
  "conclusion": "2-3 sentence final conclusion on the case status and strength of evidence"
}

CRITICAL RULES:
- Use ONLY real data from the case — never fabricate events, names, or timestamps not in the data
- Be thorough: include every suspicious communication, call, location, and media event from the timeline
- Identify ALL coded language, threatening words, crypto addresses, delete instructions, etc.
- Analyze call timing patterns (late night calls, calls immediately before/after key events)
- Flag co-location events where multiple suspects appear at the same place
- Note any communication gaps or device status changes (airplane mode, SIM changes)
- The report must be detailed enough to serve as evidence in a court proceeding`;

  // Try Gemini first if available
  if (isGeminiAvailable) {
    try {
      const response = await geminiAI.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
      });

      const text = response.text.trim();
      const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      return JSON.parse(cleaned);
    } catch (err) {
      console.warn("Gemini report generation error, falling back to Groq:", err.message);
    }
  }

  // Fallback: Groq for report generation
  if (isGroqAvailable) {
    try {
      const response = await callGroq([activeChatModel, ...GROQ_CHAT_CANDIDATES], [
        { role: "system", content: "You are ForensicAI, an expert digital forensics report generator. Return ONLY valid JSON matching the exact schema." },
        { role: "user", content: prompt }
      ], 3000, { temperature: 0.2, jsonMode: true });

      const cleaned = response.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      return JSON.parse(cleaned);
    } catch (groqErr) {
      console.warn("Groq report fallback failed:", groqErr.message);
    }
  }

  return buildFallbackReport(caseData);
}

// ═══════════════════════════════════════════════════════════════
// 3. AI CHATBOT — powered by Groq (Active model)
//    Reason: ultra-fast inference (300+ tok/s), great for conversation
//    Fallback: Gemini 2.5 Flash if Groq unavailable
// ═══════════════════════════════════════════════════════════════
export async function chatWithAI(message, caseData, conversationHistory) {
  const caseContext = buildCaseContext(caseData);

  const systemPrompt = `You are ForensicAI Assistant, a highly knowledgeable digital forensics AI assistant. You help law enforcement investigators analyze mobile device extraction data. You are embedded in a forensic analysis dashboard.

CURRENT CASE DATA:
${caseContext}

You can:
- Answer questions about any data in the case (suspects, messages, calls, locations, files)
- Explain suspicious patterns you notice
- Suggest investigation strategies
- Interpret coded language or suspicious behavior
- Provide legal/procedural guidance for evidence handling
- Guide the investigator on how to use the dashboard features

Keep responses focused, professional, and under 200 words. Always reference specific case data when relevant. If asked about data not in the case, say so clearly.`;

  const messages = [
    { role: "system", content: systemPrompt },
    ...conversationHistory.slice(-10).map(m => ({
      role: m.role === "user" ? "user" : "assistant",
      content: m.text
    }),),
    { role: "user", content: message }
  ];

  // Try Groq first with dynamic model resolution
  if (isGroqAvailable) {
    try {
      const response = await callGroq([activeChatModel, ...GROQ_CHAT_CANDIDATES], messages, 512);
      if (response && response.trim()) {
        return response.trim();
      }
    } catch (err) {
      console.warn("Groq chat failed, falling back to Gemini:", err.message);
    }
  }

  // Fallback: Gemini
  if (isGeminiAvailable) {
    try {
      const historyBlock = conversationHistory
        .slice(-10)
        .map(m => `${m.role === "user" ? "INVESTIGATOR" : "AI"}: ${m.text}`)
        .join("\n");

      const prompt = `${systemPrompt}\n\nCONVERSATION HISTORY:\n${historyBlock || "(No previous messages)"}\n\nINVESTIGATOR'S MESSAGE: "${message}"`;

      const response = await geminiAI.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
      });
      return response.text.trim();
    } catch (err) {
      console.error("Gemini chat fallback also failed:", err);
    }
  }

  return "AI is currently unavailable. Please check your API key configuration in the .env file.";
}

// ═══════════════════════════════════════════════════════════════
// 4. SCREEN GUIDANCE — powered by Groq ultra-fast micro-model
//    Reason: ultra-low latency, tiny model perfect for 1-line tips
//    Fallback: static tips if unavailable
// ═══════════════════════════════════════════════════════════════
export async function getScreenGuidance(screenName, caseData) {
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

  // Try Groq with dynamic guide models
  if (isGroqAvailable) {
    try {
      const response = await callGroq([activeGuideModel, ...GROQ_GUIDE_CANDIDATES], [
        { role: "system", content: "You are a forensic AI assistant. Give ultra-concise tips." },
        { role: "user", content: prompt }
      ], 80, { temperature: 0.5 });
      if (response && response.trim()) {
        return response.trim().replace(/^["']|["']$/g, "");
      }
    } catch (err) {
      console.warn("Groq guidance failed:", err.message);
    }
  }

  // Fallback: Gemini
  if (isGeminiAvailable) {
    try {
      const response = await geminiAI.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
      });
      return response.text.trim();
    } catch (err) {
      // silent fallback
    }
  }

  return getStaticGuidance(screenName, caseData);
}

// ═══════════════════════════════════════════════════════════════
// FALLBACK HELPERS — used when all AI models are unavailable
// ═══════════════════════════════════════════════════════════════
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

function buildFallbackQueryResult(query, caseData) {
  const queryLower = query.toLowerCase();
  const matched = caseData.timeline.filter(ev => {
    const text = `${ev.content} ${ev.actor} ${ev.recipient} ${ev.channel} ${ev.type}`.toLowerCase();
    return queryLower.split(/\s+/).some(word => word.length > 2 && text.includes(word));
  });
  const results = matched.slice(0, 5).map(ev => ({
    time: new Date(ev.timestamp).toLocaleString(),
    from: ev.actor,
    to: ev.recipient || "N/A",
    channel: ev.channel,
    message: ev.content
  }));
  const getForensicExplanation = (content, type) => {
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
  };
  const suspectProfiles = caseData.suspects.map(s => {
    const isPrimary = s.role.toLowerCase().includes("suspect") || s.role.toLowerCase().includes("lead");
    const relatedEvents = caseData.timeline.filter(e => (e.actor === s.name || e.recipient === s.name) && e.severity === "Suspicious");
    const flagReason = relatedEvents.length > 0 ? getForensicExplanation(relatedEvents[0].content, "event") : "No directly flagged events found.";
    const connections = caseData.graph.links.filter(l => l.source === s.id || l.target === s.id).map(l => {
      const otherId = l.source === s.id ? l.target : l.source;
      const other = caseData.suspects.find(sus => sus.id === otherId) || { name: otherId };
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
        ? `${s.name} (${s.alias}) holds a pivotal role in this operation. Digital footprints tie this account directly to Git access anomalies, competitor handshakes, and co-location GPS events.`
        : `${s.name} (${s.alias}) acted as a coordinate contact. Maintained communication lines with the primary suspect immediately preceding high-risk actions.`,
      flaggedReason: flagReason,
      connections
    };
  });
  const suspiciousCommunications = caseData.timeline.filter(e => e.severity === "Suspicious" && e.type === "chat").map(e => ({
    timestamp: e.timestamp,
    from: e.actor,
    to: e.recipient,
    channel: e.channel,
    content: e.content,
    reason: getForensicExplanation(e.content, "chat")
  }));
  const suspiciousCallLogs = caseData.timeline.filter(e => e.type === "call").map(e => ({
    timestamp: e.timestamp,
    caller: e.actor,
    receiver: e.recipient,
    duration: e.content,
    reason: getForensicExplanation(e.content, "call voice")
  }));
  const suspiciousKeywords = caseData.timeline.filter(e => /delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i.test(e.content || "")).map(e => {
    let kw = "Unknown";
    const m = e.content.match(/delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i);
    if (m) kw = m[0];
    return {
      keyword: kw,
      context: e.content,
      speaker: e.actor,
      severity: "High",
      interpretation: getForensicExplanation(e.content, "keyword")
    };
  });
  const suspiciousMedia = caseData.timeline.filter(e => e.type === "media" || /tar|zip|gz|png|jpg|exe/i.test(e.content || "")).map(e => ({
    timestamp: e.timestamp,
    actor: e.actor,
    description: e.content,
    reason: getForensicExplanation(e.content, "media/file exfiltration")
  }));
  const suspiciousLocations = caseData.timeline.filter(e => e.type === "location" || /gps|coords|broadway/i.test(e.content || "")).map(e => ({
    timestamp: e.timestamp,
    person: e.actor,
    coordinates: e.content.match(/-?\d+\.\d+/g)?.join(", ") || "N/A",
    location: e.content,
    reason: getForensicExplanation(e.content, "geolocational ping")
  }));
  const anomalySummary = caseData.anomalies.map(a => ({
    category: a.category,
    risk: a.risk,
    description: a.description,
    evidence: a.evidence,
    recommendation: a.recommendation
  }));
  const networkAnalysis = `The communication network involves ${caseData.graph.nodes.length} entities with ${caseData.graph.links.filter(l => l.value > 0).length} active connections. Primary hubs show heavy communication asymmetrical density, pointing directly to organized coordination.`;
  const recommendations = [
    "Acquire cellular carrier tower registration logs surrounding the exfiltration timeframe.",
    "Submit official subpoenas for encrypted chat database metadata backups.",
    "Conduct forensic disk imaging of local system drive structures to recover wiped DB-WAL transactions.",
    "Initiate domain takedown protocols for flagged phishing lookalikes."
  ];
  const conclusion = `Investigation evidence package demonstrates a high likelihood of coordinated digital exfiltration. The target data matches the anomalies footprint of ${caseData.name}.`;
  const intent = "Keyword search (AI offline — local fallback)";
  const translation = `SELECT * FROM events WHERE content MATCH '${query}'`;
  const summary = results.length > 0
    ? `Local search found ${results.length} matching event(s) for "${query}" in the case timeline. Review the results below.`
    : `No timeline events matched the query "${query}". Try different keywords or check the anomalies panel.`;
  const confidence = results.length > 0 ? 60 : 20;
  const sources = [...new Set(matched.map(m => m.channel))];
  const suggestions = ["Try a more specific query", "Check the Suspicion & Anomalies panel"];
  return {
    executiveSummary: `Forensic analysis of ${caseData.name}. ${caseData.description} Digital evidence spans ${caseData.timeline.length} logs including chat messages, cell logs, and geolocational data pings. Key findings expose coordinated exfiltration indicators and anti-forensic activities between primary targets.`,
    suspectProfiles,
    suspiciousCommunications,
    suspiciousCallLogs,
    suspiciousKeywords,
    suspiciousMedia,
    suspiciousLocations,
    anomalySummary,
    networkAnalysis,
    recommendations,
    conclusion,
    intent,
    translation,
    summary,
    confidence,
    sources,
    results,
    suggestions
  };
}

function buildFallbackReport(caseData) {
  // Analytical helper to determine forensic context for suspicious items
  const getForensicExplanation = (content, type) => {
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
  };

  return {
    executiveSummary: `Forensic analysis of ${caseData.name}. ${caseData.description} Digital evidence spans ${caseData.timeline.length} logs including chat messages, cell logs, and geolocational data pings. Key findings expose coordinated exfiltration indicators and anti-forensic activities between primary targets.`,
    suspectProfiles: caseData.suspects.map(s => {
      const isPrimary = s.role.toLowerCase().includes("suspect") || s.role.toLowerCase().includes("lead");
      const relatedEvents = caseData.timeline.filter(e => (e.actor === s.name || e.recipient === s.name) && e.severity === "Suspicious");
      const flagReason = relatedEvents.length > 0 ? getForensicExplanation(relatedEvents[0].content, "event") : "No directly flagged events found.";
      const connections = caseData.graph.links
        .filter(l => l.source === s.id || l.target === s.id)
        .map(l => {
          const otherId = l.source === s.id ? l.target : l.source;
          const other = caseData.suspects.find(sus => sus.id === otherId) || { name: otherId };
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
          ? `${s.name} (${s.alias}) holds a pivotal role in this operation. Digital footprints tie this account directly to Git access anomalies, competitor handshakes, and co-location GPS events.`
          : `${s.name} (${s.alias}) acted as a coordinate contact. Maintained communication lines with the primary suspect immediately preceding high-risk actions.`,
        flaggedReason: flagReason,
        connections,
      };
    }),
    suspiciousCommunications: caseData.timeline.filter(e => e.severity === "Suspicious" && e.type === "chat").map(e => ({
      timestamp: e.timestamp,
      from: e.actor,
      to: e.recipient,
      channel: e.channel,
      content: e.content,
      reason: getForensicExplanation(e.content, "chat")
    })),
    suspiciousCallLogs: caseData.timeline.filter(e => e.type === "call").map(e => ({
      timestamp: e.timestamp,
      caller: e.actor,
      receiver: e.recipient,
      duration: e.content,
      reason: getForensicExplanation(e.content, "call voice")
    })),
    suspiciousKeywords: caseData.timeline.filter(e => /delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i.test(e.content || "")).map(e => {
      let kw = "Unknown";
      const m = e.content.match(/delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i);
      if (m) kw = m[0];
      return {
        keyword: kw,
        context: e.content,
        speaker: e.actor,
        severity: "High",
        interpretation: getForensicExplanation(e.content, "keyword")
      };
    }),
    suspiciousMedia: caseData.timeline.filter(e => e.type === "media" || /tar|zip|gz|png|jpg|exe/i.test(e.content || "")).map(e => ({
      timestamp: e.timestamp,
      actor: e.actor,
      description: e.content,
      reason: getForensicExplanation(e.content, "media/file exfiltration")
    })),
    suspiciousLocations: caseData.timeline.filter(e => e.type === "location" || /gps|coords|broadway/i.test(e.content || "")).map(e => ({
      timestamp: e.timestamp,
      person: e.actor,
      coordinates: e.content.match(/-?\d+\.\d+/g)?.join(", ") || "N/A",
      location: e.content,
      reason: getForensicExplanation(e.content, "geolocational ping")
    })),
    anomalySummary: caseData.anomalies.map(a => ({
      category: a.category,
      risk: a.risk,
      description: a.description,
      evidence: a.evidence,
      recommendation: a.recommendation
    })),
    networkAnalysis: `The communication network involves ${caseData.graph.nodes.length} entities with ${caseData.graph.links.filter(l => l.value > 0).length} active connections. Primary hubs show heavy communication asymmetrical density, pointing directly to organized coordination.`,
    recommendations: [
      "Acquire cellular carrier tower registration logs surrounding the exfiltration timeframe.",
      "Submit official subpoenas for encrypted chat database metadata backups.",
      "Conduct forensic disk imaging of local system drive structures to recover wiped DB-WAL transactions.",
      "Initiate domain takedown protocols for flagged phishing lookalikes."
    ],
    conclusion: `Investigation evidence package demonstrates a high likelihood of coordinated digital exfiltration. The target data matches the anomalies footprint of ${caseData.name}.`
  };
}

  // Analytical helper to determine forensic context for suspicious items
  const getForensicExplanation = (content, type) => {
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
  };

      return {
      executiveSummary: `Forensic analysis of ${caseData.name}. ${caseData.description} Digital evidence spans ${caseData.timeline.length} logs including chat messages, cell logs, and geolocational data pings. Key findings expose coordinated exfiltration indicators and anti-forensic activities between primary targets.`,
      suspectProfiles: caseData.suspects.map(s => {
        const isPrimary = s.role.toLowerCase().includes("suspect") || s.role.toLowerCase().includes("lead");
        // Flagged reason based on timeline events involving this suspect
        const relatedEvents = caseData.timeline.filter(e => (e.actor === s.name || e.recipient === s.name) && e.severity === "Suspicious");
        const flagReason = relatedEvents.length > 0 ? getForensicExplanation(relatedEvents[0].content, "event") : "No directly flagged events found.";
        // Connections to other suspects via graph links
        const connections = caseData.graph.links
          .filter(l => l.source === s.id || l.target === s.id)
          .map(l => {
            const otherId = l.source === s.id ? l.target : l.source;
            const other = caseData.suspects.find(sus => sus.id === otherId) || { name: otherId };
            return {
              suspect: other.name,
              type: l.type || "communication",
              description: `Connected via ${l.type || "communication"} (${l.value || "unknown"} interactions)`
            ,
          });
        return {
          name: s.name,
          alias: s.alias,
          role: s.role,
          riskLevel: isPrimary ? "High" : "Medium",
          assessment: isPrimary
            ? `${s.name} (${s.alias}) holds a pivotal role in this operation. Digital footprints tie this account directly to Git access anomalies, competitor handshakes, and co-location GPS events.`
            : `${s.name} (${s.alias}) acted as a coordinate contact. Maintained communication lines with the primary suspect immediately preceding high-risk actions.`,
          flaggedReason: flagReason,
          connections
        ,
      }),
      suspiciousCommunications: caseData.timeline.filter(e => e.severity === "Suspicious" && e.type === "chat").map(e => ({
        timestamp: e.timestamp,
        from: e.actor,
        to: e.recipient,
        channel: e.channel,
        content: e.content,
        reason: getForensicExplanation(e.content, "chat")
      })),
      suspiciousCallLogs: caseData.timeline.filter(e => e.type === "call").map(e => ({
        timestamp: e.timestamp,
        caller: e.actor,
        receiver: e.recipient,
        duration: e.content,
        reason: getForensicExplanation(e.content, "call voice")
      })),
      suspiciousKeywords: caseData.timeline.filter(e => /delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i.test(e.content || "")).map(e => {
        let kw = "Unknown";
        const m = e.content.match(/delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i);
        if (m) kw = m[0];
        return {
          keyword: kw,
          context: e.content,
          speaker: e.actor,
          severity: "High",
          interpretation: getForensicExplanation(e.content, "keyword")
      }),
      suspiciousMedia: caseData.timeline.filter(e => e.type === "media" || /tar|zip|gz|png|jpg|exe/i.test(e.content || "")).map(e => ({
        timestamp: e.timestamp,
        actor: e.actor,
        description: e.content,
        reason: getForensicExplanation(e.content, "media/file exfiltration")
      })),
      suspiciousLocations: caseData.timeline.filter(e => e.type === "location" || /gps|coords|broadway/i.test(e.content || "")).map(e => ({
        timestamp: e.timestamp,
        person: e.actor,
        coordinates: e.content.match(/-?\d+\.\d+/g)?.join(", ") || "N/A",
        location: e.content,
        reason: getForensicExplanation(e.content, "geolocational ping")
      })),
      anomalySummary: caseData.anomalies.map(a => ({
        category: a.category,
        risk: a.risk,
        description: a.description,
        evidence: a.evidence,
        recommendation: a.recommendation
      })),
      networkAnalysis: `The communication network involves ${caseData.graph.nodes.length} entities with ${caseData.graph.links.filter(l => l.value > 0).length} active connections. Primary hubs show heavy communication asymmetrical density, pointing directly to organized coordination.`,
      recommendations: [
        "Acquire cellular carrier tower registration logs surrounding the exfiltration timeframe.",
        "Submit official subpoenas for encrypted chat database metadata backups.",
        "Conduct forensic disk imaging of local system drive structures to recover wiped DB-WAL transactions.",
        "Initiate domain takedown protocols for flagged phishing lookalikes."
      ],
      conclusion: `Investigation evidence package demonstrates a high likelihood of coordinated digital exfiltration. The target data matches the anomalies footprint of ${caseData.name}.`
    };
    executiveSummary: `Forensic analysis of ${caseData.name}. ${caseData.description} Digital evidence spans ${caseData.timeline.length} logs including chat messages, cell logs, and geolocational data pings. Key findings expose coordinated exfiltration indicators and anti-forensic activities between primary targets.`,
    suspectProfiles: caseData.suspects.map(s => {
        
        // Determine flagged reason by scanning timeline events involving this suspect
        const relatedEvents = caseData.timeline.filter(e => (e.actor === s.name || e.recipient === s.name) && e.severity === "Suspicious");
        const flagReason = relatedEvents.length > 0 ? getForensicExplanation(relatedEvents[0].content, "event") : "No directly flagged events found.";
        // Determine connections to other suspects via the graph links
        const connections = caseData.graph.links
          .filter(l => l.source === s.id || l.target === s.id)
          .map(l => {
            const otherId = l.source === s.id ? l.target : l.source;
            const other = caseData.suspects.find(sus => sus.id === otherId) || { name: otherId };
                return {
      executiveSummary: `Forensic analysis of ${caseData.name}. ${caseData.description} Digital evidence spans ${caseData.timeline.length} logs including chat messages, cell logs, and geolocational data pings. Key findings expose coordinated exfiltration indicators and anti-forensic activities between primary targets.`,
      suspectProfiles: caseData.suspects.map(s => {
        const isPrimary = s.role.toLowerCase().includes("suspect") || s.role.toLowerCase().includes("lead");
        // Flagged reason based on timeline events involving this suspect
        const relatedEvents = caseData.timeline.filter(e => (e.actor === s.name || e.recipient === s.name) && e.severity === "Suspicious");
        const flagReason = relatedEvents.length > 0 ? getForensicExplanation(relatedEvents[0].content, "event") : "No directly flagged events found.";
        // Connections to other suspects via graph links
        const connections = caseData.graph.links
          .filter(l => l.source === s.id || l.target === s.id)
          .map(l => {
            const otherId = l.source === s.id ? l.target : l.source;
            const other = caseData.suspects.find(sus => sus.id === otherId) || { name: otherId };
            return {
              suspect: other.name,
              type: l.type || "communication",
              description: `Connected via ${l.type || "communication"} (${l.value || "unknown"} interactions)`
            ,
          });
        return {
          name: s.name,
          alias: s.alias,
          role: s.role,
          riskLevel: isPrimary ? "High" : "Medium",
          assessment: isPrimary
            ? `${s.name} (${s.alias}) holds a pivotal role in this operation. Digital footprints tie this account directly to Git access anomalies, competitor handshakes, and co-location GPS events.`
            : `${s.name} (${s.alias}) acted as a coordinate contact. Maintained communication lines with the primary suspect immediately preceding high-risk actions.`,
          flaggedReason: flagReason,
          connections
        ,
      }),
      suspiciousCommunications: caseData.timeline.filter(e => e.severity === "Suspicious" && e.type === "chat").map(e => ({
        timestamp: e.timestamp,
        from: e.actor,
        to: e.recipient,
        channel: e.channel,
        content: e.content,
        reason: getForensicExplanation(e.content, "chat")
      })),
      suspiciousCallLogs: caseData.timeline.filter(e => e.type === "call").map(e => ({
        timestamp: e.timestamp,
        caller: e.actor,
        receiver: e.recipient,
        duration: e.content,
        reason: getForensicExplanation(e.content, "call voice")
      })),
      suspiciousKeywords: caseData.timeline.filter(e => /delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i.test(e.content || "")).map(e => {
        let kw = "Unknown";
        const m = e.content.match(/delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i);
        if (m) kw = m[0];
        return {
          keyword: kw,
          context: e.content,
          speaker: e.actor,
          severity: "High",
          interpretation: getForensicExplanation(e.content, "keyword")
      }),
      suspiciousMedia: caseData.timeline.filter(e => e.type === "media" || /tar|zip|gz|png|jpg|exe/i.test(e.content || "")).map(e => ({
        timestamp: e.timestamp,
        actor: e.actor,
        description: e.content,
        reason: getForensicExplanation(e.content, "media/file exfiltration")
      })),
      suspiciousLocations: caseData.timeline.filter(e => e.type === "location" || /gps|coords|broadway/i.test(e.content || "")).map(e => ({
        timestamp: e.timestamp,
        person: e.actor,
        coordinates: e.content.match(/-?\d+\.\d+/g)?.join(", ") || "N/A",
        location: e.content,
        reason: getForensicExplanation(e.content, "geolocational ping")
      })),
      anomalySummary: caseData.anomalies.map(a => ({
        category: a.category,
        risk: a.risk,
        description: a.description,
        evidence: a.evidence,
        recommendation: a.recommendation
      })),
      networkAnalysis: `The communication network involves ${caseData.graph.nodes.length} entities with ${caseData.graph.links.filter(l => l.value > 0).length} active connections. Primary hubs show heavy communication asymmetrical density, pointing directly to organized coordination.`,
      recommendations: [
        "Acquire cellular carrier tower registration logs surrounding the exfiltration timeframe.",
        "Submit official subpoenas for encrypted chat database metadata backups.",
        "Conduct forensic disk imaging of local system drive structures to recover wiped DB-WAL transactions.",
        "Initiate domain takedown protocols for flagged phishing lookalikes."
      ],
      conclusion: `Investigation evidence package demonstrates a high likelihood of coordinated digital exfiltration. The target data matches the anomalies footprint of ${caseData.name}.`
    };
              suspect: other.name,
              type: l.type || "communication",
              description: `Connected via ${l.type || "communication"} (${l.value || "unknown"} interactions)`
            ,
          });
            return {
      executiveSummary: `Forensic analysis of ${caseData.name}. ${caseData.description} Digital evidence spans ${caseData.timeline.length} logs including chat messages, cell logs, and geolocational data pings. Key findings expose coordinated exfiltration indicators and anti-forensic activities between primary targets.`,
      suspectProfiles: caseData.suspects.map(s => {
        const isPrimary = s.role.toLowerCase().includes("suspect") || s.role.toLowerCase().includes("lead");
        // Flagged reason based on timeline events involving this suspect
        const relatedEvents = caseData.timeline.filter(e => (e.actor === s.name || e.recipient === s.name) && e.severity === "Suspicious");
        const flagReason = relatedEvents.length > 0 ? getForensicExplanation(relatedEvents[0].content, "event") : "No directly flagged events found.";
        // Connections to other suspects via graph links
        const connections = caseData.graph.links
          .filter(l => l.source === s.id || l.target === s.id)
          .map(l => {
            const otherId = l.source === s.id ? l.target : l.source;
            const other = caseData.suspects.find(sus => sus.id === otherId) || { name: otherId };
            return {
              suspect: other.name,
              type: l.type || "communication",
              description: `Connected via ${l.type || "communication"} (${l.value || "unknown"} interactions)`
            ,
          });
        return {
          name: s.name,
          alias: s.alias,
          role: s.role,
          riskLevel: isPrimary ? "High" : "Medium",
          assessment: isPrimary
            ? `${s.name} (${s.alias}) holds a pivotal role in this operation. Digital footprints tie this account directly to Git access anomalies, competitor handshakes, and co-location GPS events.`
            : `${s.name} (${s.alias}) acted as a coordinate contact. Maintained communication lines with the primary suspect immediately preceding high-risk actions.`,
          flaggedReason: flagReason,
          connections
        ,
      }),
      suspiciousCommunications: caseData.timeline.filter(e => e.severity === "Suspicious" && e.type === "chat").map(e => ({
        timestamp: e.timestamp,
        from: e.actor,
        to: e.recipient,
        channel: e.channel,
        content: e.content,
        reason: getForensicExplanation(e.content, "chat")
      })),
      suspiciousCallLogs: caseData.timeline.filter(e => e.type === "call").map(e => ({
        timestamp: e.timestamp,
        caller: e.actor,
        receiver: e.recipient,
        duration: e.content,
        reason: getForensicExplanation(e.content, "call voice")
      })),
      suspiciousKeywords: caseData.timeline.filter(e => /delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i.test(e.content || "")).map(e => {
        let kw = "Unknown";
        const m = e.content.match(/delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i);
        if (m) kw = m[0];
        return {
          keyword: kw,
          context: e.content,
          speaker: e.actor,
          severity: "High",
          interpretation: getForensicExplanation(e.content, "keyword")
      }),
      suspiciousMedia: caseData.timeline.filter(e => e.type === "media" || /tar|zip|gz|png|jpg|exe/i.test(e.content || "")).map(e => ({
        timestamp: e.timestamp,
        actor: e.actor,
        description: e.content,
        reason: getForensicExplanation(e.content, "media/file exfiltration")
      })),
      suspiciousLocations: caseData.timeline.filter(e => e.type === "location" || /gps|coords|broadway/i.test(e.content || "")).map(e => ({
        timestamp: e.timestamp,
        person: e.actor,
        coordinates: e.content.match(/-?\d+\.\d+/g)?.join(", ") || "N/A",
        location: e.content,
        reason: getForensicExplanation(e.content, "geolocational ping")
      })),
      anomalySummary: caseData.anomalies.map(a => ({
        category: a.category,
        risk: a.risk,
        description: a.description,
        evidence: a.evidence,
        recommendation: a.recommendation
      })),
      networkAnalysis: `The communication network involves ${caseData.graph.nodes.length} entities with ${caseData.graph.links.filter(l => l.value > 0).length} active connections. Primary hubs show heavy communication asymmetrical density, pointing directly to organized coordination.`,
      recommendations: [
        "Acquire cellular carrier tower registration logs surrounding the exfiltration timeframe.",
        "Submit official subpoenas for encrypted chat database metadata backups.",
        "Conduct forensic disk imaging of local system drive structures to recover wiped DB-WAL transactions.",
        "Initiate domain takedown protocols for flagged phishing lookalikes."
      ],
      conclusion: `Investigation evidence package demonstrates a high likelihood of coordinated digital exfiltration. The target data matches the anomalies footprint of ${caseData.name}.`
    };
          name: s.name,
          alias: s.alias,
          role: s.role,
          riskLevel: isPrimary ? "High" : "Medium",
          assessment: isPrimary
            ? `${s.name} (${s.alias}), holds a pivotal role in this operation. Digital footprints tie this account directly to Git access anomalies, competitor handshakes, and co-location GPS events.`
            : `${s.name} (${s.alias}), acted as a coordinate contact. Maintained communication lines with the primary suspect immediately preceding high-risk actions.`,
          flaggedReason: flagReason,
          connections
        ,
      }),
      
          return {
      executiveSummary: `Forensic analysis of ${caseData.name}. ${caseData.description} Digital evidence spans ${caseData.timeline.length} logs including chat messages, cell logs, and geolocational data pings. Key findings expose coordinated exfiltration indicators and anti-forensic activities between primary targets.`,
      suspectProfiles: caseData.suspects.map(s => {
        const isPrimary = s.role.toLowerCase().includes("suspect") || s.role.toLowerCase().includes("lead");
        // Flagged reason based on timeline events involving this suspect
        const relatedEvents = caseData.timeline.filter(e => (e.actor === s.name || e.recipient === s.name) && e.severity === "Suspicious");
        const flagReason = relatedEvents.length > 0 ? getForensicExplanation(relatedEvents[0].content, "event") : "No directly flagged events found.";
        // Connections to other suspects via graph links
        const connections = caseData.graph.links
          .filter(l => l.source === s.id || l.target === s.id)
          .map(l => {
            const otherId = l.source === s.id ? l.target : l.source;
            const other = caseData.suspects.find(sus => sus.id === otherId) || { name: otherId };
            return {
              suspect: other.name,
              type: l.type || "communication",
              description: `Connected via ${l.type || "communication"} (${l.value || "unknown"} interactions)`
            ,
          });
        return {
          name: s.name,
          alias: s.alias,
          role: s.role,
          riskLevel: isPrimary ? "High" : "Medium",
          assessment: isPrimary
            ? `${s.name} (${s.alias}) holds a pivotal role in this operation. Digital footprints tie this account directly to Git access anomalies, competitor handshakes, and co-location GPS events.`
            : `${s.name} (${s.alias}) acted as a coordinate contact. Maintained communication lines with the primary suspect immediately preceding high-risk actions.`,
          flaggedReason: flagReason,
          connections
        ,
      }),
      suspiciousCommunications: caseData.timeline.filter(e => e.severity === "Suspicious" && e.type === "chat").map(e => ({
        timestamp: e.timestamp,
        from: e.actor,
        to: e.recipient,
        channel: e.channel,
        content: e.content,
        reason: getForensicExplanation(e.content, "chat")
      })),
      suspiciousCallLogs: caseData.timeline.filter(e => e.type === "call").map(e => ({
        timestamp: e.timestamp,
        caller: e.actor,
        receiver: e.recipient,
        duration: e.content,
        reason: getForensicExplanation(e.content, "call voice")
      })),
      suspiciousKeywords: caseData.timeline.filter(e => /delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i.test(e.content || "")).map(e => {
        let kw = "Unknown";
        const m = e.content.match(/delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i);
        if (m) kw = m[0];
        return {
          keyword: kw,
          context: e.content,
          speaker: e.actor,
          severity: "High",
          interpretation: getForensicExplanation(e.content, "keyword")
      }),
      suspiciousMedia: caseData.timeline.filter(e => e.type === "media" || /tar|zip|gz|png|jpg|exe/i.test(e.content || "")).map(e => ({
        timestamp: e.timestamp,
        actor: e.actor,
        description: e.content,
        reason: getForensicExplanation(e.content, "media/file exfiltration")
      })),
      suspiciousLocations: caseData.timeline.filter(e => e.type === "location" || /gps|coords|broadway/i.test(e.content || "")).map(e => ({
        timestamp: e.timestamp,
        person: e.actor,
        coordinates: e.content.match(/-?\d+\.\d+/g)?.join(", ") || "N/A",
        location: e.content,
        reason: getForensicExplanation(e.content, "geolocational ping")
      })),
      anomalySummary: caseData.anomalies.map(a => ({
        category: a.category,
        risk: a.risk,
        description: a.description,
        evidence: a.evidence,
        recommendation: a.recommendation
      })),
      networkAnalysis: `The communication network involves ${caseData.graph.nodes.length} entities with ${caseData.graph.links.filter(l => l.value > 0).length} active connections. Primary hubs show heavy communication asymmetrical density, pointing directly to organized coordination.`,
      recommendations: [
        "Acquire cellular carrier tower registration logs surrounding the exfiltration timeframe.",
        "Submit official subpoenas for encrypted chat database metadata backups.",
        "Conduct forensic disk imaging of local system drive structures to recover wiped DB-WAL transactions.",
        "Initiate domain takedown protocols for flagged phishing lookalikes."
      ],
      conclusion: `Investigation evidence package demonstrates a high likelihood of coordinated digital exfiltration. The target data matches the anomalies footprint of ${caseData.name}.`
    };
        name: s.name, alias: s.alias, role: s.role,
        riskLevel: isPrimary ? "High" : "Medium",
        assessment: isPrimary 
          ? `${s.name} (${s.alias}), holds a pivotal role in this operation. Digital footprints tie this account directly to Git access anomalies, competitor handshakes, and co-location GPS events.`
          : `${s.name} (${s.alias}), acted as a coordinate contact. Maintained communication lines with the primary suspect immediately preceding high-risk actions.`
      ,
    }),,
    suspiciousCommunications: caseData.timeline.filter(e => e.severity === "Suspicious" && e.type === "chat").map(e => ({
      timestamp: e.timestamp, from: e.actor, to: e.recipient, channel: e.channel, content: e.content,
      reason: getForensicExplanation(e.content, "chat")
    }),),
    suspiciousCallLogs: caseData.timeline.filter(e => e.type === "call").map(e => ({
      timestamp: e.timestamp, caller: e.actor, receiver: e.recipient, duration: e.content,
      reason: getForensicExplanation(e.content, "call voice")
    }),),
    suspiciousKeywords: caseData.timeline.filter(e => /delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i.test(e.content || "")).map(e => {
      let kw = "Unknown";
      const m = e.content.match(/delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i);
      if (m) kw = m[0];
          return {
      executiveSummary: `Forensic analysis of ${caseData.name}. ${caseData.description} Digital evidence spans ${caseData.timeline.length} logs including chat messages, cell logs, and geolocational data pings. Key findings expose coordinated exfiltration indicators and anti-forensic activities between primary targets.`,
      suspectProfiles: caseData.suspects.map(s => {
        const isPrimary = s.role.toLowerCase().includes("suspect") || s.role.toLowerCase().includes("lead");
        // Flagged reason based on timeline events involving this suspect
        const relatedEvents = caseData.timeline.filter(e => (e.actor === s.name || e.recipient === s.name) && e.severity === "Suspicious");
        const flagReason = relatedEvents.length > 0 ? getForensicExplanation(relatedEvents[0].content, "event") : "No directly flagged events found.";
        // Connections to other suspects via graph links
        const connections = caseData.graph.links
          .filter(l => l.source === s.id || l.target === s.id)
          .map(l => {
            const otherId = l.source === s.id ? l.target : l.source;
            const other = caseData.suspects.find(sus => sus.id === otherId) || { name: otherId };
            return {
              suspect: other.name,
              type: l.type || "communication",
              description: `Connected via ${l.type || "communication"} (${l.value || "unknown"} interactions)`
            ,
          });
        return {
          name: s.name,
          alias: s.alias,
          role: s.role,
          riskLevel: isPrimary ? "High" : "Medium",
          assessment: isPrimary
            ? `${s.name} (${s.alias}) holds a pivotal role in this operation. Digital footprints tie this account directly to Git access anomalies, competitor handshakes, and co-location GPS events.`
            : `${s.name} (${s.alias}) acted as a coordinate contact. Maintained communication lines with the primary suspect immediately preceding high-risk actions.`,
          flaggedReason: flagReason,
          connections
        ,
      }),
      suspiciousCommunications: caseData.timeline.filter(e => e.severity === "Suspicious" && e.type === "chat").map(e => ({
        timestamp: e.timestamp,
        from: e.actor,
        to: e.recipient,
        channel: e.channel,
        content: e.content,
        reason: getForensicExplanation(e.content, "chat")
      })),
      suspiciousCallLogs: caseData.timeline.filter(e => e.type === "call").map(e => ({
        timestamp: e.timestamp,
        caller: e.actor,
        receiver: e.recipient,
        duration: e.content,
        reason: getForensicExplanation(e.content, "call voice")
      })),
      suspiciousKeywords: caseData.timeline.filter(e => /delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i.test(e.content || "")).map(e => {
        let kw = "Unknown";
        const m = e.content.match(/delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i);
        if (m) kw = m[0];
        return {
          keyword: kw,
          context: e.content,
          speaker: e.actor,
          severity: "High",
          interpretation: getForensicExplanation(e.content, "keyword")
      }),
      suspiciousMedia: caseData.timeline.filter(e => e.type === "media" || /tar|zip|gz|png|jpg|exe/i.test(e.content || "")).map(e => ({
        timestamp: e.timestamp,
        actor: e.actor,
        description: e.content,
        reason: getForensicExplanation(e.content, "media/file exfiltration")
      })),
      suspiciousLocations: caseData.timeline.filter(e => e.type === "location" || /gps|coords|broadway/i.test(e.content || "")).map(e => ({
        timestamp: e.timestamp,
        person: e.actor,
        coordinates: e.content.match(/-?\d+\.\d+/g)?.join(", ") || "N/A",
        location: e.content,
        reason: getForensicExplanation(e.content, "geolocational ping")
      })),
      anomalySummary: caseData.anomalies.map(a => ({
        category: a.category,
        risk: a.risk,
        description: a.description,
        evidence: a.evidence,
        recommendation: a.recommendation
      })),
      networkAnalysis: `The communication network involves ${caseData.graph.nodes.length} entities with ${caseData.graph.links.filter(l => l.value > 0).length} active connections. Primary hubs show heavy communication asymmetrical density, pointing directly to organized coordination.`,
      recommendations: [
        "Acquire cellular carrier tower registration logs surrounding the exfiltration timeframe.",
        "Submit official subpoenas for encrypted chat database metadata backups.",
        "Conduct forensic disk imaging of local system drive structures to recover wiped DB-WAL transactions.",
        "Initiate domain takedown protocols for flagged phishing lookalikes."
      ],
      conclusion: `Investigation evidence package demonstrates a high likelihood of coordinated digital exfiltration. The target data matches the anomalies footprint of ${caseData.name}.`
    };
        keyword: kw,
        context: e.content,
        speaker: e.actor,
        severity: "High",
        interpretation: getForensicExplanation(e.content, "keyword")
      ,
    }),,
    suspiciousMedia: caseData.timeline.filter(e => e.type === "media" || /tar|zip|gz|png|jpg|exe/i.test(e.content || "")).map(e => ({
      timestamp: e.timestamp, actor: e.actor, description: e.content,
      reason: getForensicExplanation(e.content, "media/file exfiltration")
    }),),
    suspiciousLocations: caseData.timeline.filter(e => e.type === "location" || /gps|coords|broadway/i.test(e.content || "")).map(e => ({
      timestamp: e.timestamp, person: e.actor, coordinates: e.content.match(/-?\d+\.\d+/g)?.join(", ") || "N/A", location: e.content,
      reason: getForensicExplanation(e.content, "geolocational ping")
    }),),
    anomalySummary: caseData.anomalies.map(a => ({
      category: a.category, risk: a.risk, description: a.description,
      evidence: a.evidence, recommendation: a.recommendation
    }),),
    networkAnalysis: `The communication network involves ${caseData.graph.nodes.length} entities with ${caseData.graph.links.filter(l => l.value > 0).length} active connections. Primary hubs show heavy communication asymmetrical density, pointing directly to organized coordination.`,
    recommendations: [
      "Acquire cellular carrier tower registration logs surrounding the exfiltration timeframe.",
      "Submit official subpoenas for encrypted chat database metadata backups.",
      "Conduct forensic disk imaging of local system drive structures to recover wiped DB-WAL transactions.",
      "Initiate domain takedown protocols for flagged phishing lookalikes."
    ],
    conclusion: `Investigation evidence package demonstrates a high likelihood of coordinated digital exfiltration. The target data matches the anomalies footprint of ${caseData.name}.`
  };
}

// ═══════════════════════════════════════════════════════════════
// 5. EXTERNAL FILE PARSER & PRESET BUILDER — powered by Gemini 2.5 Flash
//    Reason: needs large context window and schema formatting
// ═══════════════════════════════════════════════════════════════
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
      executiveSummary: `Forensic analysis of ${caseData.name}. ${caseData.description} Digital evidence spans ${caseData.timeline.length} logs including chat messages, cell logs, and geolocational data pings. Key findings expose coordinated exfiltration indicators and anti-forensic activities between primary targets.`,
      suspectProfiles: caseData.suspects.map(s => {
        const isPrimary = s.role.toLowerCase().includes("suspect") || s.role.toLowerCase().includes("lead");
        // Flagged reason based on timeline events involving this suspect
        const relatedEvents = caseData.timeline.filter(e => (e.actor === s.name || e.recipient === s.name) && e.severity === "Suspicious");
        const flagReason = relatedEvents.length > 0 ? getForensicExplanation(relatedEvents[0].content, "event") : "No directly flagged events found.";
        // Connections to other suspects via graph links
        const connections = caseData.graph.links
          .filter(l => l.source === s.id || l.target === s.id)
          .map(l => {
            const otherId = l.source === s.id ? l.target : l.source;
            const other = caseData.suspects.find(sus => sus.id === otherId) || { name: otherId };
            return {
              suspect: other.name,
              type: l.type || "communication",
              description: `Connected via ${l.type || "communication"} (${l.value || "unknown"} interactions)`
            ,
          });
        return {
          name: s.name,
          alias: s.alias,
          role: s.role,
          riskLevel: isPrimary ? "High" : "Medium",
          assessment: isPrimary
            ? `${s.name} (${s.alias}) holds a pivotal role in this operation. Digital footprints tie this account directly to Git access anomalies, competitor handshakes, and co-location GPS events.`
            : `${s.name} (${s.alias}) acted as a coordinate contact. Maintained communication lines with the primary suspect immediately preceding high-risk actions.`,
          flaggedReason: flagReason,
          connections
        ,
      }),
      suspiciousCommunications: caseData.timeline.filter(e => e.severity === "Suspicious" && e.type === "chat").map(e => ({
        timestamp: e.timestamp,
        from: e.actor,
        to: e.recipient,
        channel: e.channel,
        content: e.content,
        reason: getForensicExplanation(e.content, "chat")
      })),
      suspiciousCallLogs: caseData.timeline.filter(e => e.type === "call").map(e => ({
        timestamp: e.timestamp,
        caller: e.actor,
        receiver: e.recipient,
        duration: e.content,
        reason: getForensicExplanation(e.content, "call voice")
      })),
      suspiciousKeywords: caseData.timeline.filter(e => /delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i.test(e.content || "")).map(e => {
        let kw = "Unknown";
        const m = e.content.match(/delete|wipe|btc|wallet|swapped|imsi|payment|transfer/i);
        if (m) kw = m[0];
        return {
          keyword: kw,
          context: e.content,
          speaker: e.actor,
          severity: "High",
          interpretation: getForensicExplanation(e.content, "keyword")
      }),
      suspiciousMedia: caseData.timeline.filter(e => e.type === "media" || /tar|zip|gz|png|jpg|exe/i.test(e.content || "")).map(e => ({
        timestamp: e.timestamp,
        actor: e.actor,
        description: e.content,
        reason: getForensicExplanation(e.content, "media/file exfiltration")
      })),
      suspiciousLocations: caseData.timeline.filter(e => e.type === "location" || /gps|coords|broadway/i.test(e.content || "")).map(e => ({
        timestamp: e.timestamp,
        person: e.actor,
        coordinates: e.content.match(/-?\d+\.\d+/g)?.join(", ") || "N/A",
        location: e.content,
        reason: getForensicExplanation(e.content, "geolocational ping")
      })),
      anomalySummary: caseData.anomalies.map(a => ({
        category: a.category,
        risk: a.risk,
        description: a.description,
        evidence: a.evidence,
        recommendation: a.recommendation
      })),
      networkAnalysis: `The communication network involves ${caseData.graph.nodes.length} entities with ${caseData.graph.links.filter(l => l.value > 0).length} active connections. Primary hubs show heavy communication asymmetrical density, pointing directly to organized coordination.`,
      recommendations: [
        "Acquire cellular carrier tower registration logs surrounding the exfiltration timeframe.",
        "Submit official subpoenas for encrypted chat database metadata backups.",
        "Conduct forensic disk imaging of local system drive structures to recover wiped DB-WAL transactions.",
        "Initiate domain takedown protocols for flagged phishing lookalikes."
      ],
      conclusion: `Investigation evidence package demonstrates a high likelihood of coordinated digital exfiltration. The target data matches the anomalies footprint of ${caseData.name}.`
    };
        ...preset,
        results: matchedEvents.slice(0, 3).map(e => ({
          time: e.timestamp ? new Date(e.timestamp).toLocaleString() : "Unknown Time",
          from: e.actor || "Unknown",
          to: e.recipient || "None",
          channel: e.channel || "Unknown",
          message: e.content || ""
        }),)
      ,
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
    
    // Categorize event types based on content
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
  }),);

  const anomalies = timeline.filter(ev => ev.severity === "Suspicious").map((ev, i) => ({
    id: `anom_custom_${i}`,
    risk: "Medium",
    category: "Keyword Match",
    description: `Suspicious activity flagged in message content: "${ev.content.substring(0, 50)}..."`,
    evidence: `${ev.actor}: "${ev.content}"`,
    recommendation: "Review communications around this timestamp.",
    linkedEventId: ev.id
  }),);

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

  const nodes = suspects.map(s => ({ id: s.name, type: s.role.toLowerCase() === "primary suspect" ? "suspect" : "associate", count: timeline.filter(e => e.actor === s.name).length }),);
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
  if (!isGeminiAvailable) {
    return buildFallbackCustomCase(fileName, fileText);
  }

  const prompt = `You are ForensicAI, an advanced digital forensics data parser and analyst. 
You are given a raw forensic data file (it could be chat transcripts, CSV server logs, GPS dumps, system reports, or partial extraction logs).
Your task is to parse this data, identify the suspects involved, construct a clean chronological timeline of events, detect and flag any security risks/anomalies, build a communication graph, and define 3 custom presets relevant to searching this specific data.

FILE NAME: ${fileName}
FILE CONTENT:
${fileText.slice(0, 120000)}

Please analyze the file contents carefully and output a single, valid, structured JSON object representing this case.
The JSON must follow this exact structure (do NOT include markdown fences, return ONLY valid raw JSON):
{
  "id": "generated_unique_id",
  "name": "Case Title (e.g., 'Case CaseName: Investigative Focus')",
  "description": "A detailed 2-3 sentence overview of what is contained in this dataset and the apparent activity being investigated.",
  "status": "Active - Flagged",
  "investigator": "System AI Parser",
  "dateCreated": "2026-05-21T00:00:00Z",
  "metrics": {
    "totalMessages": <number of chat messages parsed>,
    "totalCalls": <number of voice/video calls parsed>,
    "flaggedContacts": <number of suspicious contacts/actors identified>,
    "dataHealth": "Good (95%)",
    "uploadedFiles": ["${fileName}"],
    "filesCount": <number of lines or files/records parsed>
  },
  "suspects": [
    {
      "id": "unique_suspect_id",
      "name": "Full Name of person",
      "phone": "Phone Number if found, or N/A",
      "alias": "Alias/Handle if found, or N/A",
      "role": "Role in this case (e.g., Suspect, Associate, Victim)",
      "avatar": "Emoji avatar, e.g. 👤, 👩‍💻, 👨‍💼"
    }
  ],
  "anomalies": [
    {
      "id": "anom_1",
      "risk": "High/Medium/Low",
      "category": "Reason for anomaly (e.g. Coded Language, Location Match, Anti-Forensic, File Sharing)",
      "description": "What was detected, who was involved.",
      "evidence": "Exact quotes or data from the file proving this anomaly.",
      "recommendation": "Suggested investigative follow-up action.",
      "linkedEventId": "id of the timeline event where this occurs"
    }
  ],
  "timeline": [
    {
      "id": "ev_1",
      "timestamp": "ISO-8601 formatted timestamp if found, or sequential timestamps starting at 2026-05-15T09:00:00Z",
      "type": "chat/call/location/media",
      "actor": "Name of the person performing the action (must match names in suspects list)",
      "recipient": "Recipient name (or 'None' if location/media)",
      "content": "Message text or details of the event",
      "channel": "Platform/Channel (e.g., Signal, WhatsApp, GPS, Git Logs, SMS)",
      "severity": "Suspicious/Normal"
    }
  ],
  "graph": {
    "nodes": [
      { "id": "Suspect Name", "type": "suspect/associate/flagged/victim", "count": <number of events they are actor in> }
    ],
    "links": [
      { "source": "Name A", "target": "Name B", "value": <number of direct messages/calls between them>, "type": "relationship type" }
    ]
  },
  "presets": [
    {
      "query": "Suspect-specific query, e.g., 'Trace payments and transfers.'",
      "intent": "Search intent, e.g., 'Identify financial transfer transactions'",
      "translation": "SELECT * FROM transactions WHERE content LIKE '%money%' OR content LIKE '%transfer%'",
      "summary": "1-2 sentence preview of what the data shows",
      "sources": ["e.g. SMS", "WhatsApp"],
      "confidence": 95,
      "results": [
        { "time": "2026-05-15 12:00", "from": "Name", "to": "Name", "channel": "WhatsApp", "message": "The relevant message" }
      ],
      "suggestions": ["Investigative suggestion 1", "Investigative suggestion 2"]
    }
  ]
}

CRITICAL RULES:
1. Identify all unique names/actors from the file and put them in the suspects list.
2. Build the timeline chronologically from the data in the file. Extract as many events as possible (up to 30 keys).
3. If there are no timestamps, assign sequential timestamps so that they order nicely.
4. Flag 2-3 genuine anomalies/risks present in the data (like suspicious keywords, co-locations, deletion coordinates, threatening messages).
5. Build the graph nodes and links to match the communication patterns in the file text.
6. Create 3 relevant presets that fit the actual file content.
7. Ensure the output is valid JSON.`;

  try {
    const response = await geminiAI.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    const text = response.text.trim();
    const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    const parsed = JSON.parse(cleaned);
    
    if (!parsed.presets || parsed.presets.length === 0) {
      parsed.presets = getCasePresets(parsed);
    }
    
    return parsed;
  } catch (err) {
    console.error("AI parseAndStructureCaseWithAI failed, running fallback:", err);
    return buildFallbackCustomCase(fileName, fileText);
  }
}

// ─── Export availability flags ───
export const isAIAvailable = isGeminiAvailable || isGroqAvailable;
export const aiModelsStatus = {
  gemini: { available: isGeminiAvailable, model: "Gemini 2.5 Flash", role: "Deep Analysis & Reports", tokenLimit: "1M" },
  groqChat: { available: isGroqAvailable, model: getModelDisplayName(activeChatModel), role: "AI Chatbot (via Groq)", tokenLimit: "131K" },
  groqGuide: { available: isGroqAvailable, model: getModelDisplayName(activeGuideModel), role: "Screen Guidance (via Groq)", tokenLimit: "131K" }
};
