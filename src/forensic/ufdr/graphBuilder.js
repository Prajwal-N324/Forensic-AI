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

  // Build bidirectional mapping between suspect/contact names and their phone numbers/identifiers
  const numberToOwner = new Map();
  const ownerToNumbers = new Map();

  function recordOwnerMapping(ownerName, numberOrId) {
    if (!ownerName || !numberOrId || ownerName === numberOrId) return;
    const cleanNum = String(numberOrId).trim();
    if (!cleanNum || cleanNum === "Unknown" || cleanNum === "None" || cleanNum === "N/A" || cleanNum === "Device User") return;
    numberToOwner.set(cleanNum, ownerName);
    if (!ownerToNumbers.has(ownerName)) {
      ownerToNumbers.set(ownerName, new Set());
    }
    ownerToNumbers.get(ownerName).add(cleanNum);
  }

  // 1. Map from extracted contacts
  (forensicCase.contacts || []).forEach(c => {
    const name = c.name;
    if (!name) return;
    (c.phoneNumbers || []).forEach(p => recordOwnerMapping(name, p));
    (c.emailAddresses || []).forEach(e => recordOwnerMapping(name, e));
    (c.accounts || []).forEach(a => recordOwnerMapping(name, a));
    if (c.phone) recordOwnerMapping(name, c.phone);
  });

  // 2. Map from suspects
  suspects.forEach(s => {
    const name = s.name;
    if (!name) return;
    if (s.phone) recordOwnerMapping(name, s.phone);
    if (Array.isArray(s.identifiers)) {
      s.identifiers.forEach(id => recordOwnerMapping(name, id));
    }
  });

  // 3. Map from flaggedContactsList
  (forensicCase.flaggedContactsList || []).forEach(fc => {
    if (fc.name && fc.phone) recordOwnerMapping(fc.name, fc.phone);
  });

  // 4. Initialize nodes from suspects/entities
  suspects.forEach(s => {
    const isPhone = /^(\+|00)?[0-9\-\s\(\)]{6,20}$/.test(s.name.trim());
    const owner = numberToOwner.get(s.name);
    nodeMap.set(s.name, {
      id: s.name,
      type: isPhone ? "contact" : (s.role?.toLowerCase().includes("flagged") || s.riskLevel === "Suspicious" ? "suspect" : (s.role?.toLowerCase().includes("suspect") ? "suspect" : "associate")),
      count: s.interactionCount || 1,
      role: isPhone ? (owner ? `Contact (${owner})` : "Contact Number") : (s.role || "Suspect"),
      alias: s.alias
    });
  });

  // Helper to record an edge/interaction
  function addInteraction(sourceName, targetName, interactionType = "message", weight = 1) {
    if (!sourceName || !targetName || sourceName === targetName) return;
    if (sourceName === "Unknown" || targetName === "Unknown" || sourceName === "None" || targetName === "None") return;

    const isSourcePhone = /^(\+|00)?[0-9\-\s\(\)]{6,20}$/.test(sourceName.trim());
    const isTargetPhone = /^(\+|00)?[0-9\-\s\(\)]{6,20}$/.test(targetName.trim());

    // Ensure source node exists
    if (!nodeMap.has(sourceName)) {
      const owner = numberToOwner.get(sourceName);
      nodeMap.set(sourceName, {
        id: sourceName,
        type: isSourcePhone ? "contact" : "associate",
        count: 1,
        role: isSourcePhone ? (owner ? `Contact (${owner})` : "Contact Number") : "Associate"
      });
    } else {
      nodeMap.get(sourceName).count += weight;
    }

    // Ensure target node exists
    if (!nodeMap.has(targetName)) {
      const owner = numberToOwner.get(targetName);
      nodeMap.set(targetName, {
        id: targetName,
        type: isTargetPhone ? "contact" : "associate",
        count: 1,
        role: isTargetPhone ? (owner ? `Contact (${owner})` : "Contact Number") : "Associate"
      });
    } else {
      nodeMap.get(targetName).count += weight;
    }

    // Canonical link key (alphabetical to aggregate bidirectional interactions of same type)
    const pair = [sourceName, targetName].sort();
    const linkKey = `${pair[0]}::${pair[1]}::${interactionType}`;

    if (!linkMap.has(linkKey)) {
      linkMap.set(linkKey, {
        source: sourceName,
        target: targetName,
        value: weight,
        type: interactionType
      });
    } else {
      const existing = linkMap.get(linkKey);
      existing.value += weight;
    }
  }

  // 5. Connect every active contact identifier / phone number to its suspect owner
  numberToOwner.forEach((ownerName, number) => {
    // Connect if the contact number exists in the graph or is an active communicator
    if (nodeMap.has(number) && nodeMap.has(ownerName)) {
      const node = nodeMap.get(number);
      node.type = "contact";
      if (!node.role || node.role === "Associate" || node.role === "Contact Number") {
        node.role = `Contact (${ownerName})`;
      }
      addInteraction(ownerName, number, "contact", 1);
    }
  });

  // 6. Add links from Messages
  (forensicCase.messages || []).forEach(msg => {
    const sender = msg.sender;
    const recipient = msg.recipient;
    const senderNum = msg.sender_number || msg.senderNumber;
    const recipientNum = msg.recipient_number || msg.recipientNumber;
    const app = (msg.sourceApp || msg.application || msg.channel || "message").toLowerCase();
    const interactionType = app.includes("whatsapp") ? "whatsapp" : (app.includes("signal") ? "whatsapp" : (app.includes("email") ? "email" : "message"));

    if (sender && recipient) {
      addInteraction(sender, recipient, interactionType);
    }
    if (senderNum && recipientNum) {
      addInteraction(senderNum, recipientNum, interactionType);
    }
    if (sender && senderNum && sender !== senderNum) {
      addInteraction(sender, senderNum, "contact");
    }
    if (recipient && recipientNum && recipient !== recipientNum) {
      addInteraction(recipient, recipientNum, "contact");
    }
  });

  // 7. Add links from Calls
  (forensicCase.calls || []).forEach(call => {
    const callerNum = call.caller;
    const receiverNum = call.receiver;
    const callerName = call.contactName || call.caller_name || numberToOwner.get(callerNum) || callerNum;
    const receiverName = call.receiver_name || numberToOwner.get(receiverNum) || receiverNum;

    // Direct call between phone endpoints
    if (callerNum && receiverNum) {
      addInteraction(callerNum, receiverNum, "call");
    }

    // High-level call relation between identified suspects
    if (callerName && receiverName && callerName !== receiverName) {
      addInteraction(callerName, receiverName, "call");
    }

    // Link suspect to their caller phone if known
    if (callerNum && callerName && callerNum !== callerName) {
      addInteraction(callerName, callerNum, "contact");
    }

    // Link suspect to their receiver phone if known
    if (receiverNum && receiverName && receiverNum !== receiverName) {
      addInteraction(receiverName, receiverNum, "contact");
    }
  });

  // 8. Fallback connected graph for isolated suspects if links are sparse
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
