/**
 * ForensicAI — Dynamic Entity & Subject Correlator
 * 
 * Dynamically resolves people, suspects, and entities from extracted
 * contacts, communications, messages, and calls without inventing fake data.
 */

/**
 * Correlate entities from normalized forensic artifacts
 * @param {import('./ufdrTypes').ForensicCase} forensicCase
 * @returns {import('./ufdrTypes').SuspectEntity[]}
 */
export function correlateEntities(forensicCase) {
  const entityMap = new Map();

  // Helper to ensure an entity exists in map
  function getOrCreateEntity(key, defaultName, defaultRole = "Contact") {
    const cleanKey = key.trim();
    if (!cleanKey || cleanKey.toLowerCase() === "unknown" || cleanKey.toLowerCase() === "none" || cleanKey.toLowerCase() === "system") {
      return null;
    }
    if (!entityMap.has(cleanKey)) {
      entityMap.set(cleanKey, {
        id: `entity_${entityMap.size + 1}`,
        name: defaultName || cleanKey,
        alias: cleanKey.toLowerCase().replace(/[^\w]/g, "_").substring(0, 20),
        phone: cleanKey.match(/^(\+|00)?[0-9\-\s]{6,16}$/) ? cleanKey : "N/A",
        role: defaultRole,
        avatar: "👤",
        identifiers: new Set([cleanKey]),
        interactionCount: 0,
        riskLevel: "Low"
      });
    }
    return entityMap.get(cleanKey);
  }

  // Fast lookup from phone numbers to contact names
  const phoneToContactName = new Map();
  (forensicCase.contacts || []).forEach(contact => {
    if (contact.name) {
      (contact.phoneNumbers || []).forEach(p => {
        if (p) phoneToContactName.set(String(p).trim(), contact.name);
      });
      if (contact.phone) phoneToContactName.set(String(contact.phone).trim(), contact.name);
    }
  });

  // 1. Seed with Extracted Contacts
  (forensicCase.contacts || []).forEach(contact => {
    const primaryKey = contact.name || contact.phoneNumbers[0] || contact.emailAddresses[0];
    if (!primaryKey) return;

    const entity = getOrCreateEntity(primaryKey, contact.name, "Extracted Contact");
    if (entity) {
      contact.phoneNumbers.forEach(p => {
        entity.identifiers.add(p);
        if (entity.phone === "N/A") entity.phone = p;
      });
      contact.emailAddresses.forEach(e => entity.identifiers.add(e));
      contact.accounts.forEach(a => entity.identifiers.add(a));
      if (contact.organization) {
        entity.role = `${contact.organization} Contact`;
      }
    }
  });

  // 2. Correlate with Messages (Track volume & identify high-frequency communicators)
  (forensicCase.messages || []).forEach(msg => {
    if (msg.sender && msg.sender !== "Device User" && msg.sender !== "Unknown") {
      const resolvedSender = phoneToContactName.get(msg.sender.trim()) || msg.sender;
      const entity = getOrCreateEntity(resolvedSender, resolvedSender, "Message Sender");
      if (entity) {
        entity.interactionCount++;
        entity.identifiers.add(msg.sender);
        if (msg.sender_number) entity.identifiers.add(msg.sender_number);
        if (msg.deleted) entity.riskLevel = "Suspicious";
      }
    }
    if (msg.recipient && msg.recipient !== "Device User" && msg.recipient !== "Unknown") {
      const resolvedRecipient = phoneToContactName.get(msg.recipient.trim()) || msg.recipient;
      const entity = getOrCreateEntity(resolvedRecipient, resolvedRecipient, "Message Recipient");
      if (entity) {
        entity.interactionCount++;
        entity.identifiers.add(msg.recipient);
        if (msg.recipient_number) entity.identifiers.add(msg.recipient_number);
      }
    }
  });

  // 3. Correlate with Calls
  (forensicCase.calls || []).forEach(call => {
    if (call.caller && call.caller !== "Device User" && call.caller !== "Unknown") {
      const resolvedCaller = call.contactName || call.caller_name || phoneToContactName.get(call.caller.trim()) || call.caller;
      const entity = getOrCreateEntity(resolvedCaller, resolvedCaller, "Caller");
      if (entity) {
        entity.interactionCount++;
        entity.identifiers.add(call.caller);
        if (call.caller.match(/^(\+|00)?[0-9\-\s]{6,16}$/) && entity.phone === "N/A") {
          entity.phone = call.caller;
        }
      }
    }
    if (call.receiver && call.receiver !== "Device User" && call.receiver !== "Unknown") {
      const resolvedReceiver = call.receiver_name || phoneToContactName.get(call.receiver.trim()) || call.receiver;
      const entity = getOrCreateEntity(resolvedReceiver, resolvedReceiver, "Call Receiver");
      if (entity) {
        entity.interactionCount++;
        entity.identifiers.add(call.receiver);
      }
    }
  });

  // 4. Transform to sorted list of subjects/entities
  const entities = Array.from(entityMap.values()).map(e => ({
    ...e,
    identifiers: Array.from(e.identifiers)
  }));

  // Sort by interaction count descending (most active communicators first)
  entities.sort((a, b) => b.interactionCount - a.interactionCount);

  // Assign roles dynamically based on frequency and risk
  entities.forEach((entity, index) => {
    if (index === 0 && entity.interactionCount > 3) {
      entity.role = "Primary Communicator";
      entity.avatar = "🎯";
    } else if (entity.interactionCount > 5) {
      entity.role = "Frequent Associate";
      entity.avatar = "👤";
    } else if (entity.riskLevel === "Suspicious") {
      entity.role = "Flagged Subject (Deleted Comms)";
      entity.avatar = "⚠️";
    }
  });

  // If no external entities found, add device owner placeholder
  if (entities.length === 0) {
    entities.push({
      id: "entity_device_owner",
      name: forensicCase.device?.model ? `Device User (${forensicCase.device.model})` : "Device Target",
      alias: "target_device",
      phone: forensicCase.device?.phoneNumber || "N/A",
      role: "Extracted Device Subject",
      avatar: "📱",
      identifiers: [forensicCase.device?.imei || "Target Device"],
      interactionCount: 0,
      riskLevel: "Low"
    });
  }

  return entities;
}
