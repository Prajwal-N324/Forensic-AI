import { initializeApp } from "firebase/app";
import { getFirestore, collection, addDoc } from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

let app;
let db;
let isFirebaseAvailable = false;

try {
  if (firebaseConfig.apiKey && firebaseConfig.projectId) {
    app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    isFirebaseAvailable = true;
  }
} catch (error) {
  console.error("Failed to initialize Firebase:", error);
}

// Save audit log to the Express backend database (and optionally mirror to Firebase)
export const saveAuditLog = async (logEntry) => {
  try {
    const res = await fetch("/api/audit-logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(logEntry)
    });
    if (res.ok) {
      const data = await res.json();
      if (isFirebaseAvailable && db) {
        addDoc(collection(db, "audit_logs"), {
          ...logEntry,
          timestamp: data.log?.timestamp || new Date().toISOString()
        }).catch(() => {});
      }
      return true;
    }
  } catch (err) {
    console.error("Error writing audit log to backend:", err);
  }
  return false;
};

// Fetch audit logs from the Express backend database
export const getAuditLogs = async () => {
  try {
    const res = await fetch("/api/audit-logs");
    if (res.ok) {
      const data = await res.json();
      return data.logs || [];
    }
  } catch (err) {
    console.error("Error reading audit logs from backend:", err);
  }
  return [];
};

export { app, db, isFirebaseAvailable };
export default db;
