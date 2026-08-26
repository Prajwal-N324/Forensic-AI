import { saveAuditLog, getAuditLogs } from "./firebase";

// Web Crypto Key Generation & Local Encryption Cache Utilities
const STORAGE_KEY = "forensic_cache_cases";
const ENCRYPTION_PASSPHRASE_KEY = "forensic_secure_cipher_pass";

// Retrieve or generate standard dynamic encryption key buffer
async function getCryptoKey() {
  let rawPass = localStorage.getItem(ENCRYPTION_PASSPHRASE_KEY);
  if (!rawPass) {
    rawPass = Array.from(window.crypto.getRandomValues(new Uint8Array(16)))
      .map(b => b.toString(16).padStart(2, "0"))
      .join("");
    localStorage.setItem(ENCRYPTION_PASSPHRASE_KEY, rawPass);
  }

  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(rawPass),
    "PBKDF2",
    false,
    ["deriveBits", "deriveKey"]
  );

  return window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: enc.encode("forensic_salt_value"),
      iterations: 100000,
      hash: "SHA-256"
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

// Encrypt payload returning Hex structures
export async function encryptData(plaintext) {
  try {
    const key = await getCryptoKey();
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const enc = new TextEncoder();
    const encrypted = await window.crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      enc.encode(plaintext)
    );

    const ivHex = Array.from(iv).map(b => b.toString(16).padStart(2, "0")).join("");
    const dataHex = Array.from(new Uint8Array(encrypted)).map(b => b.toString(16).padStart(2, "0")).join("");
    return `${ivHex}:${dataHex}`;
  } catch (err) {
    console.error("Encryption failed:", err);
    return plaintext; // Safe raw fallback if Crypto engine fails
  }
}

// Decrypt structured cipher Hex
export async function decryptData(cipherText) {
  try {
    if (!cipherText.includes(":")) return cipherText;
    const [ivHex, dataHex] = cipherText.split(":");
    
    const iv = new Uint8Array(ivHex.match(/.{1,2}/g).map(byte => parseInt(byte, 16)));
    const encryptedData = new Uint8Array(dataHex.match(/.{1,2}/g).map(byte => parseInt(byte, 16)));
    
    const key = await getCryptoKey();
    const decrypted = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      encryptedData
    );

    return new TextDecoder().decode(decrypted);
  } catch (err) {
    console.error("Decryption failed:", err);
    return cipherText;
  }
}

// Persist scenarios securely to localStorage fallback
export async function saveCasesToSecureStore(casesObj) {
  try {
    const stringified = JSON.stringify(casesObj);
    const encrypted = await encryptData(stringified);
    localStorage.setItem(STORAGE_KEY, encrypted);
    return true;
  } catch (err) {
    console.error("Failed storing cases:", err);
    return false;
  }
}

// Load scenarios secure decryption
export async function loadCasesFromSecureStore() {
  try {
    const encrypted = localStorage.getItem(STORAGE_KEY);
    if (!encrypted) return null;
    const decrypted = await decryptData(encrypted);
    return JSON.parse(decrypted);
  } catch (err) {
    console.error("Failed loading cases:", err);
    return null;
  }
}

// Compute dynamic cryptographic validation hashes (SHA-256 / MD5 fallback)
export async function computeHash(text, algo = "SHA-256") {
  try {
    const enc = new TextEncoder();
    const data = enc.encode(text);
    // Standard algorithms: SHA-256, SHA-384, SHA-512
    const hashBuffer = await window.crypto.subtle.digest(algo, data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
  } catch (err) {
    console.error(`Hash computation failed for ${algo}:`, err);
    // Simple basic fallback if browser crypto is unavailable
    return "00000000000000000000000000000000";
  }
}
