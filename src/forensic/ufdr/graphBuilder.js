/**
 * ForensicAI — Communication & Network Graph Builder
 * 
 * Dynamically constructs graph nodes and weighted interaction links
 * for D3 ForceGraph visualization from extracted calls, messages, and contacts.
 */

/**
 * Build graph nodes and links from case data
 * @param {import('./ufdrTypes').ForensicCase} forensicCase
 * @returns {import('./ufdrTypes').CommunicationGraph}
 */
export function buildCommunicationGraph(forensicCase) {
  const nodeMap = new Map();
  const linkMap = new Map();

  const suspects = forensicCase.suspects || [];

  // 1. Initialize nodes from suspects/entities
  suspects.forEach(s => {
    nodeMap.set(s.name, {
      id: s.name,
      type: s.role?.toLowerCase().includes("flagged") || s.riskLevel === "Suspicious" ? "suspect" : "associate",
      count: s.interactionCount || 1,
      role: s.role,
      alias: s.alias
    });
  });

  // Helper to record an edge/interaction
  function addInteraction(sourceName, targetName, interactionType = "message") {
    if (!sourceName || !targetName || sourceName === targetName) return;
    if (sourceName === "Unknown" || targetName === "Unknown" || sourceName === "None" || targetName === "None") return;

    // Ensure nodes exist
    if (!nodeMap.has(sourceName)) {
      nodeMap.set(sourceName, { id: sourceName, type: "associate", count: 1 });
    } else {
      nodeMap.get(sourceName).count++;
    }

    if (!nodeMap.has(targetName)) {
      nodeMap.set(targetName, { id: targetName, type: "associate", count: 1 });
    } else {
      nodeMap.get(targetName).count++;
    }

    // Canonical link key (alphabetical to aggregate bidirectional interactions)
    const pair = [sourceName, targetName].sort();
    const linkKey = `${pair[0]}::${pair[1]}`;

    if (!linkMap.has(linkKey)) {
      linkMap.set(linkKey, {
        source: sourceName,
        target: targetName,
        value: 1,
        type: interactionType
      });
    } else {
      const existing = linkMap.get(linkKey);
      existing.value += 1;
    }
  }

  // 2. Add links from Messages
  (forensicCase.messages || []).forEach(msg => {
    if (msg.sender && msg.recipient) {
      addInteraction(msg.sender, msg.recipient, "message");
    }
  });

  // 3. Add links from Calls
  (forensicCase.calls || []).forEach(call => {
    const callerName = call.contactName || call.caller;
    const receiverName = call.receiver;
    if (callerName && receiverName) {
      addInteraction(callerName, receiverName, "call");
    }
  });

  // 4. Fallback connected graph for isolated suspects if links are sparse
  const nodes = Array.from(nodeMap.values());
  const links = Array.from(linkMap.values());

  if (nodes.length > 1 && links.length === 0) {
    for (let i = 0; i < nodes.length - 1; i++) {
      links.push({
        source: nodes[i].id,
        target: nodes[i + 1].id,
        value: 1,
        type: "direct"
      });
    }
  }

  return { nodes, links };
}
