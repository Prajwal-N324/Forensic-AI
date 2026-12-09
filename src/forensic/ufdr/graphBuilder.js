/**
 * ForensicAI — Communication & Network Graph Builder
 *
 * Dynamically constructs clean, deduplicated graph nodes and weighted interaction links
 * for D3 ForceGraph visualization from extracted calls, messages, and contacts.
 */

const PHONE_REGEX = /^(\+|00)?[0-9\-\s()]{6,20}$/;

function normalizeIdentifier(val) {
  return String(val || "").trim();
}

function normalizePhoneKey(val) {
  const s = normalizeIdentifier(val);
  if (!PHONE_REGEX.test(s)) return "";
  return s.replace(/[\s\-()]/g, "");
}

/**
 * Build graph nodes and links from case data
 * @param {import('./ufdrTypes').ForensicCase} forensicCase
 * @returns {import('./ufdrTypes').CommunicationGraph}
 */
export function buildCommunicationGraph(forensicCase) {
  const nodeMap = new Map();
  const linkMap = new Map();

  const suspects = forensicCase.suspects || [];

  // Bidirectional mapping between canonical entity names and phone numbers/identifiers
  const identifierToOwner = new Map();
  const ownerToPhones = new Map();

  function recordOwnerMapping(ownerName, rawId) {
    const owner = normalizeIdentifier(ownerName);
    const id = normalizeIdentifier(rawId);
    if (!owner || !id || owner === id) return;
    if (["Unknown", "None", "N/A", "Device User"].includes(id)) return;
    if (["Unknown", "None", "N/A", "Device User"].includes(owner)) return;

    identifierToOwner.set(id, owner);
    const phoneKey = normalizePhoneKey(id);
    if (phoneKey) {
      identifierToOwner.set(phoneKey, owner);
    }

    if (PHONE_REGEX.test(id)) {
      if (!ownerToPhones.has(owner)) {
        ownerToPhones.set(owner, new Set());
      }
      ownerToPhones.get(owner).add(id);
    }
  }

  function resolveCanonicalEntity(nameCandidate, identifierCandidate) {
    const cleanName = normalizeIdentifier(nameCandidate);
    const cleanId = normalizeIdentifier(identifierCandidate);

    const validName =
      cleanName && !["Unknown", "None", "N/A"].includes(cleanName) ? cleanName : "";
    const validId =
      cleanId && !["Unknown", "None", "N/A"].includes(cleanId) ? cleanId : "";

    if (validName && !PHONE_REGEX.test(validName)) {
      return validName;
    }
    if (validName && PHONE_REGEX.test(validName)) {
      return (
        identifierToOwner.get(validName) ||
        identifierToOwner.get(normalizePhoneKey(validName)) ||
        validName
      );
    }
    if (validId) {
      return (
        identifierToOwner.get(validId) ||
        identifierToOwner.get(normalizePhoneKey(validId)) ||
        validId
      );
    }
    return "";
  }

  // 1. Map from extracted contacts
  (forensicCase.contacts || []).forEach((c) => {
    const name = normalizeIdentifier(c.name);
    if (!name || PHONE_REGEX.test(name)) return;
    (c.phoneNumbers || []).forEach((p) => recordOwnerMapping(name, p));
    (c.emailAddresses || []).forEach((e) => recordOwnerMapping(name, e));
    (c.accounts || []).forEach((a) => recordOwnerMapping(name, a));
    if (c.phone) recordOwnerMapping(name, c.phone);
  });

  // 2. Map from suspects
  suspects.forEach((s) => {
    const name = normalizeIdentifier(s.name);
    if (!name || PHONE_REGEX.test(name)) return;
    if (s.phone) recordOwnerMapping(name, s.phone);
    if (Array.isArray(s.identifiers)) {
      s.identifiers.forEach((id) => recordOwnerMapping(name, id));
    }
  });

  // 3. Map from flaggedContactsList
  (forensicCase.flaggedContactsList || []).forEach((fc) => {
    if (fc.name && fc.phone && !PHONE_REGEX.test(fc.name)) {
      recordOwnerMapping(fc.name, fc.phone);
    }
  });

  // 4. Initialize primary suspect/entity nodes (skipping raw phone aliases that already resolve to an owner)
  suspects.forEach((s) => {
    const rawName = normalizeIdentifier(s.name);
    if (!rawName) return;
    const canonical = resolveCanonicalEntity(rawName, s.phone);
    if (!canonical) return;

    const isPhone = PHONE_REGEX.test(canonical);
    if (!nodeMap.has(canonical)) {
      const phones = ownerToPhones.get(canonical);
      nodeMap.set(canonical, {
        id: canonical,
        type: isPhone
          ? "contact"
          : s.role?.toLowerCase().includes("flagged") || s.riskLevel === "Suspicious"
            ? "flagged"
            : s.role?.toLowerCase().includes("suspect")
              ? "suspect"
              : "associate",
        count: s.interactionCount || 0,
        role: isPhone ? "Unidentified Contact" : s.role || "Associate",
        alias: s.alias,
        phone: s.phone || (phones ? Array.from(phones)[0] : undefined)
      });
    }
  });

  // Helper to ensure a node exists and increment interaction count
  function ensureNode(entityName) {
    if (!nodeMap.has(entityName)) {
      const isPhone = PHONE_REGEX.test(entityName);
      const phones = ownerToPhones.get(entityName);
      nodeMap.set(entityName, {
        id: entityName,
        type: isPhone ? "contact" : "associate",
        count: 0,
        role: isPhone ? "External Number" : "Associate",
        phone: isPhone ? entityName : phones ? Array.from(phones)[0] : undefined
      });
    }
    return nodeMap.get(entityName);
  }

  // Helper to record an edge/interaction between two canonical entities
  function addInteraction(sourceName, targetName, interactionType = "message", weight = 1) {
    if (!sourceName || !targetName || sourceName === targetName) return;
    if (["Unknown", "None", "N/A"].includes(sourceName) || ["Unknown", "None", "N/A"].includes(targetName)) {
      return;
    }

    const srcNode = ensureNode(sourceName);
    const tgtNode = ensureNode(targetName);
    srcNode.count += weight;
    tgtNode.count += weight;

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
      linkMap.get(linkKey).value += weight;
    }
  }

  // 5. Add links from Messages (using canonical person identities so nodes & edges aren't duplicated)
  (forensicCase.messages || []).forEach((msg) => {
    const sender = resolveCanonicalEntity(msg.sender, msg.sender_number || msg.senderNumber);
    const recipient = resolveCanonicalEntity(msg.recipient, msg.recipient_number || msg.recipientNumber);
    const app = (msg.sourceApp || msg.application || msg.channel || "message").toLowerCase();
    const interactionType = app.includes("whatsapp")
      ? "whatsapp"
      : app.includes("signal")
        ? "signal"
        : app.includes("telegram")
          ? "telegram"
          : app.includes("email")
            ? "email"
            : app.includes("sms")
              ? "sms"
              : "message";

    if (sender && recipient) {
      addInteraction(sender, recipient, interactionType, 1);
    }
  });

  // 6. Add links from Calls
  (forensicCase.calls || []).forEach((call) => {
    const caller = resolveCanonicalEntity(call.contactName || call.caller_name, call.caller);
    const receiver = resolveCanonicalEntity(call.receiver_name, call.receiver);

    if (caller && receiver) {
      addInteraction(caller, receiver, "call", 1);
    }
  });

  const nodes = Array.from(nodeMap.values());
  const links = Array.from(linkMap.values());

  return { nodes, links };
}
