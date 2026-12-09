function formatRelationLabel(rawType) {
  if (!rawType) return "Direct Link";
  return String(rawType)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function getLinkMeta(type) {
  const t = (type || "").toLowerCase();
  if (t.includes("contact") || t.includes("identity") || t.includes("owner") || t.includes("number") || t.includes("phone")) {
    return { color: "#06b6d4", name: "Contact / Identity", dash: "4,4" };
  }
  if (t.includes("call") || t.includes("voice")) {
    return { color: "#3b82f6", name: "Voice Call", dash: null };
  }
  if (t.includes("whatsapp")) {
    return { color: "#10b981", name: "WhatsApp Chat", dash: null };
  }
  if (t.includes("signal")) {
    return { color: "#10b981", name: "Signal Chat", dash: null };
  }
  if (t.includes("telegram")) {
    return { color: "#22d3ee", name: "Telegram Chat", dash: null };
  }
  if (t.includes("sms") || t === "message" || t === "chat") {
    return { color: "#34d399", name: "SMS / Chat", dash: null };
  }
  if (t.includes("email") || t.includes("mail")) {
    return { color: "#a855f7", name: "Email", dash: null };
  }
  if (t.includes("data_leak") || t.includes("exfil") || t.includes("file") || t.includes("transfer")) {
    return { color: "#f97316", name: t.includes("leak") ? "Data Leak" : "File Transfer", dash: null };
  }
  if (t.includes("extortion") || t.includes("suspicious") || t.includes("danger") || t.includes("threat") || t.includes("phishing")) {
    return { color: "#ef4444", name: formatRelationLabel(type), dash: null };
  }
  if (t.includes("burner") || t.includes("swap") || t.includes("coordination") || t.includes("git") || t.includes("wholesale")) {
    return { color: "#f59e0b", name: formatRelationLabel(type), dash: null };
  }
  return { color: "#60a5fa", name: formatRelationLabel(type), dash: null };
}
