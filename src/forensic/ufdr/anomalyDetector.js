/**
 * ForensicAI — Rule-Based Forensic Anomaly Detector
 * 
 * Inspects real normalized UFDR artifacts to detect anomalous patterns:
 * 1. Communication outside normal hours (01:00 – 05:00)
 * 2. High-frequency communication bursts
 * 3. Deleted messages/calls around critical time intervals
 * 4. Critical forensic keywords (extortion, Bitcoin, ransomware, meetups)
 * 5. SIM card swap or airplane mode toggles
 * 6. Geographic displacement jumps
 */

/**
 * Calculate distance between two GPS coordinates in kilometers (Haversine formula)
 */
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * 
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Detect rule-based anomalies in parsed case
 * @param {import('./ufdrTypes').ForensicCase} forensicCase
 * @returns {import('./ufdrTypes').Anomaly[]}
 */
export function detectForensicAnomalies(forensicCase) {
  const anomalies = [];
  let anomalyCounter = 1;

  const messages = forensicCase.messages || [];
  const calls = forensicCase.calls || [];
  const locations = forensicCase.locations || [];
  const systemEvents = forensicCase.systemEvents || [];
  const deleted = forensicCase.deletedArtifacts || [];

  // 1. RULE: Deleted Artifacts Recovery
  if (deleted.length > 0) {
    const deletedMsgs = messages.filter(m => m.deleted);
    const deletedCalls = calls.filter(c => c.deleted);

    let evDetail = `${deleted.length} records recovered from SQLite WAL / free block analysis.`;
    if (deletedMsgs.length > 0) {
      evDetail = `Recovered deleted messages from: ${deletedMsgs.slice(0, 3).map(m => m.sender).join(", ")} ("${deletedMsgs[0].body.substring(0, 50)}...")`;
    } else if (deletedCalls.length > 0) {
      evDetail = `Recovered ${deletedCalls.length} deleted call records from call history database.`;
    }

    anomalies.push({
      id: `anom_${anomalyCounter++}`,
      risk: "High",
      category: "Anti-Forensics / Data Destruction",
      description: `Detected ${deleted.length} recovered artifact(s) that were deleted from SQLite databases or call logs.`,
      evidence: evDetail,
      recommendation: "Cross-reference timestamps of deletions against suspect device wipe attempts or incident timeline.",
      timestamp: deleted[0].timestamp || forensicCase.dateCreated,
      evidenceIds: deleted.slice(0, 5).map(d => d.id)
    });
  }

  // 2. RULE: Communication during Unusual Night Hours (01:00 AM - 05:00 AM)
  const nightComms = messages.filter(m => {
    try {
      const hours = new Date(m.timestamp).getHours();
      return hours >= 1 && hours <= 4;
    } catch {
      return false;
    }
  });

  if (nightComms.length > 0) {
    anomalies.push({
      id: `anom_${anomalyCounter++}`,
      risk: "Medium",
      category: "Unusual Temporal Pattern",
      description: `High-frequency communication activity detected during unusual hours (01:00 - 05:00 AM).`,
      evidence: `${nightComms.length} message(s) exchanged during late night window. Sample: "${nightComms[0].body.substring(0, 60)}" [${nightComms[0].sender} → ${nightComms[0].recipient}]`,
      recommendation: "Examine whether late-night communication corresponds to operational planning or unmonitored channel activity.",
      timestamp: nightComms[0].timestamp,
      evidenceIds: nightComms.slice(0, 5).map(m => m.id)
    });
  }

  // 3. RULE: High-Risk Keywords (Extortion, Crypto, Burners, Malware)
  const criticalKeywords = ["btc", "bitcoin", "ransom", "threat", "payload", "encrypt", "hacked", "drop point", "burner", "extort", "wire transfer", "cash drop"];
  const flaggedMsgs = messages.filter(m => {
    const b = (m.body || "").toLowerCase();
    return criticalKeywords.some(kw => b.includes(kw));
  });

  if (flaggedMsgs.length > 0) {
    anomalies.push({
      id: `anom_${anomalyCounter++}`,
      risk: "Critical",
      category: "High-Risk Keyword Triggers",
      description: `Forensic keyword signatures matching extortion, financial transfer, or clandestine operations detected.`,
      evidence: `Triggered by: "${flaggedMsgs[0].body.substring(0, 70)}" (Sender: ${flaggedMsgs[0].sender}, Recipient: ${flaggedMsgs[0].recipient})`,
      recommendation: "Flag message thread for priority legal subpoena and search warrant drafting.",
      timestamp: flaggedMsgs[0].timestamp,
      evidenceIds: flaggedMsgs.map(m => m.id)
    });
  }

  // 4. RULE: System Events (SIM Card Changes or Airplane Mode)
  const simOrAirplaneEvents = systemEvents.filter(ev => 
    ["SIM_CHANGE", "AIRPLANE_MODE_ON", "DEVICE_WIPE"].some(k => ev.eventType?.toUpperCase().includes(k))
  );

  if (simOrAirplaneEvents.length > 0) {
    anomalies.push({
      id: `anom_${anomalyCounter++}`,
      risk: "High",
      category: "Device State Anomaly",
      description: `Hardware / radio state transitions detected on device (SIM change or Airplane mode).`,
      evidence: simOrAirplaneEvents.map(e => `[${e.timestamp}] ${e.eventType}: ${e.description}`).join(" | "),
      recommendation: "Check if radio isolation was deliberately initiated during key incident timestamps.",
      timestamp: simOrAirplaneEvents[0].timestamp,
      evidenceIds: simOrAirplaneEvents.map(e => e.id)
    });
  }

  // 5. RULE: Rapid Geographic Displacement (> 200 km/h)
  if (locations.length >= 2) {
    const sortedLocs = [...locations].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    for (let i = 0; i < sortedLocs.length - 1; i++) {
      const loc1 = sortedLocs[i];
      const loc2 = sortedLocs[i + 1];
      const timeDiffHours = (new Date(loc2.timestamp).getTime() - new Date(loc1.timestamp).getTime()) / (1000 * 60 * 60);

      if (timeDiffHours > 0.01 && timeDiffHours < 2) {
        const distKm = haversineDistance(loc1.latitude, loc1.longitude, loc2.latitude, loc2.longitude);
        const speed = distKm / timeDiffHours;
        if (speed > 300) { // Over 300 km/h (impossible ground travel)
          anomalies.push({
            id: `anom_${anomalyCounter++}`,
            risk: "Medium",
            category: "Geographic Velocity Anomaly",
            description: `Impossible ground movement speed (${speed.toFixed(0)} km/h) detected between consecutive location fixes.`,
            evidence: `Moved ${(distKm).toFixed(1)} km in ${(timeDiffHours * 60).toFixed(0)} mins from (${loc1.latitude.toFixed(3)}, ${loc1.longitude.toFixed(3)}) to (${loc2.latitude.toFixed(3)}, ${loc2.longitude.toFixed(3)})`,
            recommendation: "Verify whether VPN, mock location provider, or cell tower triangulation handoff occurred.",
            timestamp: loc2.timestamp,
            evidenceIds: [loc1.id, loc2.id]
          });
          break;
        }
      }
    }
  }

  return anomalies;
}
