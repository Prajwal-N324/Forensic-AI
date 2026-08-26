/**
 * ForensicAI — Unified Timeline Builder
 * 
 * Constructs a single, chronologically ordered, rich timeline from all extracted
 * forensic artifact categories (Calls, Messages, GPS, Browser, Files, Apps, System Events).
 */

/**
 * Assess initial severity based on keyword indicators or abnormal properties
 * @param {string} text
 * @param {boolean} isDeleted
 * @returns {"Normal"|"Suspicious"|"Critical"}
 */
function assessSeverity(text = "", isDeleted = false) {
  if (isDeleted) return "Suspicious";
  const lower = (text || "").toLowerCase();
  const criticalKeywords = ["btc", "bitcoin", "ransom", "threat", "payload", "encrypt", "hacked", "drop point", "burner", "extort", "wire transfer", "kill", "classified"];
  const suspiciousKeywords = ["delete", "cleaner", "wipe", "sim", "untraceable", "cash", "meet", "secret", "destroy", "proxy", "vpn", "tor"];

  if (criticalKeywords.some(kw => lower.includes(kw))) return "Critical";
  if (suspiciousKeywords.some(kw => lower.includes(kw))) return "Suspicious";
  return "Normal";
}

/**
 * Build unified timeline events from normalized case artifacts
 * @param {import('./ufdrTypes').ForensicCase} forensicCase
 * @returns {import('./ufdrTypes').TimelineEvent[]}
 */
export function buildUnifiedTimeline(forensicCase) {
  const events = [];

  // 1. Messages (SMS, WhatsApp, Telegram, Signal, etc.)
  (forensicCase.messages || []).forEach((msg, i) => {
    const sev = assessSeverity(msg.body, msg.deleted);
    events.push({
      id: `ev_msg_${msg.id || i + 1}`,
      timestamp: msg.timestamp,
      type: "chat",
      actor: msg.sender || "Unknown",
      recipient: msg.recipient || "Device User",
      content: msg.body ? (msg.deleted ? `[RECOVERED DELETED] ${msg.body}` : msg.body) : `[${msg.sourceApp} Media Attachment]`,
      channel: msg.sourceApp || "Chat",
      severity: sev,
      deleted: Boolean(msg.deleted),
      provenance: msg.provenance
    });
  });

  // 2. Calls
  (forensicCase.calls || []).forEach((call, i) => {
    const isMissed = call.direction?.toLowerCase().includes("miss") || call.duration === 0;
    const durStr = call.duration > 0 ? `${Math.floor(call.duration / 60)}m ${call.duration % 60}s` : "0s (Missed/Rejected)";
    const content = `${call.direction} ${call.callType} Call (${durStr})${call.contactName ? ` [${call.contactName}]` : ""}`;
    const sev = call.deleted ? "Suspicious" : isMissed ? "Normal" : "Normal";

    events.push({
      id: `ev_call_${call.id || i + 1}`,
      timestamp: call.timestamp,
      type: "call",
      actor: call.caller || "Unknown",
      recipient: call.receiver || "Device User",
      content,
      channel: call.sourceApp || "Cellular",
      severity: sev,
      deleted: Boolean(call.deleted),
      provenance: call.provenance
    });
  });

  // 3. Locations (GPS, Cell, WiFi)
  (forensicCase.locations || []).forEach((loc, i) => {
    const coordStr = `${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`;
    const addressStr = loc.address ? ` at ${loc.address}` : "";
    events.push({
      id: `ev_loc_${loc.id || i + 1}`,
      timestamp: loc.timestamp,
      type: "location",
      actor: loc.associatedUser || forensicCase.device?.make ? `${forensicCase.device.make} ${forensicCase.device.model}` : "Device User",
      recipient: "None",
      content: `Geographic fix recorded: ${coordStr}${addressStr} (Accuracy: ±${loc.accuracy || 10}m)`,
      channel: loc.source || "GPS Fix",
      severity: "Normal",
      deleted: false,
      provenance: loc.provenance
    });
  });

  // 4. Browser History
  (forensicCase.browserHistory || []).forEach((web, i) => {
    const sev = assessSeverity(web.title + " " + web.url, false);
    events.push({
      id: `ev_web_${web.id || i + 1}`,
      timestamp: web.timestamp,
      type: "browser",
      actor: "Browser Activity",
      recipient: "None",
      content: `Visited: ${web.title || web.url}${web.searchTerm ? ` (Search: "${web.searchTerm}")` : ""}`,
      channel: web.browser || "Web Browser",
      severity: sev,
      deleted: false,
      provenance: web.provenance
    });
  });

  // 5. Media & Files
  (forensicCase.media || []).forEach((m, i) => {
    events.push({
      id: `ev_media_${m.id || i + 1}`,
      timestamp: m.created || forensicCase.dateCreated,
      type: "media",
      actor: m.sourceApp || "Camera",
      recipient: "None",
      content: `${m.category ? m.category.toUpperCase() : "Media"} recorded: ${m.filename} (${(m.size / 1024).toFixed(1)} KB)${m.deleted ? " [Recovered]" : ""}`,
      channel: m.sourceApp || "Media Capture",
      severity: m.deleted ? "Suspicious" : "Normal",
      deleted: Boolean(m.deleted),
      provenance: m.provenance
    });
  });

  // 6. System Events (SIM changes, Boot, Airplane mode)
  (forensicCase.systemEvents || []).forEach((sys, i) => {
    const isSuspicious = ["SIM_CHANGE", "AIRPLANE_MODE_ON", "DEVICE_WIPE", "STORAGE_MOUNT"].some(k => sys.eventType?.toUpperCase().includes(k));
    events.push({
      id: `ev_sys_${sys.id || i + 1}`,
      timestamp: sys.timestamp,
      type: "system",
      actor: "System Kernel",
      recipient: "None",
      content: `System Event [${sys.eventType}]: ${sys.description}`,
      channel: sys.source || "OS Logs",
      severity: isSuspicious ? "Suspicious" : "Normal",
      deleted: false,
      provenance: sys.provenance
    });
  });

  // Sort chronologically ascending
  events.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  // Fallback if container had no timeline items
  if (events.length === 0) {
    events.push({
      id: "ev_init_0",
      timestamp: forensicCase.dateCreated || new Date().toISOString(),
      type: "system",
      actor: forensicCase.extraction?.operator || "Forensic Parser",
      recipient: "None",
      content: `UFDR container extraction completed. ${forensicCase.description}`,
      channel: "Ingestion Engine",
      severity: "Normal",
      deleted: false
    });
  }

  return events;
}
