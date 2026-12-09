// Cryptographic Validation & Backend-Backed Case Persistence Utilities

// Persist scenarios to the backend Express store
export async function saveCasesToSecureStore(casesObj) {
  try {
    const res = await fetch("/api/cases", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cases: casesObj })
    });
    return res.ok;
  } catch (err) {
    console.error("Failed storing cases on backend:", err);
    return false;
  }
}

// Load scenarios from the backend Express store
export async function loadCasesFromSecureStore() {
  try {
    const res = await fetch("/api/cases");
    if (!res.ok) return null;
    const data = await res.json();
    return data.cases || null;
  } catch (err) {
    console.error("Failed loading cases from backend:", err);
    return null;
  }
}

// Compute cryptographic validation hashes (SHA-256 / SHA-384 / SHA-512) via backend Node crypto
export async function computeHash(text, algo = "SHA-256") {
  try {
    const res = await fetch("/api/crypto/hash", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, algo })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.hash) return data.hash;
    }
  } catch (err) {
    console.error(`Backend hash computation failed for ${algo}:`, err);
  }

  // Fallback to Web Crypto if network fails
  try {
    const enc = new TextEncoder();
    const hashBuffer = await window.crypto.subtle.digest(algo, enc.encode(text));
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return "00000000000000000000000000000000";
  }
}
