import React, { createContext, useContext, useState, useEffect } from "react";
import { SCENARIOS } from "./ufdr_scenarios";
import { saveCasesToSecureStore, loadCasesFromSecureStore } from "./secure-store";

const CaseContext = createContext();

export function CaseProvider({ children }) {
  const [cases, setCases] = useState(SCENARIOS);
  const [currentCaseId, setCurrentCaseId] = useState("");
  const [brushedRange, setBrushedRange] = useState(null);

  // Load persisted cases from backend server on mounting
  useEffect(() => {
    async function initStore() {
      const stored = await loadCasesFromSecureStore();
      if (stored && Object.keys(stored).length > 0) {
        setCases(stored);
      }
    }
    initStore();
  }, []);

  // Reset brushed range when case changes
  useEffect(() => {
    setBrushedRange(null);
  }, [currentCaseId]);

  const updateCasesList = async (updater) => {
    setCases(prev => {
      const updated = typeof updater === "function" ? updater(prev) : updater;
      saveCasesToSecureStore(updated);
      return updated;
    });
  };

  const activeCase = cases[currentCaseId] || SCENARIOS[currentCaseId] || null;

  return (
    <CaseContext.Provider value={{ cases, setCases: updateCasesList, currentCaseId, setCurrentCaseId, activeCase, brushedRange, setBrushedRange }}>
      {children}
    </CaseContext.Provider>
  );
}

export function useCase() {
  const context = useContext(CaseContext);
  if (!context) {
    throw new Error("useCase must be used within a CaseProvider");
  }
  return context;
}
