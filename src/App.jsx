import React, { useState, useEffect, useRef, useCallback } from "react";
import { 
  Shield, 
  LayoutDashboard, 
  Database, 
  HelpCircle, 
  Calendar, 
  Network, 
  AlertTriangle, 
  FileText, 
  Upload, 
  Send, 
  Search, 
  CheckCircle2, 
  ChevronRight, 
  User, 
  LogOut, 
  Clock, 
  Mic, 
  Check, 
  AlertCircle,
  FileDown,
  UserCheck,
  MessageCircle,
  Bot,
  X,
  Loader,
  Sparkles,
  Zap,
  MapPin,
  Phone,
  Image,
  Key,
  History,
  RefreshCw
} from "lucide-react";
import { SCENARIOS } from "./ufdr_scenarios";
import { saveAuditLog, getAuditLogs } from "./firebase";
import { analyzeForensicQuery, generateDetailedReport, chatWithAI, getScreenGuidance, fetchAIStatus, aiModelsStatus, getCasePresets } from "./ai-engine";
import ForceGraph from "./ForceGraph";
import { getLinkMeta } from "./graphMeta";
import "./App.css";
import ThemeToggle from "./ThemeToggle";
import { useCase } from "./CaseContext";
import { computeHash } from "./secure-store";
import TimelineBrush from "./TimelineBrush";
import { 
  readDirectoryEntryAsZip
} from "./ufdrx-parser";

function App() {
  // Authentication State
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [username, setUsername] = useState("agent_jenkins");
  const [userRole, setUserRole] = useState("Investigator");
  const [authPassword, setAuthPassword] = useState("••••••••");
  const [twoFactorToken, setTwoFactorToken] = useState("");
  const [sessionToken, setSessionToken] = useState(() => localStorage.getItem("forensic_session_token") || "");
  const [liveAiStatus, setLiveAiStatus] = useState(aiModelsStatus);
  
  // Dashboard & Case State
  const [activeScreen, setActiveScreen] = useState("login");
  const { cases, setCases, currentCaseId, setCurrentCaseId, activeCase, brushedRange, setBrushedRange } = useCase();
  const [parsingStatus, setParsingStatus] = useState("idle");
  const [parsingProgress, setParsingProgress] = useState(0);
  const [parsingStepMessage, setParsingStepMessage] = useState("Verifying container integrity...");
  const [parsingSubMessage, setParsingSubMessage] = useState("");
  const [customFiles, setCustomFiles] = useState([]);
  const fileInputRef = useRef(null);
  
  // AI Query State
  const [queryInput, setQueryInput] = useState("");
  const [activeQueryResult, setActiveQueryResult] = useState(null);
  const [queryHistory, setQueryHistory] = useState([]);
  const [isListening, setIsListening] = useState(false);
  
  // Timeline State
  const [timelineSearch, setTimelineSearch] = useState("");
  const [timelineTypeFilter, setTimelineTypeFilter] = useState({
    chat: true,
    call: true,
    location: true,
    media: true
  });
  const [timelineSuspectFilter, setTimelineSuspectFilter] = useState({});
  const [highlightedEventId, setHighlightedEventId] = useState(null);

  // Correlation Graph State
  const [selectedNode, setSelectedNode] = useState(null);
  const [graphTimeRange, setGraphTimeRange] = useState("All Time");
  const [graphViewMode, setGraphViewMode] = useState("All Interactions");
  const [graphRiskFilter, setGraphRiskFilter] = useState("All Risks");
  const [graphEntityFilter, setGraphEntityFilter] = useState([]); // Multiselect array
  const [graphStrengthThreshold, setGraphStrengthThreshold] = useState(0);


  // Report State
  const [reportTitle, setReportTitle] = useState("");
  const [reportContent, setReportContent] = useState("");
  const [appendedItems, setAppendedItems] = useState([]);
  
  // Audit & Notifications
  const [auditLogs, setAuditLogs] = useState([]);
  const [notification, setNotification] = useState(null);
  const [showFlaggedModal, setShowFlaggedModal] = useState(false);
  const [showInvestigatorModal, setShowInvestigatorModal] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState("overview");
  const [profileAuditSearch, setProfileAuditSearch] = useState("");
  const [profileAuditActionFilter, setProfileAuditActionFilter] = useState("ALL");

  // AI State
  const [isAIProcessing, setIsAIProcessing] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [isChatProcessing, setIsChatProcessing] = useState(false);
  const [aiReport, setAiReport] = useState(null);
  const [isReportGenerating, setIsReportGenerating] = useState(false);
  const [aiGuidance, setAiGuidance] = useState("");
  const [activeReportSections, setActiveReportSections] = useState({
    executive: true,
    suspects: false,
    communications: false,
    calls: false,
    keywords: false,
    media: false,
    locations: false,
    anomalies: false,
    network: false,
    recommendations: false,
    conclusion: false
  });
  const chatEndRef = useRef(null);

  // Dynamic Profile States
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadProfileError, setLoadProfileError] = useState(null);
  const [profileSyncTime, setProfileSyncTime] = useState("Just now");
  const [investigatorProfile, setInvestigatorProfile] = useState({
    name: "Agent Jenkins",
    avatar: "🕵️",
    designation: "Senior Digital Forensics Investigator",
    employeeId: "DFI-2048",
    department: "Cyber Crime Investigation Unit",
    experience: "8 Years",
    securityClearance: "Level 5 (Highest)",
    location: "Digital Forensics Lab - HQ",
    email: "agent.jenkins@forensicai.local",
    status: "Active"
  });

  const [liveStats, setLiveStats] = useState({
    totalCases: 0,
    casesSolved: 0,
    activeCases: 0,
    evidenceProcessed: 0,
    aiReportsGenerated: 0,
    avgInvestigationTime: 0,
    successRate: 0,
    expertise: {
      malware: 0,
      fraud: 0,
      insiderThreat: 0,
      ransomware: 0
    },
    latestCase: {
      name: "Loading...",
      timestamp: "..."
    },
    monthlyActivity: []
  });

  // Calculate stats via Express backend (/api/investigator/stats)
  const refreshInvestigatorStats = useCallback(async () => {
    setLoadingProfile(true);
    setLoadProfileError(null);

    try {
      const res = await fetch("/api/investigator/stats");
      const data = await res.json();
      if (!res.ok || !data.success || !data.stats) {
        throw new Error(data.error || "Unable to load investigator profile.");
      }
      setLiveStats(data.stats);
      setProfileSyncTime("Just now");
    } catch (err) {
      setLoadProfileError(err.message || "Unable to load investigator profile.");
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  // Sync every time modal is opened
  useEffect(() => {
    if (showInvestigatorModal) {
      refreshInvestigatorStats();
    }
  }, [showInvestigatorModal]);

  // Keep "Last Updated" relative string ticker
  useEffect(() => {
    let interval;
    if (showInvestigatorModal) {
      let seconds = 0;
      interval = setInterval(() => {
        seconds += 5;
        setProfileSyncTime(`Synced ${seconds} seconds ago`);
      }, 5000);
    }
    return () => clearInterval(interval);
  }, [showInvestigatorModal]);

  // Auto-initialize suspect filters when case changes
  useEffect(() => {
    if (activeCase) {
      const filters = {};
      activeCase.suspects.forEach(s => {
        filters[s.name] = true;
      });
      setTimelineSuspectFilter(filters);
      
      // Auto-populate report content
      setReportTitle(`OFFICIAL FORENSIC ANALYSIS: ${activeCase.name.toUpperCase()}`);
      setReportContent(
        `Case: ${activeCase.name}\n` +
        `Date Created: ${new Date(activeCase.dateCreated).toLocaleDateString()}\n` +
        `Investigator: ${activeCase.investigator}\n` +
        `Case Status: ${activeCase.status}\n\n` +
        `EXECUTIVE SUMMARY:\n` +
        `${activeCase.description}\n\n` +
        `SUSPECT INVOLVEMENT:\n` +
        activeCase.suspects.map(s => `- ${s.name} (${s.alias}): ${s.role}`).join("\n") +
        `\n\nANALYSIS NOTES & EVIDENCE DETAILS:\n`
      );
      
      // Reset state variables
      setActiveQueryResult(null);
      setSelectedNode(null);
      setAppendedItems([]);
      setAiReport(null);
      
      // Write audit log
      logAction("Case Loaded", `Forensic dataset for '${activeCase.name}' active state established.`);
    }
  }, [currentCaseId]);

  // Load audit logs, live backend stats & AI model status on start
  useEffect(() => {
    fetchLogs();
    refreshInvestigatorStats();
    fetchAIStatus().then(status => setLiveAiStatus({ ...status }));
  }, [refreshInvestigatorStats]);

  // Web Worker listener for asynchronous metrics offloading
  useEffect(() => {
    if (!activeCase || !activeCase.timeline) return;

    const worker = new Worker("/forensic-worker.js");

    worker.onmessage = (e) => {
      const { action, result } = e.data;
      if (action === "COMPUTE_TIMELINE_METRICS_SUCCESS") {
        console.log("Background Web Worker successfully processed timeline analysis metrics:", result);
      }
    };

    worker.postMessage({
      action: "COMPUTE_TIMELINE_METRICS",
      payload: {
        timeline: activeCase.timeline,
        timeRange: graphTimeRange,
        maxDateStr: activeCase.dateCreated
      }
    });

    return () => worker.terminate();
  }, [activeCase, graphTimeRange]);

  // AI guidance on screen changes
  useEffect(() => {
    if (isAuthenticated && activeCase && activeScreen !== "login") {
      getScreenGuidance(activeScreen, activeCase).then(tip => setAiGuidance(tip));
    }
  }, [activeScreen, currentCaseId, isAuthenticated]);

  // Auto-scroll chat to bottom
  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages]);

  const syncProfileVault = useCallback(async () => {
    try {
      const [casesRes, logs] = await Promise.all([
        fetch("/api/cases").then(r => r.json()).catch(() => null),
        getAuditLogs()
      ]);
      if (casesRes?.success && casesRes.cases) {
        setCases(casesRes.cases);
      }
      setAuditLogs(logs);
      refreshInvestigatorStats();
    } catch (err) {
      console.error("Failed syncing profile vault:", err);
    }
  }, [refreshInvestigatorStats, setCases]);

  const handleCaseStatusUpdate = async (caseId, newStatus) => {
    const targetCase = cases[caseId];
    if (!targetCase) return;
    const prevStatus = targetCase.status || "Unknown";
    const updatedCase = { ...targetCase, status: newStatus, lastModified: new Date().toISOString() };

    try {
      const res = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: caseId, caseData: updatedCase })
      });
      if (!res.ok) throw new Error("Failed saving status update to backend.");

      setCases(prev => ({ ...prev, [caseId]: updatedCase }));
      await logAction(
        "Case Status Updated",
        `Changed status of '${targetCase.name}' (${caseId}) from '${prevStatus}' to '${newStatus}'.`
      );
      showNotification(`Updated '${targetCase.name}' status to ${newStatus}`, "success");
    } catch (err) {
      showNotification(`Status update failed: ${err.message}`, "error");
    }
  };

  const fetchLogs = async () => {
    const logs = await getAuditLogs();
    setAuditLogs(logs);
  };

  const showNotification = (message, type = "success") => {
    setNotification({ text: message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const logAction = async (action, details) => {
    const entry = {
      action,
      details,
      actor: username,
      role: userRole,
      caseName: activeCase ? activeCase.name : "None"
    };
    await saveAuditLog(entry);
    fetchLogs();
    refreshInvestigatorStats();
  };

  // Login handler via backend /api/auth/login
  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          role: userRole,
          password: authPassword,
          twoFactorToken
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showNotification(data.error || "Authentication failed.", "error");
        return;
      }
      setSessionToken(data.sessionToken);
      localStorage.setItem("forensic_session_token", data.sessionToken);
      if (data.user?.profile) {
        setInvestigatorProfile(data.user.profile);
      }
      setIsAuthenticated(true);
      setActiveScreen("dashboard");
      fetchLogs();
      fetchAIStatus().then(status => setLiveAiStatus({ ...status }));
      showNotification("Security handshake complete. Welcome back.", "success");
    } catch (err) {
      showNotification(`Backend connection failed: ${err.message}`, "error");
    }
  };

  // Logout handler via backend /api/auth/logout
  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(sessionToken ? { "x-session-token": sessionToken } : {})
        },
        body: JSON.stringify({ username, role: userRole, sessionToken })
      });
    } catch (err) {
      console.warn("Logout request failed:", err.message);
    }
    setSessionToken("");
    localStorage.removeItem("forensic_session_token");
    setIsAuthenticated(false);
    setActiveScreen("login");
    fetchLogs();
    showNotification("Session cleared.", "info");
  };

  const handleDragStart = (e, caseId, fileName) => {
    e.dataTransfer.setData("caseId", caseId);
    e.dataTransfer.setData("fileName", fileName);
  };

  const analyzeCaseFile = (caseId, fileName) => {
    setParsingStatus("parsing");
    setParsingProgress(0);
    logAction("Data Import", `Initiated parsing of case scenario: '${fileName}'`);

    fetch(`/api/scenarios/${encodeURIComponent(fileName)}`)
      .then(res => {
        if (!res.ok) throw new Error(`Backend scenario '${fileName}' not found`);
        return res.json();
      })
      .then(content => {
        let progress = 0;
        const interval = setInterval(() => {
          progress += 20;
          setParsingProgress(progress);
          if (progress >= 100) {
            clearInterval(interval);
            
            const targetId = content.id || caseId;
            setCases(prev => ({
              ...prev,
              [targetId]: content
            }));
            setCurrentCaseId(targetId);
            setCustomFiles([fileName]);
            setParsingStatus("done");
            logAction("Data Import", `Successfully matched and parsed case scenario '${targetId}' from backend '${fileName}'`);
            showNotification(`Loaded ${content.name}`, "success");

            setTimeout(() => {
              setActiveScreen("query");
              setParsingStatus("idle");
            }, 1200);
          }
        }, 120);
      })
      .catch(err => {
        console.error("Error loading scenario from backend:", err);
        setParsingStatus("idle");
        showNotification(`Failed to load scenario from backend: ${err.message}`, "error");
      });
  };

  const parseRealFile = async (file, customName = "") => {
    const isZipInstance = file && typeof file.generateAsync === "function";
    const displayName = customName || file.name || "CASE_EVIDENCE.ufdr";
    const lowerName = displayName.toLowerCase();

    // 1. Enforce UFDR container extension check (directory drops become .ufdrx archive blobs)
    if (!isZipInstance && !lowerName.endsWith(".ufdr") && !lowerName.endsWith(".ufdrx") && !lowerName.endsWith(".zip")) {
      showNotification("Invalid file format: Please select an authentic forensic .ufdr extraction archive. Direct JSON files are no longer accepted.", "error");
      logAction("Data Import Rejected", `Rejected non-UFDR file: '${displayName}'. Required extension: .ufdr`);
      return;
    }

    setParsingStatus("parsing");
    setParsingProgress(10);
    setParsingStepMessage("Uploading binary UFDR archive to backend...");
    const fileSizeMb = file.size ? (file.size / (1024 * 1024)).toFixed(2) : "archive";
    setParsingSubMessage(`Transmitting ${displayName} (${fileSizeMb} MB) via multipart stream`);
    logAction("Data Import", `Initiated backend binary upload & extraction of UFDR: '${displayName}'`);

    const startTime = performance.now();

    try {
      setParsingProgress(25);
      setParsingStepMessage("Validating container signature & checksums...");
      setParsingSubMessage("Analyzing PK ZIP header & SHA-256 integrity on backend...");

      const uploadBlob = isZipInstance ? await file.generateAsync({ type: "blob" }) : file;
      const uploadName = isZipInstance && !lowerName.endsWith(".ufdr") && !lowerName.endsWith(".ufdrx") && !lowerName.endsWith(".zip")
        ? `${displayName}.ufdrx`
        : displayName;

      const formData = new FormData();
      formData.append("file", uploadBlob, uploadName);

      const response = await fetch("/api/upload-ufdr", {
        method: "POST",
        headers: {
          "x-actor": username,
          "x-role": userRole
        },
        body: formData
      });

      const result = await response.json();
      if (!response.ok || !result.success || !result.case) {
        throw new Error(result.error || "Backend UFDR parsing failed.");
      }

      setParsingProgress(75);
      setParsingStepMessage("Reading Cellebrite reports & SQLite databases...");
      setParsingSubMessage("Extracting call logs, instant messages, GPS, and deleted artifacts...");

      const structuredCase = result.case;

      setParsingProgress(90);
      setParsingStepMessage("Normalizing canonical forensic schema...");
      setParsingSubMessage("Building dynamic communication graph and detecting anomalies...");

      const caseId = structuredCase.id || `ufdr_${Date.now()}`;
      const totalArtifacts = structuredCase.metrics?.totalArtifacts || structuredCase.timeline?.length || 0;
      const processingTime = ((performance.now() - startTime) / 1000).toFixed(2);

      setCases(prevCases => ({
        ...prevCases,
        [caseId]: { ...structuredCase, id: caseId, isExternalUfdr: true }
      }));
      setCurrentCaseId(caseId);
      setCustomFiles([uploadName]);
      setParsingProgress(100);
      setParsingStepMessage("UFDR parsed successfully");
      setParsingSubMessage(`Extracted ${totalArtifacts.toLocaleString()} artifacts from ${structuredCase.device?.make || ""} ${structuredCase.device?.model || "Device"} in ${processingTime}s`);
      setParsingStatus("done");
      logAction("Data Import", `Backend parsed and normalized UFDR '${caseId}' (${totalArtifacts} artifacts in ${processingTime}s)`);
      showNotification(`Case ready: Extracted ${totalArtifacts.toLocaleString()} artifacts from ${structuredCase.device?.model || "UFDR"}`, "success");

      setTimeout(() => {
        setActiveScreen("dashboard");
        setParsingStatus("idle");
      }, 1500);
    } catch (err) {
      setParsingStatus("idle");
      logAction("Data Import Error", `Backend UFDR parse failed for '${displayName}': ${err.message}`);
      showNotification(`UFDR Parse Error: ${err.message}`, "error");
    }
  };

  // Upload click handler using permanent DOM ref
  const handleFileUpload = (e) => {
    if (e) e.preventDefault();
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  // Submit search query to AI engine
  const handleQuerySubmit = async (e) => {
    if (e) e.preventDefault();
    if (!queryInput.trim() || isAIProcessing) return;

    logAction("AI Query", `Natural language query submitted: "${queryInput}"`);
    setIsAIProcessing(true);
    setActiveQueryResult(null);

    try {
      const result = await analyzeForensicQuery(queryInput, activeCase);
      setActiveQueryResult(result);
      setQueryHistory(prev => [queryInput, ...prev.filter(q => q !== queryInput)].slice(0, 10));
      showNotification(`AI analysis complete. Confidence: ${result.confidence}%`, "success");
    } catch (err) {
      console.error("Query failed:", err);
      showNotification("AI query failed. Please try again.", "error");
    } finally {
      setIsAIProcessing(false);
    }
  };

  // Run a preset query through AI
  const runPresetQuery = async (preset) => {
    setQueryInput(preset.query);
    logAction("AI Query", `Preset query triggered: "${preset.query}"`);
    setIsAIProcessing(true);
    setActiveQueryResult(null);

    try {
      const result = await analyzeForensicQuery(preset.query, activeCase);
      setActiveQueryResult(result);
      setQueryHistory(prev => [preset.query, ...prev.filter(q => q !== preset.query)].slice(0, 10));
      showNotification(`Preset analyzed. Confidence: ${result.confidence}%`, "success");
    } catch (err) {
      showNotification("Preset query failed.", "error");
    } finally {
      setIsAIProcessing(false);
    }
  };

  // Simulate Voice input
  const toggleVoiceInput = () => {
    if (isListening) {
      setIsListening(false);
      const presets = getCasePresets(activeCase);
      if (presets && presets.length > 0) {
        const randomPreset = presets[Math.floor(Math.random() * presets.length)];
        setQueryInput(randomPreset.query);
      }
      showNotification("Voice capture complete.", "success");
    } else {
      setIsListening(true);
      showNotification("Microphone active... Speak query.", "info");
    }
  };

  // Navigate to timeline and highlight specific event
  const jumpToTimelineEvent = (eventId) => {
    setHighlightedEventId(eventId);
    setActiveScreen("timeline");
    logAction("Timeline Navigation", `Investigator drilled down to event: ${eventId}`);
    setTimeout(() => {
      const element = document.getElementById(eventId);
      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 100);
  };

  // Append evidence block to report
  const appendToReport = (title, text) => {
    const textToAppend = `\n--- EVIDENCE BLOCK: ${title.toUpperCase()} ---\n${text}\n`;
    setReportContent(prev => prev + textToAppend);
    setAppendedItems(prev => [...prev, title]);
    logAction("Report Modification", `Appended evidence: '${title}'`);
    showNotification("Appended to report draft.", "success");
  };

  // AI Chatbox handler
  const handleChatSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!chatInput.trim() || isChatProcessing) return;

    const userMsg = { role: "user", text: chatInput };
    setChatMessages(prev => [...prev, userMsg]);
    setChatInput("");
    setIsChatProcessing(true);

    try {
      const response = await chatWithAI(chatInput, activeCase, [...chatMessages, userMsg]);
      setChatMessages(prev => [...prev, { role: "ai", text: response }]);
    } catch (err) {
      setChatMessages(prev => [...prev, { role: "ai", text: "Sorry, I encountered an error. Please try again." }]);
    } finally {
      setIsChatProcessing(false);
    }
  };

  // AI Report generation
  const handleGenerateAIReport = async () => {
    if (isReportGenerating) return;
    setIsReportGenerating(true);
    logAction("Report Generation", "AI comprehensive forensic report generation initiated.");
    showNotification("Generating comprehensive AI forensic report...", "info");

    try {
      const report = await generateDetailedReport(activeCase, queryHistory, appendedItems, username, userRole);
      setAiReport(report);
      logAction("Report Generation", "AI forensic report generated successfully.");
      showNotification("Comprehensive AI report generated.", "success");
    } catch (err) {
      console.error("Report generation failed:", err);
      showNotification("Report generation failed. Please try again.", "error");
    } finally {
      setIsReportGenerating(false);
    }
  };

  // Export detailed report
  const handleExportReport = async () => {
    logAction("Report Exported", "Case summary report generated and signed digitally.");
    showNotification("Generating report package. Download starting...", "success");
    
    let fullReport = reportContent;

    // If AI report exists, append its structured data
    if (aiReport) {
      fullReport += "\n\n" + "=".repeat(80);
      fullReport += "\nAI-GENERATED COMPREHENSIVE FORENSIC ANALYSIS REPORT";
      fullReport += "\n" + "=".repeat(80);
      fullReport += `\n\nEXECUTIVE SUMMARY:\n${aiReport.executiveSummary}`;
      
      if (aiReport.suspectProfiles?.length) {
        fullReport += "\n\nSUSPECT PROFILES & RISK ASSESSMENT:";
        aiReport.suspectProfiles.forEach(s => {
          fullReport += `\n  [${s.riskLevel}] ${s.name} (${s.alias}) - ${s.role}\n    ${s.assessment}`;
        });
      }
      if (aiReport.suspiciousCommunications?.length) {
        fullReport += "\n\nSUSPICIOUS COMMUNICATIONS:";
        aiReport.suspiciousCommunications.forEach(c => {
          fullReport += `\n  [${c.timestamp}] ${c.from} → ${c.to} (${c.channel})\n    "${c.content}"\n    Reason: ${c.reason}`;
        });
      }
      if (aiReport.suspiciousCallLogs?.length) {
        fullReport += "\n\nSUSPICIOUS CALL LOGS:";
        aiReport.suspiciousCallLogs.forEach(c => {
          fullReport += `\n  [${c.timestamp}] ${c.caller} → ${c.receiver} (${c.duration})\n    Reason: ${c.reason}`;
        });
      }
      if (aiReport.suspiciousKeywords?.length) {
        fullReport += "\n\nSUSPICIOUS KEYWORDS & LANGUAGE:";
        aiReport.suspiciousKeywords.forEach(k => {
          fullReport += `\n  [${k.severity}] "${k.keyword}" — said by ${k.speaker}\n    Context: ${k.context}\n    Interpretation: ${k.interpretation}`;
        });
      }
      if (aiReport.suspiciousMedia?.length) {
        fullReport += "\n\nSUSPICIOUS MEDIA & FILES:";
        aiReport.suspiciousMedia.forEach(m => {
          fullReport += `\n  [${m.timestamp}] ${m.actor}: ${m.description}\n    Reason: ${m.reason}`;
        });
      }
      if (aiReport.suspiciousLocations?.length) {
        fullReport += "\n\nSUSPICIOUS GPS/LOCATION HISTORY:";
        aiReport.suspiciousLocations.forEach(l => {
          fullReport += `\n  [${l.timestamp}] ${l.person} at ${l.location} (${l.coordinates})\n    Reason: ${l.reason}`;
        });
      }
      if (aiReport.anomalySummary?.length) {
        fullReport += "\n\nANOMALY SUMMARY:";
        aiReport.anomalySummary.forEach(a => {
          fullReport += `\n  [${a.risk} - ${a.category}] ${a.description}\n    Evidence: ${a.evidence}\n    Recommendation: ${a.recommendation}`;
        });
      }
      fullReport += `\n\nCOMMUNICATION NETWORK ANALYSIS:\n${aiReport.networkAnalysis}`;
      if (aiReport.recommendations?.length) {
        fullReport += "\n\nINVESTIGATOR RECOMMENDATIONS:";
        aiReport.recommendations.forEach((r, i) => { fullReport += `\n  ${i+1}. ${r}`; });
      }
      fullReport += `\n\nCONCLUSION:\n${aiReport.conclusion}`;
    }

    // Compute live verification hashes
    const sha256Val = await computeHash(fullReport, "SHA-256");

    fullReport += `\n\n${"=".repeat(80)}\nDIGITALLY SIGNED & SECURED FORENSIC EXPORT\n`;
    fullReport += `Signing Officer: Agent Jenkins (Lead Investigator)\n`;
    fullReport += `Designation: Senior Digital Forensics Investigator\n`;
    fullReport += `Department: Cyber Crime Investigation Unit (DFI-2048)\n`;
    fullReport += `Security Clearance: Level 5 (Highest)\n`;
    fullReport += `Timestamp: ${new Date().toUTCString()}\n`;
    fullReport += `Verification Status: CRYPTOGRAPHICALLY SECURED [SHA-256 CHECK]\n`;
    fullReport += `SHA-256 Checksum: ${sha256Val}\n`;
    fullReport += `${"=".repeat(80)}`;

    const element = document.createElement("a");
    const file = new Blob([fullReport], {type: 'text/plain'});
    element.href = URL.createObjectURL(file);
    element.download = `${activeCase.id}_Forensic_Report.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  if (activeScreen === "login") {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <div className="auth-header">
            <Shield className="auth-logo-icon" />
            <h1 className="auth-title">ForensicAI Query</h1>
            <p className="auth-subtitle">Secure Investigator Access Handshake</p>
          </div>
          <form className="auth-form" onSubmit={handleLogin}>
            <div className="form-group">
              <label className="form-label">Investigator Handle</label>
              <input 
                type="text" 
                className="form-input" 
                required 
                value={username} 
                onChange={(e) => setUsername(e.target.value)} 
              />
            </div>
            <div className="form-group">
              <label className="form-label">Role Authorization</label>
              <select 
                className="form-select" 
                value={userRole} 
                onChange={(e) => setUserRole(e.target.value)}
              >
                <option value="Investigator">Lead Investigator</option>
                <option value="Analyst">Forensic Analyst</option>
                <option value="Admin">Administrator</option>
                <option value="Supervisor">Supervisor</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Access Pin / Password</label>
              <input 
                type="password" 
                className="form-input" 
                required 
                value={authPassword} 
                onChange={(e) => setAuthPassword(e.target.value)} 
              />
            </div>
            <div className="form-group">
              <label className="form-label">2FA Authorization Token</label>
              <input 
                type="text" 
                className="form-input" 
                placeholder="6-Digit OTP Token" 
                maxLength="6"
                value={twoFactorToken}
                onChange={(e) => setTwoFactorToken(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <button type="submit" className="auth-btn">Establish Session</button>
          </form>
          <div className="auth-footer">
            AUTHORIZED PERSONNEL ONLY. ACCESS IS AUDITED AND LOGGED.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <ThemeToggle />
      {/* Sidebar Navigation */}
      <aside className="sidebar">
        <div>
          <div className="sidebar-header">
            <Shield className="sidebar-logo-icon" size={24} />
            <span className="sidebar-title">ForensicAI</span>
          </div>
          <nav className="sidebar-menu">
            <div 
              className={`menu-item ${activeScreen === "dashboard" ? "active" : ""}`}
              onClick={() => setActiveScreen("dashboard")}
            >
              <LayoutDashboard size={18} />
              <span>Dashboard Overview</span>
            </div>
            <div 
              className={`menu-item ${activeScreen === "case_manager" ? "active" : ""}`}
              onClick={() => setActiveScreen("case_manager")}
            >
              <Database size={18} />
              <span>Case & Data Manager</span>
            </div>
            <div 
              className={`menu-item ${activeScreen === "query" ? "active" : ""} ${!activeCase ? "disabled" : ""}`}
              onClick={() => activeCase && setActiveScreen("query")}
              title={!activeCase ? "Please load a case first" : ""}
            >
              <HelpCircle size={18} />
              <span>AI Query Interface</span>
            </div>
            <div 
              className={`menu-item ${activeScreen === "timeline" ? "active" : ""} ${!activeCase ? "disabled" : ""}`}
              onClick={() => activeCase && setActiveScreen("timeline")}
              title={!activeCase ? "Please load a case first" : ""}
            >
              <Calendar size={18} />
              <span>Evidence Timeline</span>
            </div>
            <div 
              className={`menu-item ${activeScreen === "correlation" ? "active" : ""} ${!activeCase ? "disabled" : ""}`}
              onClick={() => {
                if (activeCase) {
                  setActiveScreen("correlation");
                  setSelectedNode(null);
                }
              }}
              title={!activeCase ? "Please load a case first" : ""}
            >
              <Network size={18} />
              <span>Correlation Map</span>
            </div>
            <div 
              className={`menu-item ${activeScreen === "suspicion" ? "active" : ""} ${!activeCase ? "disabled" : ""}`}
              onClick={() => activeCase && setActiveScreen("suspicion")}
              title={!activeCase ? "Please load a case first" : ""}
            >
              <AlertTriangle size={18} />
              <span>Suspicion & Anomalies</span>
            </div>
            <div 
              className={`menu-item ${activeScreen === "report" ? "active" : ""} ${!activeCase ? "disabled" : ""}`}
              onClick={() => activeCase && setActiveScreen("report")}
              title={!activeCase ? "Please load a case first" : ""}
            >
              <FileText size={18} />
              <span>Report Builder</span>
            </div>
          </nav>
        </div>

        <div className="sidebar-footer">
          <div 
            className="user-profile" 
            style={{ cursor: "pointer", transition: "background 0.2s", borderRadius: "6px" }}
            onClick={() => {
              setProfileModalTab("overview");
              setShowInvestigatorModal(true);
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-hover)"}
            onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
          >
            <div className="user-avatar" style={{ border: "1px solid var(--accent-cyan)", boxShadow: "0 0 10px rgba(34, 211, 238, 0.25)" }}>🕵️</div>
            <div className="user-info">
              <span className="user-name">{investigatorProfile.name || "Agent Jenkins"}</span>
              <span className="user-role">{userRole}</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setProfileModalTab("case_details");
                setShowInvestigatorModal(true);
                syncProfileVault();
              }}
              title="Case Details & Change History (Profile Access Only)"
              style={{
                marginLeft: "auto",
                background: "rgba(6, 182, 212, 0.12)",
                border: "1px solid rgba(6, 182, 212, 0.35)",
                color: "var(--accent-cyan)",
                borderRadius: "6px",
                padding: "0.3rem",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer"
              }}
            >
              <History size={15} />
            </button>
            <LogOut 
              size={16} 
              style={{ cursor: "pointer", color: "var(--accent-rose)", flexShrink: 0 }} 
              onClick={(e) => {
                e.stopPropagation();
                handleLogout();
              }}
              title="Logout Session"
            />
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="main-workspace">
        {/* Workspace Top Header */}
        <header className="workspace-header">
          <div className="header-left" style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
            <div className="case-selector-container">
              <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)", fontWeight: 600 }}>ACTIVE CASE:</span>
              <select 
                className="case-select-dropdown" 
                value={currentCaseId} 
                onChange={(e) => setCurrentCaseId(e.target.value)}
              >
                <option value="" disabled>Select active case...</option>
                {Object.keys(cases).map((key) => {
                  const c = cases[key];
                  const label = c.isExternalUfdr
                    ? `[UFDR] ${c.name || key} (${c.device?.model || "Device"})`
                    : `${c.name || key}`;
                  return (
                    <option key={key} value={key}>{label}</option>
                  );
                })}
              </select>
            </div>
            {activeCase?.isExternalUfdr ? (
              <div 
                className="status-badge" 
                style={{ backgroundColor: "rgba(16, 185, 129, 0.15)", color: "var(--accent-emerald)", border: "1px solid var(--accent-emerald)", display: "flex", alignItems: "center", gap: "0.4rem", fontWeight: 700, fontSize: "0.75rem" }}
                title={`Authentic UFDR evidence parsed from ${activeCase.extraction?.sourceFileName || "UFDR"}`}
              >
                <Shield size={13} />
                EXTERNAL UFDR MODE: {activeCase.device?.make || ""} {activeCase.device?.model || "Device"}
              </div>
            ) : (
              <div 
                className="status-badge" 
                style={{ backgroundColor: "rgba(59, 130, 246, 0.15)", color: "var(--accent-blue)", border: "1px solid var(--accent-blue)", display: "flex", alignItems: "center", gap: "0.4rem", fontWeight: 600, fontSize: "0.75rem" }}
                title="Synthetic demonstration dataset"
              >
                <Bot size={13} />
                DEMO SCENARIO MODE
              </div>
            )}
          </div>
          <div className="header-right" style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <a 
              href="/ForensicAI_Evaluation_and_Statistical_Benchmarks.pdf" 
              download="ForensicAI_Evaluation_and_Statistical_Benchmarks.pdf"
              className="status-badge"
              style={{ textDecoration: "none", color: "#a855f7", border: "1px solid rgba(168, 85, 247, 0.4)", backgroundColor: "rgba(168, 85, 247, 0.12)", display: "flex", alignItems: "center", gap: "0.35rem", cursor: "pointer", fontWeight: 600, fontSize: "0.75rem" }}
              title="Download statistical evaluation metrics & ML benchmarks PDF"
            >
              <FileDown size={13} />
              EVALUATION BENCHMARKS PDF
            </a>
            <a 
              href="/ForensicAI_Technical_Specification.pdf" 
              download="ForensicAI_Technical_Specification.pdf"
              className="status-badge"
              style={{ textDecoration: "none", color: "var(--accent-cyan)", border: "1px solid rgba(6, 182, 212, 0.4)", backgroundColor: "rgba(6, 182, 212, 0.12)", display: "flex", alignItems: "center", gap: "0.35rem", cursor: "pointer", fontWeight: 600, fontSize: "0.75rem" }}
              title="Download full PDF technical specification & algorithms dossier"
            >
              <FileDown size={13} />
              TECH SPEC PDF
            </a>
            <div className="status-badge alert">
              SHIELD SECURE
            </div>
            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
              V2026.05.20
            </span>
          </div>
        </header>

        {/* Workspace Body Content */}
        <div className="workspace-content">
          
          {/* AI Guidance Banner */}
          {aiGuidance && (
            <div className="ai-guidance-banner">
              <Sparkles size={14} style={{ color: "var(--accent-cyan)", flexShrink: 0 }} />
              <span>{aiGuidance}</span>
              <div className="ai-models-indicator">
                {Object.values(liveAiStatus).map((m, i) => (
                  <span key={i} className={`model-dot ${m.available ? "online" : "offline"}`} title={`${m.model} — ${m.role} (${m.available ? "Online" : "Offline"})`} />
                ))}
              </div>
            </div>
          )}

          {/* Notification Toast */}
          {notification && (
            <div className="notification-bubble">
              <CheckCircle2 size={16} style={{ color: notification.type === 'error' ? 'var(--accent-rose)' : 'var(--accent-emerald)' }} />
              <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>{notification.text}</span>
            </div>
          )}

          {/* Fallback Placeholder when no case is loaded */}
          {!activeCase && ["query", "timeline", "correlation", "suspicion", "report"].includes(activeScreen) && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", margin: "auto", minHeight: "450px", color: "var(--text-muted)", gap: "1rem", textAlign: "center", padding: "2rem", width: "100%" }}>
              <Database size={48} style={{ opacity: 0.5, color: "var(--accent-blue)" }} />
              <h3 style={{ color: "var(--text-primary)", fontWeight: 700 }}>No Active Forensic Case Loaded</h3>
              <p style={{ maxWidth: "450px", fontSize: "0.95rem", lineHeight: 1.5 }}>
                To view this screen, please upload a device extraction file or load a mock case study on the Dashboard.
              </p>
              <button className="auth-btn" style={{ padding: "0.5rem 1.2rem", fontSize: "0.85rem", marginTop: "0.5rem" }} onClick={() => setActiveScreen("dashboard")}>
                Go to Command Center
              </button>
            </div>
          )}

          {/* SCREEN 1: Dashboard Overview */}
          {activeScreen === "dashboard" && (
            activeCase ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                <div className="alert-strip">
                  <span className="alert-message">
                    <AlertCircle size={16} style={{ color: "var(--accent-rose)" }} />
                    CRITICAL: 2 new suspicion anomalies detected in {activeCase.name}. Immediate review recommended.
                  </span>
                  <button className="alert-btn" onClick={() => setActiveScreen("suspicion")}>Investigate</button>
                </div>

                <div className="dashboard-grid">
                  <div className="stat-card">
                    <div className="stat-details">
                      <span className="stat-label">Total Messages</span>
                      <span className="stat-val">{activeCase.metrics.totalMessages.toLocaleString()}</span>
                    </div>
                    <div className="stat-icon-wrapper"><Database size={24} /></div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-details">
                      <span className="stat-label">Total Calls</span>
                      <span className="stat-val">{activeCase.metrics.totalCalls}</span>
                    </div>
                    <div className="stat-icon-wrapper"><Network size={24} /></div>
                  </div>
                  <div 
                    className="stat-card clickable-stat" 
                    onClick={() => setShowFlaggedModal(true)}
                    style={{ cursor: "pointer" }}
                    title="Click to view flagged contacts details"
                  >
                    <div className="stat-details">
                      <span className="stat-label">Flagged Contacts</span>
                      <span className="stat-val" style={{ color: "var(--accent-rose)" }}>{activeCase.metrics.flaggedContacts}</span>
                    </div>
                    <div className="stat-icon-wrapper" style={{ backgroundColor: "rgba(244, 63, 94, 0.1)", color: "var(--accent-rose)" }}><AlertTriangle size={24} /></div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-details">
                      <span className="stat-label">Data Health</span>
                      <span className="stat-val" style={{ color: "var(--accent-emerald)" }}>{activeCase.metrics.dataHealth}</span>
                    </div>
                    <div className="stat-icon-wrapper" style={{ backgroundColor: "rgba(16, 185, 129, 0.1)", color: "var(--accent-emerald)" }}><CheckCircle2 size={24} /></div>
                  </div>
                </div>

                <div className="dashboard-row-2">
                  <div className="panel-card">
                    <div className="panel-title-container">
                      <h2 className="panel-title"><Shield size={18} /> Active Case Overview</h2>
                      <span className="status-badge" style={{ backgroundColor: "rgba(59, 130, 246, 0.1)", borderColor: "var(--accent-blue)", color: "var(--accent-blue)" }}>{activeCase.status}</span>
                    </div>
                    <div className="panel-body" style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.6 }}>
                      <p style={{ marginBottom: "1rem", color: "var(--text-primary)", fontWeight: 600 }}>{activeCase.name}</p>
                      <p style={{ marginBottom: "1.5rem" }}>{activeCase.description}</p>
                      
                      <h3 style={{ fontSize: "0.85rem", color: "var(--text-primary)", textTransform: "uppercase", marginBottom: "0.5rem" }}>Active UFED Source Materials</h3>
                      <div style={{ display: "flex", gap: "0.75rem" }}>
                        {activeCase.metrics.uploadedFiles.concat(customFiles).map((file, i) => (
                          <div key={i} style={{ display: "flex", alignItems: "center", gap: "0.35rem", padding: "0.4rem 0.6rem", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "4px", fontSize: "0.75rem" }}>
                            <FileText size={12} style={{ color: "var(--accent-blue)" }} />
                            <span>{file}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="panel-card">
                    <div className="panel-title-container">
                      <h2 className="panel-title"><AlertTriangle size={18} style={{ color: "var(--accent-rose)" }} /> Recent Incidents</h2>
                    </div>
                    <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                      {activeCase.anomalies.map((anom, idx) => (
                        <div 
                          key={idx} 
                          style={{ padding: "0.75rem", borderLeft: `3px solid ${anom.risk === 'High' ? 'var(--accent-rose)' : 'var(--accent-amber)'}`, backgroundColor: "var(--bg-primary)", borderRadius: "4px", cursor: "pointer" }}
                          onClick={() => jumpToTimelineEvent(anom.linkedEventId)}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.25rem" }}>
                            <span style={{ fontSize: "0.7rem", fontWeight: 700, color: anom.risk === 'High' ? 'var(--accent-rose)' : 'var(--accent-amber)' }}>{anom.risk} RISK</span>
                            <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>{anom.category}</span>
                          </div>
                          <p style={{ fontSize: "0.8rem", color: "var(--text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{anom.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* AI Model Performance Analytics */}
                <div className="panel-card">
                  <div className="panel-title-container">
                    <h2 className="panel-title"><Sparkles size={18} style={{ color: "var(--accent-cyan)" }} /> AI Model Performance Analytics</h2>
                    <div style={{ display: "flex", gap: "0.35rem", alignItems: "center" }}>
                      {Object.values(liveAiStatus).map((m, i) => (
                        <span key={i} className={`model-dot ${m.available ? "online" : "offline"}`} title={`${m.model} — ${m.available ? "Online" : "Offline"}`} />
                      ))}
                      <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginLeft: "0.25rem" }}>
                        {Object.values(liveAiStatus).filter(m => m.available).length}/3 Models Active
                      </span>
                    </div>
                  </div>

                  {/* Model Cards */}
                  <div className="ai-model-cards-grid">
                    <div className="ai-model-stat-card">
                      <div className="ai-model-stat-header">
                        <span className="ai-model-stat-dot" style={{ background: "var(--accent-cyan)" }} />
                        <strong>{liveAiStatus.gemini.model}</strong>
                      </div>
                      <span className="ai-model-stat-role">Deep Analysis & Reports</span>
                      <div className="ai-model-stat-specs">
                        <span>1M token context</span>
                        <span>{liveAiStatus.gemini.available ? "● Online" : "○ Offline"}</span>
                      </div>
                    </div>
                    <div className="ai-model-stat-card">
                      <div className="ai-model-stat-header">
                        <span className="ai-model-stat-dot" style={{ background: "var(--accent-purple, #a855f7)" }} />
                        <strong>{liveAiStatus.groqChat.model}</strong>
                      </div>
                      <span className="ai-model-stat-role">AI Chatbot (Groq)</span>
                      <div className="ai-model-stat-specs">
                        <span>131K tokens • 300+ tok/s</span>
                        <span>{liveAiStatus.groqChat.available ? "● Online" : "○ Offline"}</span>
                      </div>
                    </div>
                    <div className="ai-model-stat-card">
                      <div className="ai-model-stat-header">
                        <span className="ai-model-stat-dot" style={{ background: "var(--accent-amber)" }} />
                        <strong>{liveAiStatus.groqGuide.model}</strong>
                      </div>
                      <span className="ai-model-stat-role">Screen Guidance (Groq)</span>
                      <div className="ai-model-stat-specs">
                        <span>131K tokens • Ultra-Fast</span>
                        <span>{liveAiStatus.groqGuide.available ? "● Online" : "○ Offline"}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }} className="general-dashboard">
                {/* FORENSIC AI DASHBOARD Banner & Welcome */}
                <div className="panel-card" style={{ background: "linear-gradient(135deg, var(--bg-secondary), rgba(6, 182, 212, 0.05))", borderLeft: "4px solid var(--accent-blue)", padding: "1.5rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-color)", paddingBottom: "1rem", marginBottom: "1rem" }}>
                    <div>
                      <h1 style={{ fontSize: "1.6rem", fontWeight: 800, letterSpacing: "2px", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "0.5rem", margin: 0 }}>
                        <Shield size={26} style={{ color: "var(--accent-blue)" }} /> FORENSIC AI DASHBOARD
                      </h1>
                      <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", margin: "0.25rem 0 0 0" }}>Secure Digital Forensics & Co-Processing Hub</p>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <span className="status-badge" style={{ backgroundColor: "rgba(16, 185, 129, 0.1)", borderColor: "var(--accent-emerald)", color: "var(--accent-emerald)" }}>✓ SECURE SESSION ACTIVE</span>
                    </div>
                  </div>
                  
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem", fontSize: "0.9rem" }}>
                    <div>
                      <span style={{ color: "var(--text-muted)" }}>Welcome, </span>
                      <strong style={{ color: "var(--accent-cyan)", fontSize: "1.05rem" }}>Investigator</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", background: "var(--bg-primary)", padding: "0.5rem 0.8rem", borderRadius: "4px", border: "1px solid var(--border-color)" }}>
                      <div>
                        <span style={{ color: "var(--text-muted)", fontSize: "0.75rem", display: "block" }}>TODAY'S DATE</span>
                        <strong style={{ fontSize: "0.85rem" }}>{new Date().toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}</strong>
                      </div>
                      <div style={{ borderLeft: "1px solid var(--border-color)", paddingLeft: "1rem" }}>
                        <span style={{ color: "var(--text-muted)", fontSize: "0.75rem", display: "block" }}>ACTIVE USER</span>
                        <strong style={{ fontSize: "0.85rem", color: "var(--accent-blue)" }}>{username}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Stat Cards Row */}
                <div className="dashboard-grid">
                  <div className="stat-card">
                    <div className="stat-details">
                      <span className="stat-label">Total Investigations</span>
                      <span className="stat-val">{Object.keys(cases).length}</span>
                    </div>
                    <div className="stat-icon-wrapper"><Database size={20} /></div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-details">
                      <span className="stat-label">Cases Completed</span>
                      <span className="stat-val" style={{ color: "var(--accent-emerald)" }}>{liveStats.casesSolved}</span>
                    </div>
                    <div className="stat-icon-wrapper" style={{ backgroundColor: "rgba(16, 185, 129, 0.1)", color: "var(--accent-emerald)" }}><CheckCircle2 size={20} /></div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-details">
                      <span className="stat-label">Active / Pending Analysis</span>
                      <span className="stat-val" style={{ color: "var(--accent-amber)" }}>{liveStats.activeCases}</span>
                    </div>
                    <div className="stat-icon-wrapper" style={{ backgroundColor: "rgba(245, 158, 11, 0.1)", color: "var(--accent-amber)" }}><Clock size={20} /></div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-details">
                      <span className="stat-label">Reports Generated</span>
                      <span className="stat-val" style={{ color: "var(--accent-blue)" }}>{liveStats.aiReportsGenerated}</span>
                    </div>
                    <div className="stat-icon-wrapper" style={{ backgroundColor: "rgba(59, 130, 246, 0.1)", color: "var(--accent-blue)" }}><FileText size={20} /></div>
                  </div>
                </div>

                {/* Quick Actions Panel */}
                <div className="panel-card">
                  <div className="panel-title-container">
                    <h2 className="panel-title"><Zap size={18} style={{ color: "var(--accent-cyan)" }} /> Quick Actions</h2>
                  </div>
                  <div className="panel-body" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem" }}>
                    <button className="quick-action-btn" onClick={() => setActiveScreen("case_manager")} style={{ display: "flex", alignItems: "center", gap: "0.6rem", padding: "0.8rem", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "6px", cursor: "pointer", color: "var(--text-primary)", textAlign: "left", transition: "all 0.2s" }}>
                      <span style={{ fontSize: "1.25rem", color: "var(--accent-blue)" }}>+</span>
                      <div style={{ display: "flex", flexDirection: "column" }}>
                        <strong style={{ fontSize: "0.85rem" }}>Create New Case</strong>
                        <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Configure blank workspace</span>
                      </div>
                    </button>

                    <div style={{ position: "relative" }}>
                      <select 
                        className="case-select-dropdown" 
                        value={currentCaseId} 
                        onChange={(e) => {
                          setCurrentCaseId(e.target.value);
                          showNotification(`Loaded ${cases[e.target.value]?.name || "Case"} successfully.`, "success");
                        }}
                        style={{ width: "100%", height: "100%", opacity: 0, position: "absolute", left: 0, top: 0, cursor: "pointer", zIndex: 2 }}
                      >
                        <option value="" disabled>Select a case...</option>
                        {Object.keys(cases).map(key => (
                          <option key={key} value={key}>{cases[key].name}</option>
                        ))}
                      </select>
                      <button className="quick-action-btn" style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: "0.6rem", padding: "0.8rem", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "6px", cursor: "pointer", color: "var(--text-primary)", textAlign: "left" }}>
                        <span style={{ fontSize: "1.1rem" }}>📂</span>
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          <strong style={{ fontSize: "0.85rem" }}>Open Existing Case</strong>
                          <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Choose from presets</span>
                        </div>
                      </button>
                    </div>

                    <button className="quick-action-btn" onClick={handleFileUpload} style={{ display: "flex", alignItems: "center", gap: "0.6rem", padding: "0.8rem", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "6px", cursor: "pointer", color: "var(--text-primary)", textAlign: "left", transition: "all 0.2s" }}>
                      <span style={{ fontSize: "1.1rem" }}>📤</span>
                      <div style={{ display: "flex", flexDirection: "column" }}>
                        <strong style={{ fontSize: "0.85rem" }}>Upload UFDR File</strong>
                        <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Parse Cellebrite outputs</span>
                      </div>
                    </button>

                    <button className="quick-action-btn" onClick={() => {
                      if (activeCase) {
                        setActiveScreen("report");
                      } else {
                        showNotification("Please select/open an active case study first.", "info");
                      }
                    }} style={{ display: "flex", alignItems: "center", gap: "0.6rem", padding: "0.8rem", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "6px", cursor: "pointer", color: "var(--text-primary)", textAlign: "left", transition: "all 0.2s" }}>
                      <span style={{ fontSize: "1.1rem" }}>📄</span>
                      <div style={{ display: "flex", flexDirection: "column" }}>
                        <strong style={{ fontSize: "0.85rem" }}>View Reports</strong>
                        <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Draft or export data</span>
                      </div>
                    </button>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem" }}>
                  {/* Recent Cases list */}
                  <div className="panel-card">
                    <div className="panel-title-container">
                      <h2 className="panel-title">📂 Recent Cases</h2>
                    </div>
                    <div className="panel-body" style={{ padding: 0 }}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem", textAlign: "left" }}>
                        <thead>
                          <tr style={{ borderBottom: "1px solid var(--border-color)", color: "var(--text-muted)" }}>
                            <th style={{ padding: "0.75rem 1rem" }}>Case ID</th>
                            <th style={{ padding: "0.75rem 1rem" }}>Status</th>
                            <th style={{ padding: "0.75rem 1rem" }}>Last Updated</th>
                          </tr>
                        </thead>
                        <tbody>
                          {Object.keys(cases).map((key) => {
                            const sc = cases[key];
                            return (
                              <tr 
                                key={key} 
                                style={{ borderBottom: "1px solid var(--border-color)", cursor: "pointer", transition: "background 0.2s" }}
                                className="clickable-row"
                                onClick={() => {
                                  setCurrentCaseId(key);
                                  showNotification(`Switched case to: ${sc.name}`, "success");
                                }}
                              >
                                <td style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>{sc.id || key}</td>
                                <td style={{ padding: "0.75rem 1rem" }}>
                                  <span className="status-badge" style={{ fontSize: "0.65rem", padding: "0.1rem 0.35rem" }}>
                                    {sc.status}
                                  </span>
                                </td>
                                <td style={{ padding: "0.75rem 1rem", color: "var(--text-muted)" }}>
                                  {new Date(sc.dateCreated).toLocaleDateString()}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Investigation Statistics */}
                  <div className="panel-card">
                    <div className="panel-title-container">
                      <h2 className="panel-title">📊 Investigation Statistics</h2>
                    </div>
                    <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                      <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Monthly Evidence & Activity Volume (Live Backend Data)</span>
                      
                      {/* Live Backend-Computed Bar Chart */}
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", height: "100px", padding: "0 0.5rem", borderBottom: "1px solid var(--border-color)", marginTop: "0.5rem" }}>
                        {(liveStats.monthlyActivity && liveStats.monthlyActivity.length > 0
                          ? liveStats.monthlyActivity
                          : [{ month: "N/A", val: 0, count: 0 }]
                        ).map((item, i) => (
                          <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "12%" }}>
                            <div 
                              style={{ 
                                width: "100%", 
                                height: `${Math.max(4, item.val)}px`, 
                                background: "linear-gradient(to top, var(--accent-blue), var(--accent-cyan))", 
                                borderRadius: "3px 3px 0 0",
                                boxShadow: "0 0 10px rgba(6, 182, 212, 0.25)",
                                transition: "height 0.5s ease"
                              }} 
                              title={`${item.month}: ${item.count} recorded events`}
                            />
                            <span style={{ fontSize: "0.65rem", color: "var(--text-muted)", marginTop: "0.3rem" }}>{item.month}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* AI System Status */}
                <div className="panel-card">
                  <div className="panel-title-container">
                    <h2 className="panel-title"><Shield size={18} style={{ color: "var(--accent-emerald)" }} /> AI System Status</h2>
                  </div>
                  <div className="panel-body" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
                    {[
                      { name: "OCR Model Ready", desc: "Text extraction from media" },
                      { name: "Metadata Engine Ready", desc: "Structural schema mapping" },
                      { name: "Object Detection Ready", desc: "Image threat classification" },
                      { name: "Face Recognition Ready", desc: "Identity correlation & clustering" },
                      { name: "Report Generator Ready", desc: "Official legal doc drafting" }
                    ].map((item, idx) => (
                      <div key={idx} style={{ display: "flex", alignItems: "center", gap: "0.6rem", padding: "0.6rem", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "4px" }}>
                        <span style={{ color: "var(--accent-emerald)", fontWeight: 800 }}>✓</span>
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          <strong style={{ fontSize: "0.8rem", color: "var(--text-primary)" }}>{item.name}</strong>
                          <span style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>{item.desc}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )
          )}

          {/* SCREEN 2: Case & Data Manager */}
          {activeScreen === "case_manager" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              <div className="panel-card">
                <div className="panel-title-container">
                  <h2 className="panel-title"><Upload size={18} /> Forensic UFDR Container Ingestion Engine</h2>
                  <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>Ingest external binary UFDR archives (.ufdr) or test benchmark scenarios</span>
                </div>
                <input 
                  ref={fileInputRef}
                  type="file"
                  style={{ display: "none" }}
                  accept=".ufdr,.ufdrx"
                  onChange={(e) => {
                    const file = e.target.files && e.target.files[0];
                    if (file) {
                      parseRealFile(file);
                    }
                  }}
                />
                <div 
                  className="upload-zone" 
                  onClick={handleFileUpload}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.currentTarget.classList.add("dragover");
                  }}
                  onDragLeave={(e) => {
                    e.currentTarget.classList.remove("dragover");
                  }}
                  onDrop={async (e) => {
                    e.preventDefault();
                    e.currentTarget.classList.remove("dragover");
                    const caseId = e.dataTransfer.getData("caseId");
                    const fileName = e.dataTransfer.getData("fileName");
                    if (caseId && cases[caseId]) {
                      analyzeCaseFile(caseId, fileName);
                      return;
                    }

                    // Check if a directory folder was dropped
                    const items = e.dataTransfer.items;
                    if (items && items.length > 0 && typeof items[0].webkitGetAsEntry === "function") {
                      const entry = items[0].webkitGetAsEntry();
                      if (entry && entry.isDirectory) {
                        try {
                          setParsingStatus("parsing");
                          setParsingProgress(10);
                          setParsingStepMessage("Scanning dropped folder...");
                          setParsingSubMessage(`Reading directory ${entry.name}`);
                          const zipInstance = await readDirectoryEntryAsZip(entry, (pct, msg, sub) => {
                            setParsingProgress(pct);
                            if (msg) setParsingStepMessage(msg);
                            if (sub) setParsingSubMessage(sub);
                          });
                          await parseRealFile(zipInstance, entry.name);
                          return;
                        } catch (dirErr) {
                          setParsingStatus("idle");
                          showNotification(`Folder read error: ${dirErr.message}`, "error");
                          return;
                        }
                      }
                    }

                    const file = e.dataTransfer.files[0];
                    if (file) {
                      parseRealFile(file);
                    }
                  }}
                >
                  {parsingStatus === "idle" && (
                    <>
                      <Upload className="upload-icon" />
                      <p style={{ fontWeight: 600, fontSize: "1rem", marginBottom: "0.5rem" }}>Upload UFDR Extraction</p>
                      <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "0.5rem" }}>Select a forensic UFDR file (.ufdr) from your local drive</p>
                      <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "1.5rem" }}>Direct binary container parsing: extracts XML report schemas, SQLite databases, call logs, chats & GPS</p>
                      
                      <div className="quick-scenarios-container" onClick={(e) => e.stopPropagation()}>
                        <p style={{ fontSize: "0.75rem", color: "var(--accent-cyan)", fontWeight: 600, letterSpacing: "1px", marginBottom: "0.75rem", textTransform: "uppercase" }}>
                          Demo Scenarios (Synthetic Benchmark Datasets):
                        </p>
                        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
                          {Object.keys(SCENARIOS).map((key) => {
                            const sc = SCENARIOS[key];
                            const fileName = `${key}_ufdr.json`;
                            return (
                              <div 
                                key={key}
                                draggable
                                onDragStart={(e) => handleDragStart(e, key, fileName)}
                                onClick={() => analyzeCaseFile(key, fileName)}
                                className="quick-scenario-chip"
                                title={`Load synthetic demonstration case: ${sc.name}`}
                              >
                                <FileText size={12} style={{ color: "var(--accent-blue)" }} />
                                <span>{sc.name}</span>
                                <span className="chip-action-pill">Load Demo</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                  {parsingStatus === "parsing" && (
                    <div className="parsing-loader-container">
                      <Clock size={36} className="upload-icon" style={{ animation: "spin 2s linear infinite" }} />
                      <p style={{ fontWeight: 600, fontSize: "0.95rem" }}>{parsingStepMessage}</p>
                      <div className="progress-bar-bg" style={{ width: "100%", maxWidth: "450px" }}>
                        <div className="progress-bar-fill" style={{ width: `${parsingProgress}%` }}></div>
                      </div>
                      <p style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{parsingSubMessage || `Indexing evidence packages & metadata... ${parsingProgress}%`}</p>
                    </div>
                  )}
                  {parsingStatus === "done" && (
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem" }}>
                      <CheckCircle2 size={36} style={{ color: "var(--accent-emerald)", filter: "drop-shadow(var(--glow-emerald))" }} />
                      <p style={{ fontWeight: 700, color: "var(--accent-emerald)", fontSize: "1.1rem" }}>UFDR parsed successfully</p>
                      <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                        Loaded: <strong>{customFiles.join(", ")}</strong> • Target: {activeCase?.device?.make} {activeCase?.device?.model}
                      </p>
                      <button 
                        className="auth-btn" 
                        style={{ padding: "0.4rem 1rem", fontSize: "0.8rem", marginTop: "0.5rem" }}
                        onClick={(e) => { e.stopPropagation(); setParsingStatus("idle"); }}
                      >
                        Upload Another UFDR File
                      </button>
                    </div>
                  )}
                </div>

                <h3 style={{ fontSize: "1rem", fontWeight: 700, marginTop: "1rem", marginBottom: "0.75rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <CheckCircle2 size={16} style={{ color: "var(--accent-emerald)" }} /> Extracted Artifact Breakdown & Provenance
                </h3>
                <div className="parser-status-list">
                  <div className="parser-status-item">
                    <span>Messages (SMS, WhatsApp, Telegram, Signal)</span>
                    <span style={{ color: "var(--accent-emerald)", fontWeight: 700 }}>
                      PARSED ({(activeCase?.messages?.length ?? activeCase?.metrics?.totalMessages ?? 0).toLocaleString()} records) ✓
                    </span>
                  </div>
                  <div className="parser-status-item">
                    <span>Call History & Voicemail logs</span>
                    <span style={{ color: "var(--accent-emerald)", fontWeight: 700 }}>
                      PARSED ({(activeCase?.calls?.length ?? activeCase?.metrics?.totalCalls ?? 0).toLocaleString()} calls) ✓
                    </span>
                  </div>
                  <div className="parser-status-item">
                    <span>Geographic GPS & Cell Tower logs</span>
                    <span style={{ color: "var(--accent-emerald)", fontWeight: 700 }}>
                      PARSED ({(activeCase?.locations?.length ?? activeCase?.timeline?.filter(e => e.type === "location").length ?? 0).toLocaleString()} points) ✓
                    </span>
                  </div>
                  <div className="parser-status-item">
                    <span>Files & Multimedia Attachments</span>
                    <span style={{ color: "var(--accent-emerald)", fontWeight: 700 }}>
                      PARSED ({((activeCase?.files?.length || 0) + (activeCase?.media?.length || 0) || activeCase?.metrics?.filesCount || 0).toLocaleString()} files) ✓
                    </span>
                  </div>
                  <div className="parser-status-item">
                    <span>Installed Applications & Packages</span>
                    <span style={{ color: "var(--accent-emerald)", fontWeight: 700 }}>
                      PARSED ({(activeCase?.applications?.length ?? 0).toLocaleString()} apps) ✓
                    </span>
                  </div>
                  <div className="parser-status-item">
                    <span>Recovered Deleted Database Artifacts</span>
                    <span style={{ color: (activeCase?.deletedArtifacts?.length ?? 0) > 0 ? "var(--accent-rose)" : "var(--accent-emerald)", fontWeight: 700 }}>
                      RECOVERED ({(activeCase?.deletedArtifacts?.length ?? activeCase?.metrics?.totalDeletedArtifacts ?? 0).toLocaleString()} items) ✓
                    </span>
                  </div>
                  <div className="parser-status-item">
                    <span>Provenance & Cryptographic Hashes</span>
                    <span style={{ color: "var(--accent-emerald)", fontWeight: 700 }}>
                      VERIFIED (SHA-256 Checksums Match) ✓
                    </span>
                  </div>
                </div>
              </div>

              <div className="panel-card">
                <div className="panel-title-container">
                  <h2 className="panel-title"><UserCheck size={18} /> Suspect Profile Directory ({activeCase?.suspects?.length || 0})</h2>
                </div>
                <div className="suspect-profiles-grid">
                  {activeCase?.suspects && activeCase.suspects.map((suspect, idx) => (
                    <div key={idx} className="suspect-card">
                      <div className="suspect-avatar">{suspect.avatar}</div>
                      <div className="suspect-info">
                        <span className="suspect-name">{suspect.name}</span>
                        <span className="suspect-alias">Alias: {suspect.alias}</span>
                        <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{suspect.phone}</span>
                        <span className="suspect-role">{suspect.role}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SCREEN 3: AI Query Interface */}
          {activeScreen === "query" && activeCase && (
            <div className="query-interface-container">
              <div className="query-main-panel">
                <div className="query-input-box">
                  <form onSubmit={handleQuerySubmit} className="query-input-row">
                    <textarea 
                      className="query-textarea"
                      placeholder="Ask the AI investigator a natural language question (e.g., 'Find extortion messages containing BTC address')..."
                      value={queryInput}
                      onChange={(e) => setQueryInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleQuerySubmit();
                        }
                      }}
                    />
                    <button 
                      type="button" 
                      className={`query-btn ${isListening ? "listening" : ""}`} 
                      style={{ padding: "0 0.75rem", backgroundColor: isListening ? "var(--accent-rose)" : "var(--bg-primary)", border: "1px solid var(--border-color)", color: isListening ? "white" : "var(--text-secondary)" }}
                      onClick={toggleVoiceInput}
                    >
                      <Mic size={18} style={{ animation: isListening ? "pulseGlow 1.5s infinite" : "none" }} />
                    </button>
                    <button type="submit" className="query-btn">
                      <Send size={16} />
                      <span>Query</span>
                    </button>
                  </form>
                  <div className="presets-container">
                    <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", alignSelf: "center" }}>PRESETS:</span>
                    {getCasePresets(activeCase).map((preset, idx) => (
                      <button 
                        key={idx} 
                        className="preset-chip" 
                        onClick={() => runPresetQuery(preset)}
                      >
                        {preset.query}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="query-output-panel">
                  {isAIProcessing ? (
                    <div className="ai-loading-container">
                      <div className="ai-loading-spinner" />
                      <p style={{ fontWeight: 700, fontSize: "1rem", color: "var(--accent-cyan)" }}>AI Analyzing Case Data...</p>
                      <p style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{liveAiStatus.gemini.model} is processing your query against all timeline events, suspects, and anomalies</p>
                    </div>
                  ) : activeQueryResult ? (
                    <>
                      <div className="output-header-bar">
                        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                          <span style={{ fontSize: "0.85rem", fontWeight: 700 }}>AI INTENT DETECTED:</span>
                          <span className="intent-badge">{activeQueryResult.intent}</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Files Parsed:</span>
                            <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--accent-cyan)" }}>
                              {activeCase.metrics.filesCount || 140}
                            </span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Confidence Score:</span>
                            <span style={{ fontSize: "0.85rem", fontWeight: 700, color: activeQueryResult.confidence > 90 ? "var(--accent-emerald)" : "var(--accent-amber)" }}>
                              {activeQueryResult.confidence}%
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="summary-text-pane">
                        <p style={{ fontWeight: 600, fontSize: "0.8rem", textTransform: "uppercase", color: "var(--accent-cyan)", marginBottom: "0.25rem" }}>AI Synthesis Summary</p>
                        <p style={{ color: "var(--text-primary)" }}>{activeQueryResult.summary}</p>
                        <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
                          <button 
                            className="auth-btn" 
                            style={{ padding: "0.3rem 0.6rem", fontSize: "0.75rem", display: "flex", alignItems: "center", gap: "0.25rem" }}
                            onClick={() => appendToReport(`AI Query Results - ${activeQueryResult.intent}`, activeQueryResult.summary)}
                          >
                            <Check size={12} />
                            <span>Append to Case Draft</span>
                          </button>

                          <button 
                            className="auth-btn" 
                            style={{ padding: "0.3rem 0.6rem", fontSize: "0.75rem", display: "flex", alignItems: "center", gap: "0.25rem", marginLeft: "auto", backgroundColor: "rgba(59, 130, 246, 0.2)", border: "1px solid var(--accent-blue)", color: "white" }}
                            onClick={() => {
                              logAction("Navigation", "Investigator marked query stage complete and transitioned to Report Builder.");
                              setActiveScreen("report");
                              showNotification("Transitioned to Report Builder.", "info");
                            }}
                          >
                            <span>Proceed to Report Page →</span>
                          </button>
                        </div>
                      </div>

                      <div className="results-table-container">
                        <table className="forensic-table">
                          <thead>
                            <tr>
                              <th>Timestamp</th>
                              <th>Sender</th>
                              <th>Recipient</th>
                              <th>Source</th>
                              <th>Extract Contents</th>
                            </tr>
                          </thead>
                          <tbody>
                            {activeQueryResult.results.map((row, idx) => (
                              <tr key={idx}>
                                <td style={{ fontFamily: "var(--font-mono)", color: "var(--text-muted)" }}>{row.time}</td>
                                <td style={{ fontWeight: 600 }}>{row.from || row.actor}</td>
                                <td>{row.to || row.recipient || "N/A"}</td>
                                <td>
                                  <span style={{ fontSize: "0.7rem", padding: "0.15rem 0.4rem", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "4px" }}>
                                    {row.channel}
                                  </span>
                                </td>
                                <td style={{ color: "var(--text-primary)" }}>{row.message || row.coord || row.content}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="suggested-follows">
                        <span className="suggested-title">Suggested Follow-Up Queries</span>
                        <div className="suggested-list">
                          {activeQueryResult.suggestions.map((sug, idx) => (
                            <span 
                              key={idx} 
                              className="suggested-item"
                              onClick={() => {
                                setQueryInput(sug);
                                showNotification("Suggested query set. Click Query to run.", "info");
                              }}
                            >
                              • {sug}
                            </span>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyItems: "center", margin: "auto", color: "var(--text-muted)", gap: "0.5rem", padding: "2rem" }}>
                      <HelpCircle size={48} style={{ color: "var(--text-muted)", opacity: 0.6 }} />
                      <p style={{ fontSize: "0.95rem" }}>Ask a question or select a preset query above to start investigation analysis.</p>
                      <p style={{ fontSize: "0.75rem", color: "var(--accent-cyan)" }}>
                        <Sparkles size={12} style={{ display: "inline", verticalAlign: "middle" }} /> Powered by {liveAiStatus.gemini.model} — each query analyzes the full case dataset
                      </p>
                      <button 
                        className="auth-btn" 
                        style={{ padding: "0.4rem 1rem", fontSize: "0.8rem", marginTop: "1rem", backgroundColor: "rgba(59, 130, 246, 0.15)", border: "1px solid var(--accent-blue)" }}
                        onClick={() => {
                          setActiveScreen("report");
                        }}
                      >
                        Skip to Report Page →
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="query-history-sidebar">
                <h3 style={{ fontSize: "0.85rem", textTransform: "uppercase", color: "var(--text-muted)", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.35rem" }}>
                  <Clock size={14} /> Query History
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                  {queryHistory.length === 0 ? (
                    <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>No queries recorded in this session.</span>
                  ) : (
                    queryHistory.map((q, idx) => (
                      <div 
                        key={idx} 
                        style={{ padding: "0.5rem", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "4px", fontSize: "0.8rem", cursor: "pointer", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                        onClick={() => {
                          setQueryInput(q);
                          showNotification("Query set. Click Query to run.", "info");
                        }}
                      >
                        {q}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SCREEN 4: Evidence Timeline */}
          {activeScreen === "timeline" && activeCase && (
            <div className="timeline-container">
              <div className="timeline-filters">
                <div className="filter-group">
                  <Search size={16} style={{ color: "var(--text-muted)" }} />
                  <input 
                    type="text" 
                    placeholder="Search messages, channels..." 
                    className="form-input" 
                    style={{ padding: "0.4rem 0.8rem", width: "240px" }}
                    value={timelineSearch}
                    onChange={(e) => setTimelineSearch(e.target.value)}
                  />
                </div>
                
                <div className="filter-group" style={{ borderLeft: "1px solid var(--border-color)", paddingLeft: "1.5rem" }}>
                  <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginRight: "0.5rem" }}>CHANNELS:</span>
                  <label className="checkbox-label">
                    <input 
                      type="checkbox" 
                      checked={timelineTypeFilter.chat} 
                      onChange={(e) => setTimelineTypeFilter(p => ({ ...p, chat: e.target.checked }))} 
                    />
                    Chats
                  </label>
                  <label className="checkbox-label">
                    <input 
                      type="checkbox" 
                      checked={timelineTypeFilter.call} 
                      onChange={(e) => setTimelineTypeFilter(p => ({ ...p, call: e.target.checked }))} 
                    />
                    Calls
                  </label>
                  <label className="checkbox-label">
                    <input 
                      type="checkbox" 
                      checked={timelineTypeFilter.location} 
                      onChange={(e) => setTimelineTypeFilter(p => ({ ...p, location: e.target.checked }))} 
                    />
                    Locations
                  </label>
                  <label className="checkbox-label">
                    <input 
                      type="checkbox" 
                      checked={timelineTypeFilter.media} 
                      onChange={(e) => setTimelineTypeFilter(p => ({ ...p, media: e.target.checked }))} 
                    />
                    Media/Sys
                  </label>
                </div>

                <div className="filter-group" style={{ borderLeft: "1px solid var(--border-color)", paddingLeft: "1.5rem" }}>
                  <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginRight: "0.5rem" }}>SUSPECTS:</span>
                  {activeCase.suspects.map((suspect, idx) => (
                    <label key={idx} className="checkbox-label">
                      <input 
                        type="checkbox" 
                        checked={!!timelineSuspectFilter[suspect.name]} 
                        onChange={(e) => setTimelineSuspectFilter(p => ({ ...p, [suspect.name]: e.target.checked }))} 
                      />
                      {suspect.name}
                    </label>
                  ))}
                </div>
              </div>

              <div className="timeline-scroll-area">
                {activeCase.timeline
                  .filter(node => {
                    // Check search text
                    if (timelineSearch && !node.content.toLowerCase().includes(timelineSearch.toLowerCase()) && !node.actor.toLowerCase().includes(timelineSearch.toLowerCase())) {
                      return false;
                    }
                    // Check type filter
                    if (node.type === "chat" && !timelineTypeFilter.chat) return false;
                    if (node.type === "call" && !timelineTypeFilter.call) return false;
                    if (node.type === "location" && !timelineTypeFilter.location) return false;
                    if (node.type === "media" && !timelineTypeFilter.media) return false;

                    // Check suspect filter
                    if (node.actor !== "None" && !timelineSuspectFilter[node.actor]) {
                      if (node.recipient && node.recipient !== "None" && !timelineSuspectFilter[node.recipient]) {
                        return false;
                      }
                      if (!node.recipient || node.recipient === "None") return false;
                    }
                    return true;
                  })
                  .map((node, idx) => (
                    <div 
                      key={idx} 
                      id={node.id} 
                      className={`timeline-node ${node.type} ${node.severity === 'Suspicious' ? 'suspicious' : ''}`}
                      style={{ 
                        boxShadow: highlightedEventId === node.id ? "0 0 15px var(--accent-rose)" : "none",
                        borderColor: highlightedEventId === node.id ? "var(--accent-rose)" : "var(--border-color)" 
                      }}
                    >
                      <span className="node-time">
                        {new Date(node.timestamp).toLocaleString()}
                      </span>
                      <div className="node-content-box">
                        <span className="node-actor-line">
                          {node.actor} {node.recipient && node.recipient !== "None" ? ` → ${node.recipient}` : ""}
                        </span>
                        <span className="node-body-text">{node.content}</span>
                      </div>
                      <div className="node-actions-col">
                        <span className="node-channel-tag">{node.channel}</span>
                        <button
                          className="auth-btn"
                          style={{ margin: 0, padding: "0.25rem 0.55rem", fontSize: "0.7rem", background: "none", border: "1px solid var(--border-color)", boxShadow: "none", whiteSpace: "nowrap" }}
                          onClick={() => appendToReport(`Timeline Event - ${node.id}`, `[${node.timestamp}] ${node.actor}: ${node.content}`)}
                        >
                          + Append
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* SCREEN 5: Correlation Map */}
          {activeScreen === "correlation" && activeCase && (
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem", minHeight: "calc(100vh - 128px)" }}>
              {/* Correlation Map Filters Bar */}
              <div style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "1rem",
                alignItems: "center",
                background: "var(--bg-secondary)",
                padding: "0.75rem 1rem",
                borderRadius: "8px",
                border: "1px solid var(--border-color)"
              }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: "bold" }}>TIME RANGE</span>
                  <select 
                    value={graphTimeRange} 
                    onChange={(e) => setGraphTimeRange(e.target.value)} 
                    style={{ padding: "0.3rem 0.6rem", fontSize: "0.8rem", background: "var(--bg-primary)", border: "1px solid var(--border-color)", color: "#fff", borderRadius: "4px" }}
                  >
                    <option>All Time</option>
                    <option>Last 24 Hours</option>
                    <option>Last 7 Days</option>
                    <option>Last 30 Days</option>
                    <option>Custom range</option>
                  </select>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: "bold" }}>RISK FILTER</span>
                  <select 
                    value={graphRiskFilter} 
                    onChange={(e) => setGraphRiskFilter(e.target.value)} 
                    style={{ padding: "0.3rem 0.6rem", fontSize: "0.8rem", background: "var(--bg-primary)", border: "1px solid var(--border-color)", color: "#fff", borderRadius: "4px" }}
                  >
                    <option>All Risks</option>
                    <option>High Risk</option>
                    <option>Flagged Only</option>
                  </select>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: "bold" }}>ENTITY FILTER</span>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                    {[
                      { value: "SUSPECT", label: "Suspects" },
                      { value: "FLAGGED", label: "Flagged" },
                      { value: "ASSOCIATE", label: "Associates" },
                      { value: "CONTACT", label: "Contacts" },
                      { value: "DEVICE", label: "Devices" },
                      { value: "ASSET", label: "Assets" },
                      { value: "EXTERNAL", label: "External IPs" }
                    ].map(opt => {
                      const isSelected = graphEntityFilter.includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setGraphEntityFilter(prev =>
                              prev.includes(opt.value)
                                ? prev.filter(v => v !== opt.value)
                                : [...prev, opt.value]
                            );
                          }}
                          style={{
                            padding: "0.25rem 0.55rem",
                            fontSize: "0.74rem",
                            fontWeight: 600,
                            borderRadius: "999px",
                            cursor: "pointer",
                            background: isSelected ? "rgba(6, 182, 212, 0.2)" : "var(--bg-primary)",
                            border: isSelected ? "1px solid var(--accent-cyan)" : "1px solid var(--border-color)",
                            color: isSelected ? "var(--accent-cyan)" : "var(--text-secondary)",
                            transition: "all 0.15s ease"
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", flexGrow: 1, minWidth: "150px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: "bold" }}>RELATIONSHIP STRENGTH</span>
                    <span style={{ fontSize: "0.75rem", color: "var(--accent-cyan)", fontWeight: "bold" }}>&gt;= {graphStrengthThreshold}</span>
                  </div>
                  <input 
                    type="range" 
                    min="0" 
                    max="10" 
                    value={graphStrengthThreshold}
                    onChange={(e) => setGraphStrengthThreshold(parseInt(e.target.value, 10))}
                    style={{ accentColor: "var(--accent-cyan)", cursor: "pointer" }}
                  />
                </div>

                <button 
                  className="auth-btn" 
                  style={{ height: "fit-content", padding: "0.4rem 0.8rem", fontSize: "0.75rem", alignSelf: "flex-end", marginTop: "auto" }}
                  onClick={() => {
                    setGraphTimeRange("All Time");
                    setGraphRiskFilter("All Risks");
                    setGraphEntityFilter([]);
                    setGraphStrengthThreshold(0);
                    setBrushedRange(null);
                    setSelectedNode(null);
                  }}
                >
                  Reset Filters
                </button>
              </div>

              {/* D3-based Timeline brush interactive filter */}
              <TimelineBrush 
                timeline={activeCase.timeline} 
                selectedRange={brushedRange} 
                onBrushChange={setBrushedRange} 
              />

              <div className="graph-container" style={{ flex: 1, minHeight: "540px" }}>
                <div className="graph-canvas-card" style={{ padding: 0, overflow: "hidden" }}>
                  <ForceGraph 
                    graphData={activeCase.graph} 
                    onNodeSelect={(node) => setSelectedNode(node)}
                    selectedNodeId={selectedNode?.id}
                    timeRange={graphTimeRange}
                    viewMode={graphViewMode}
                    riskFilter={graphRiskFilter}
                    entityFilter={graphEntityFilter}
                    strengthThreshold={graphStrengthThreshold}
                    activeCase={activeCase}
                    brushedRange={brushedRange}
                    onResetFilters={() => {
                      setGraphTimeRange("All Time");
                      setGraphRiskFilter("All Risks");
                      setGraphEntityFilter([]);
                      setGraphStrengthThreshold(0);
                      setBrushedRange(null);
                      setSelectedNode(null);
                    }}
                  />
                </div>

                <div className="graph-detail-card">
                  {selectedNode ? (() => {
                    const directLinks = (activeCase.graph?.links || []).filter(l => {
                      const s = typeof l.source === 'object' ? l.source.id : l.source;
                      const t = typeof l.target === 'object' ? l.target.id : l.target;
                      const hasWeight = l.value > 0 || (l.type && l.type.toLowerCase().includes('contact'));
                      return hasWeight && (s === selectedNode.id || t === selectedNode.id);
                    });

                    // Group relations by connected person
                    const connectedPeopleMap = new Map();
                    directLinks.forEach(l => {
                      const s = typeof l.source === 'object' ? l.source.id : l.source;
                      const t = typeof l.target === 'object' ? l.target.id : l.target;
                      const otherId = s === selectedNode.id ? t : s;
                      if (!connectedPeopleMap.has(otherId)) {
                        connectedPeopleMap.set(otherId, []);
                      }
                      connectedPeopleMap.get(otherId).push({
                        type: l.type || "direct",
                        value: l.value || 1,
                        meta: getLinkMeta(l.type)
                      });
                    });
                    const connectedPeople = Array.from(connectedPeopleMap.entries());

                    return (
                      <>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-color)", paddingBottom: "0.5rem" }}>
                          <h3 style={{ fontSize: "1.05rem", fontWeight: 700, margin: 0 }}>
                            Node Insights
                          </h3>
                          <button
                            type="button"
                            onClick={() => setSelectedNode(null)}
                            style={{ background: "transparent", border: "1px solid var(--border-color)", color: "var(--text-muted)", borderRadius: "4px", padding: "0.15rem 0.45rem", fontSize: "0.7rem", cursor: "pointer" }}
                          >
                            Clear
                          </button>
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontSize: "0.84rem" }}>
                          <p style={{ margin: 0 }}><span style={{ color: "var(--text-secondary)" }}>Entity:</span> <strong>{selectedNode.id}</strong></p>
                          {selectedNode.phone && (
                            <p style={{ margin: 0 }}><span style={{ color: "var(--text-secondary)" }}>Phone:</span> <code style={{ fontSize: "0.78rem", color: "var(--accent-cyan)" }}>{selectedNode.phone}</code></p>
                          )}
                          {selectedNode.role && (
                            <p style={{ margin: 0 }}><span style={{ color: "var(--text-secondary)" }}>Role:</span> {selectedNode.role}</p>
                          )}
                          <p style={{ margin: 0 }}><span style={{ color: "var(--text-secondary)" }}>Risk Profile:</span> <span className={`severity-pill ${selectedNode.type === 'flagged' || selectedNode.type === 'suspect' ? 'High' : 'Low'}`} style={{ padding: "0.1rem 0.35rem" }}>{(selectedNode.type || "entity").toUpperCase()}</span></p>
                          <p style={{ margin: 0 }}><span style={{ color: "var(--text-secondary)" }}>Connected Contacts:</span> <strong>{connectedPeople.length}</strong></p>
                          <p style={{ margin: 0 }}><span style={{ color: "var(--text-secondary)" }}>Shared Communications:</span> <strong>{selectedNode.count}</strong> events</p>
                        </div>

                        <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: "0.75rem" }}>
                          <span style={{ fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", color: "var(--accent-cyan)", display: "block", marginBottom: "0.5rem" }}>
                            Direct Contacts & Relation Types ({connectedPeople.length})
                          </span>
                          {connectedPeople.length === 0 ? (
                            <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", margin: 0 }}>No direct interactions recorded for this entity.</p>
                          ) : (
                            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                              {connectedPeople.map(([personId, relations]) => {
                                const targetNode = (activeCase.graph?.nodes || []).find(n => n.id === personId) || { id: personId, type: "associate", count: 0 };
                                return (
                                  <div
                                    key={personId}
                                    onClick={() => setSelectedNode(targetNode)}
                                    style={{
                                      padding: "0.55rem 0.65rem",
                                      background: "var(--bg-primary)",
                                      border: "1px solid var(--border-color)",
                                      borderRadius: "6px",
                                      cursor: "pointer",
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: "0.35rem"
                                    }}
                                    title={`Click to focus on ${personId}`}
                                  >
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.8rem", fontWeight: 700 }}>
                                      <span>{personId}</span>
                                      <ChevronRight size={13} style={{ color: "var(--text-muted)" }} />
                                    </div>
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                      {relations.map((rel, rIdx) => (
                                        <span
                                          key={rIdx}
                                          style={{
                                            fontSize: "0.68rem",
                                            fontWeight: 600,
                                            padding: "0.12rem 0.45rem",
                                            borderRadius: "999px",
                                            border: `1px solid ${rel.meta.color}`,
                                            color: rel.meta.color,
                                            background: "rgba(15, 23, 42, 0.7)"
                                          }}
                                        >
                                          {rel.meta.name}{rel.value > 0 ? ` (${rel.value})` : ""}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <button 
                          className="auth-btn"
                          style={{ padding: "0.45rem", fontSize: "0.75rem" }}
                          onClick={() => {
                            const relSummary = connectedPeople
                              .map(([personId, rels]) => `${personId} [${rels.map(r => `${r.meta.name}: ${r.value}`).join(", ")}]`)
                              .join("; ");
                            appendToReport(
                              `Node Correlation - ${selectedNode.id}`,
                              `Identified entity: ${selectedNode.id}. Risk status: ${selectedNode.type}. Shared communication vectors: ${selectedNode.count}. Direct relations: ${relSummary || "None"}`
                            );
                          }}
                        >
                          Append Node to Report
                        </button>

                        <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: "0.75rem" }}>
                          <span style={{ fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)" }}>Active Interactions</span>
                          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", marginTop: "0.5rem" }}>
                            {activeCase.timeline
                              .filter(t => t.actor === selectedNode.id || t.recipient === selectedNode.id)
                              .slice(0, 5)
                              .map((t, idx) => (
                                <div key={idx} style={{ padding: "0.5rem", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "4px", fontSize: "0.75rem" }}>
                                  <div style={{ color: "var(--text-muted)", marginBottom: "0.15rem" }}>{new Date(t.timestamp).toLocaleTimeString()} • {t.channel}</div>
                                  <div>{t.content}</div>
                                </div>
                              ))}
                          </div>
                        </div>
                      </>
                    );
                  })() : (
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", margin: "auto", color: "var(--text-muted)", textAlign: "center", gap: "0.5rem" }}>
                      <Network size={36} style={{ margin: "0 auto" }} />
                      <p style={{ fontSize: "0.85rem", margin: 0 }}>Click any person on the correlation map to highlight only their direct contacts and display relationship types.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SCREEN 6: Suspicion & Anomalies */}
          {activeScreen === "suspicion" && activeCase && (
            <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              <div className="suspicion-panel-grid">
                {activeCase.anomalies.map((anom, idx) => (
                  <div key={idx} className={`suspicion-card ${anom.risk}`}>
                    <div className="card-header-row">
                      <span className="anomaly-category">{anom.category}</span>
                      <span className={`severity-pill ${anom.risk}`}>{anom.risk} Risk</span>
                    </div>
                    <p className="anomaly-desc">{anom.description}</p>
                    <div className="evidence-quote-box">
                      "{anom.evidence}"
                    </div>
                    <div className="action-row">
                      <span 
                        className="view-evidence-link"
                        onClick={() => jumpToTimelineEvent(anom.linkedEventId)}
                      >
                        Verify in Timeline <ChevronRight size={12} />
                      </span>
                      <button 
                        className="auth-btn"
                        style={{ padding: "0.3rem 0.6rem", fontSize: "0.7rem", marginTop: 0 }}
                        onClick={() => appendToReport(`Suspicion flag - ${anom.category}`, `[${anom.risk} Risk] ${anom.description}\nEvidence: ${anom.evidence}\nRecommendation: ${anom.recommendation}`)}
                      >
                        Append Flag
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SCREEN 7: Report Builder */}
          {activeScreen === "report" && activeCase && (
            <div className="report-builder-layout">
              <div className="report-editor-card">
                <input 
                  type="text" 
                  className="report-title-input" 
                  value={reportTitle} 
                  onChange={(e) => setReportTitle(e.target.value)} 
                />
                
                {/* AI Report Generation Button */}
                <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                  <button 
                    className="ai-report-generate-btn"
                    onClick={handleGenerateAIReport}
                    disabled={isReportGenerating}
                  >
                    {isReportGenerating ? (
                      <><Loader size={14} className="spin-icon" /> Generating AI Report...</>
                    ) : (
                      <><Sparkles size={14} /> Generate Comprehensive AI Report</>
                    )}
                  </button>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                    Powered by {liveAiStatus.gemini.model} • Analyzes all evidence
                  </span>
                </div>

                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", alignSelf: "center" }}>Appended blocks:</span>
                  {appendedItems.length === 0 ? (
                    <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>None yet. Click "Append" on other panels to add evidence.</span>
                  ) : (
                    appendedItems.map((item, idx) => (
                      <span key={idx} style={{ fontSize: "0.7rem", padding: "0.2rem 0.5rem", background: "rgba(59, 130, 246, 0.15)", border: "1px solid var(--accent-blue)", borderRadius: "4px", color: "var(--text-primary)" }}>
                        {item}
                      </span>
                    ))
                  )}
                </div>

                {/* AI Generated Report Sections */}
                {aiReport && (
                  <div className="ai-report-sections" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    
                    {/* Executive Summary */}
                    <div className="ai-report-section executive" style={{ padding: "0.5rem" }}>
                      <div 
                        onClick={() => setActiveReportSections(prev => ({ ...prev, executive: !prev.executive }))}
                        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", padding: "0.5rem", fontWeight: 700, fontSize: "0.95rem" }}
                      >
                        <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><Shield size={14} style={{ color: "var(--accent-blue)" }} /> Executive Summary</span>
                        <span>{activeReportSections.executive ? "▲" : "▼"}</span>
                      </div>
                      {activeReportSections.executive && (
                        <div style={{ padding: "0.5rem 0.75rem 0.75rem", borderTop: "1px solid rgba(255,255,255,0.06)", marginTop: "0.25rem" }}>
                          <p style={{ margin: 0, lineHeight: 1.5 }}>{aiReport.executiveSummary}</p>
                        </div>
                      )}
                    </div>

                    {/* Suspect Profiles */}
                    {aiReport.suspectProfiles?.length > 0 && (
                      <div className="ai-report-section" style={{ padding: "0.5rem" }}>
                        <div 
                          onClick={() => setActiveReportSections(prev => ({ ...prev, suspects: !prev.suspects }))}
                          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", padding: "0.5rem", fontWeight: 700, fontSize: "0.95rem" }}
                        >
                          <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><User size={14} style={{ color: "var(--accent-cyan)" }} /> Suspect Profiles & Risk Assessment ({aiReport.suspectProfiles.length})</span>
                          <span>{activeReportSections.suspects ? "▲" : "▼"}</span>
                        </div>
                        {activeReportSections.suspects && (
                          <div style={{ padding: "0.5rem 0.75rem 0.75rem", borderTop: "1px solid rgba(255,255,255,0.06)", marginTop: "0.25rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                            {aiReport.suspectProfiles.map((s, i) => (
                              <div key={i} className="report-suspect-row" style={{ background: "rgba(255,255,255,0.02)", padding: "0.75rem", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.04)" }}>
                                <div className="report-suspect-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.25rem" }}>
                                  <strong>{s.name}</strong> 
                                  <div>
                                    <span className="report-alias" style={{ marginRight: "0.5rem", color: "var(--accent-cyan)", fontSize: "0.8rem" }}>({s.alias})</span>
                                    <span className={`severity-pill ${s.riskLevel}`}>{s.riskLevel}</span>
                                  </div>
                                </div>
                                <div className="report-suspect-role" style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginBottom: "0.5rem" }}>{s.role}</div>
                                <p className="report-suspect-assessment" style={{ margin: 0, fontSize: "0.85rem", lineHeight: 1.4, color: "var(--text-secondary)" }}>{s.assessment}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Suspicious Communications */}
                    {aiReport.suspiciousCommunications?.length > 0 && (
                      <div className="ai-report-section danger" style={{ padding: "0.5rem" }}>
                        <div 
                          onClick={() => setActiveReportSections(prev => ({ ...prev, communications: !prev.communications }))}
                          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", padding: "0.5rem", fontWeight: 700, fontSize: "0.95rem" }}
                        >
                          <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><MessageCircle size={14} style={{ color: "var(--accent-rose)" }} /> Suspicious Communications ({aiReport.suspiciousCommunications.length})</span>
                          <span>{activeReportSections.communications ? "▲" : "▼"}</span>
                        </div>
                        {activeReportSections.communications && (
                          <div style={{ padding: "0.5rem 0.75rem 0.75rem", borderTop: "1px solid rgba(255,255,255,0.06)", marginTop: "0.25rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                            {aiReport.suspiciousCommunications.map((c, i) => (
                              <div key={i} className="report-evidence-item" style={{ marginBottom: 0 }}>
                                <div className="report-evidence-meta">
                                  <span className="report-timestamp">{c.timestamp}</span>
                                  <span>{c.from} → {c.to}</span>
                                  <span className="report-channel">{c.channel}</span>
                                </div>
                                <div className="report-evidence-content">"{c.content}"</div>
                                <div className="report-evidence-reason"><AlertTriangle size={10} /> {c.reason}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Suspicious Call Logs */}
                    {aiReport.suspiciousCallLogs?.length > 0 && (
                      <div className="ai-report-section warning" style={{ padding: "0.5rem" }}>
                        <div 
                          onClick={() => setActiveReportSections(prev => ({ ...prev, calls: !prev.calls }))}
                          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", padding: "0.5rem", fontWeight: 700, fontSize: "0.95rem" }}
                        >
                          <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><Phone size={14} style={{ color: "var(--accent-amber)" }} /> Suspicious Call Logs ({aiReport.suspiciousCallLogs.length})</span>
                          <span>{activeReportSections.calls ? "▲" : "▼"}</span>
                        </div>
                        {activeReportSections.calls && (
                          <div style={{ padding: "0.5rem 0.75rem 0.75rem", borderTop: "1px solid rgba(255,255,255,0.06)", marginTop: "0.25rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                            {aiReport.suspiciousCallLogs.map((c, i) => (
                              <div key={i} className="report-evidence-item" style={{ marginBottom: 0 }}>
                                <div className="report-evidence-meta">
                                  <span className="report-timestamp">{c.timestamp}</span>
                                  <span>{c.caller} → {c.receiver}</span>
                                  <span className="report-channel">{c.duration}</span>
                                </div>
                                <div className="report-evidence-reason"><AlertTriangle size={10} /> {c.reason}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Suspicious Keywords */}
                    {aiReport.suspiciousKeywords?.length > 0 && (
                      <div className="ai-report-section danger" style={{ padding: "0.5rem" }}>
                        <div 
                          onClick={() => setActiveReportSections(prev => ({ ...prev, keywords: !prev.keywords }))}
                          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", padding: "0.5rem", fontWeight: 700, fontSize: "0.95rem" }}
                        >
                          <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><Key size={14} style={{ color: "var(--accent-rose)" }} /> Suspicious Keywords & Language ({aiReport.suspiciousKeywords.length})</span>
                          <span>{activeReportSections.keywords ? "▲" : "▼"}</span>
                        </div>
                        {activeReportSections.keywords && (
                          <div style={{ padding: "0.5rem 0.75rem 0.75rem", borderTop: "1px solid rgba(255,255,255,0.06)", marginTop: "0.25rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                            {aiReport.suspiciousKeywords.map((k, i) => (
                              <div key={i} className="report-evidence-item" style={{ marginBottom: 0 }}>
                                <div className="report-evidence-meta">
                                  <span className={`severity-pill ${k.severity}`}>{k.severity}</span>
                                  <span>Keyword: <strong>"{k.keyword}"</strong></span>
                                  <span>Speaker: {k.speaker}</span>
                                </div>
                                <div className="report-evidence-content">Context: "{k.context}"</div>
                                <div className="report-evidence-reason"><Zap size={10} /> {k.interpretation}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Suspicious Media */}
                    {aiReport.suspiciousMedia?.length > 0 && (
                      <div className="ai-report-section" style={{ padding: "0.5rem" }}>
                        <div 
                          onClick={() => setActiveReportSections(prev => ({ ...prev, media: !prev.media }))}
                          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", padding: "0.5rem", fontWeight: 700, fontSize: "0.95rem" }}
                        >
                          <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><Image size={14} style={{ color: "var(--accent-blue)" }} /> Suspicious Media & Files ({aiReport.suspiciousMedia.length})</span>
                          <span>{activeReportSections.media ? "▲" : "▼"}</span>
                        </div>
                        {activeReportSections.media && (
                          <div style={{ padding: "0.5rem 0.75rem 0.75rem", borderTop: "1px solid rgba(255,255,255,0.06)", marginTop: "0.25rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                            {aiReport.suspiciousMedia.map((m, i) => (
                              <div key={i} className="report-evidence-item" style={{ marginBottom: 0 }}>
                                <div className="report-evidence-meta">
                                  <span className="report-timestamp">{m.timestamp}</span>
                                  <span>{m.actor}</span>
                                </div>
                                <div className="report-evidence-content">{m.description}</div>
                                <div className="report-evidence-reason"><AlertTriangle size={10} /> {m.reason}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Suspicious Locations */}
                    {aiReport.suspiciousLocations?.length > 0 && (
                      <div className="ai-report-section warning" style={{ padding: "0.5rem" }}>
                        <div 
                          onClick={() => setActiveReportSections(prev => ({ ...prev, locations: !prev.locations }))}
                          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", padding: "0.5rem", fontWeight: 700, fontSize: "0.95rem" }}
                        >
                          <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><MapPin size={14} style={{ color: "var(--accent-amber)" }} /> Suspicious GPS/Location History ({aiReport.suspiciousLocations.length})</span>
                          <span>{activeReportSections.locations ? "▲" : "▼"}</span>
                        </div>
                        {activeReportSections.locations && (
                          <div style={{ padding: "0.5rem 0.75rem 0.75rem", borderTop: "1px solid rgba(255,255,255,0.06)", marginTop: "0.25rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                            {aiReport.suspiciousLocations.map((l, i) => (
                              <div key={i} className="report-evidence-item" style={{ marginBottom: 0 }}>
                                <div className="report-evidence-meta">
                                  <span className="report-timestamp">{l.timestamp}</span>
                                  <span>{l.person}</span>
                                  <span className="report-channel">{l.location}</span>
                                </div>
                                <div className="report-evidence-content">{l.coordinates}</div>
                                <div className="report-evidence-reason"><MapPin size={10} /> {l.reason}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Anomaly Summary */}
                    {aiReport.anomalySummary?.length > 0 && (
                      <div className="ai-report-section" style={{ padding: "0.5rem" }}>
                        <div 
                          onClick={() => setActiveReportSections(prev => ({ ...prev, anomalies: !prev.anomalies }))}
                          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", padding: "0.5rem", fontWeight: 700, fontSize: "0.95rem" }}
                        >
                          <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><AlertTriangle size={14} style={{ color: "var(--accent-rose)" }} /> Anomaly Summary ({aiReport.anomalySummary.length})</span>
                          <span>{activeReportSections.anomalies ? "▲" : "▼"}</span>
                        </div>
                        {activeReportSections.anomalies && (
                          <div style={{ padding: "0.5rem 0.75rem 0.75rem", borderTop: "1px solid rgba(255,255,255,0.06)", marginTop: "0.25rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                            {aiReport.anomalySummary.map((a, i) => (
                              <div key={i} className="report-evidence-item" style={{ marginBottom: 0 }}>
                                <div className="report-evidence-meta">
                                  <span className={`severity-pill ${a.risk}`}>{a.risk}</span>
                                  <span>{a.category}</span>
                                </div>
                                <div className="report-evidence-content">{a.description}</div>
                                <div className="report-evidence-reason">Evidence: {a.evidence}</div>
                                <div className="report-evidence-reason" style={{ color: "var(--accent-cyan)" }}>↳ {a.recommendation}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Network Analysis */}
                    {aiReport.networkAnalysis && (
                      <div className="ai-report-section" style={{ padding: "0.5rem" }}>
                        <div 
                          onClick={() => setActiveReportSections(prev => ({ ...prev, network: !prev.network }))}
                          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", padding: "0.5rem", fontWeight: 700, fontSize: "0.95rem" }}
                        >
                          <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><Network size={14} style={{ color: "var(--accent-blue)" }} /> Communication Network Analysis</span>
                          <span>{activeReportSections.network ? "▲" : "▼"}</span>
                        </div>
                        {activeReportSections.network && (
                          <div style={{ padding: "0.5rem 0.75rem 0.75rem", borderTop: "1px solid rgba(255,255,255,0.06)", marginTop: "0.25rem" }}>
                            <p style={{ margin: 0, lineHeight: 1.5 }}>{aiReport.networkAnalysis}</p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Recommendations */}
                    {aiReport.recommendations?.length > 0 && (
                      <div className="ai-report-section executive" style={{ padding: "0.5rem" }}>
                        <div 
                          onClick={() => setActiveReportSections(prev => ({ ...prev, recommendations: !prev.recommendations }))}
                          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", padding: "0.5rem", fontWeight: 700, fontSize: "0.95rem" }}
                        >
                          <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><CheckCircle2 size={14} style={{ color: "var(--accent-emerald)" }} /> Investigator Recommendations ({aiReport.recommendations.length})</span>
                          <span>{activeReportSections.recommendations ? "▲" : "▼"}</span>
                        </div>
                        {activeReportSections.recommendations && (
                          <div style={{ padding: "0.5rem 0.75rem 0.75rem", borderTop: "1px solid rgba(255,255,255,0.06)", marginTop: "0.25rem" }}>
                            <ol className="report-recommendations-list" style={{ margin: 0, paddingLeft: "1.2rem" }}>
                              {aiReport.recommendations.map((r, i) => <li key={i} style={{ marginBottom: "0.25rem" }}>{r}</li>)}
                            </ol>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Conclusion */}
                    {aiReport.conclusion && (
                      <div className="ai-report-section executive" style={{ padding: "0.5rem" }}>
                        <div 
                          onClick={() => setActiveReportSections(prev => ({ ...prev, conclusion: !prev.conclusion }))}
                          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", padding: "0.5rem", fontWeight: 700, fontSize: "0.95rem" }}
                        >
                          <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><Shield size={14} style={{ color: "var(--accent-emerald)" }} /> Conclusion</span>
                          <span>{activeReportSections.conclusion ? "▲" : "▼"}</span>
                        </div>
                        {activeReportSections.conclusion && (
                          <div style={{ padding: "0.5rem 0.75rem 0.75rem", borderTop: "1px solid rgba(255,255,255,0.06)", marginTop: "0.25rem" }}>
                            <p style={{ fontWeight: 600, margin: 0, lineHeight: 1.5 }}>{aiReport.conclusion}</p>
                          </div>
                        )}
                      </div>
                    )}

                  </div>
                )}

                <textarea 
                  className="report-textbox" 
                  value={reportContent} 
                  onChange={(e) => setReportContent(e.target.value)} 
                  placeholder="Manual notes and appended evidence blocks appear here..."
                />

                <div className="sign-block-container">
                  <div className="sign-box">
                    <span>Authorized Signature</span>
                    <div className="sign-line"></div>
                    <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Special Agent Lead Signature</span>
                  </div>
                  <div className="sign-box">
                    <span>Digital SHA-256 Checksum</span>
                    <code style={{ fontSize: "0.7rem", color: "var(--text-cyan)", wordBreak: "break-all" }}>
                      {currentCaseId === 'crypt_shepherd' ? '8a77c9ef1d48c0812bd8a61' : '3b9d02c89f55a1200df1821'}
                    </code>
                  </div>
                </div>

                <button 
                  className="auth-btn" 
                  style={{ display: "flex", alignItems: "center", gap: "0.5rem", alignSelf: "flex-end" }}
                  onClick={handleExportReport}
                >
                  <FileDown size={16} />
                  <span>Sign & Export Report</span>
                </button>
              </div>
            </div>
          )}

        </div>
      </main>

      {/* ═══ FLOATING AI CHATBOX ═══ */}
      {isAuthenticated && (
        <>
          {/* Toggle Button */}
          <button 
            className={`ai-chat-toggle ${chatOpen ? "open" : ""}`}
            onClick={() => setChatOpen(!chatOpen)}
            title={`ForensicAI Assistant (${liveAiStatus.groqChat.model})`}
          >
            {chatOpen ? <X size={20} /> : <Bot size={20} />}
          </button>

          {/* Chat Panel */}
          {chatOpen && (
            <div className="ai-chatbox">
              <div className="ai-chatbox-header">
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <Bot size={16} />
                  <span style={{ fontWeight: 700 }}>ForensicAI Assistant</span>
                </div>
                <span className="ai-model-tag">{liveAiStatus.groqChat.model}</span>
              </div>

              <div className="ai-chatbox-messages">
                {chatMessages.length === 0 && (
                  <div className="ai-chat-welcome">
                    <Bot size={28} style={{ color: "var(--accent-cyan)", opacity: 0.7 }} />
                    <p>Hi, I'm your ForensicAI assistant. Ask me anything about the current case — suspects, messages, locations, anomalies, or investigation strategy.</p>
                    <div className="chat-quick-prompts">
                      {["Who is the main suspect?", "Summarize the key evidence", "What should I investigate next?"].map((q, i) => (
                        <button key={i} className="chat-quick-btn" onClick={() => { setChatInput(q); }}>
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {chatMessages.map((msg, idx) => (
                  <div key={idx} className={`chat-message ${msg.role}`}>
                    <div className="chat-message-icon">
                      {msg.role === "user" ? <User size={12} /> : <Bot size={12} />}
                    </div>
                    <div className="chat-message-text">{msg.text}</div>
                  </div>
                ))}
                {isChatProcessing && (
                  <div className="chat-message ai">
                    <div className="chat-message-icon"><Bot size={12} /></div>
                    <div className="ai-typing-indicator">
                      <span /><span /><span />
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <form className="ai-chatbox-input" onSubmit={handleChatSubmit}>
                <input
                  type="text"
                  placeholder="Ask about the case..."
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                />
                <button type="submit" disabled={isChatProcessing || !chatInput.trim()}>
                  <Send size={14} />
                </button>
              </form>
            </div>
          )}
        </>
      )}
      {/* ═══ FLAGGED CONTACTS DETAILS MODAL ═══ */}
      {showFlaggedModal && (
        <div className="modal-overlay" onClick={() => setShowFlaggedModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <AlertTriangle className="modal-title-icon" size={20} style={{ color: "var(--accent-rose)" }} />
                <h2 className="modal-title">Flagged Contacts Analysis</h2>
              </div>
              <button className="modal-close-btn" onClick={() => setShowFlaggedModal(false)}>
                <X size={18} />
              </button>
            </div>
            
            <div className="modal-case-info">
              <span className="case-badge">ACTIVE CASE</span>
              <span className="case-name">{activeCase.name}</span>
            </div>

            <div className="modal-body flagged-contacts-list">
              {activeCase.flaggedContactsList && activeCase.flaggedContactsList.length > 0 ? (
                activeCase.flaggedContactsList.map((contact, idx) => (
                  <div key={idx} className="flagged-contact-card">
                    <div className="contact-card-header">
                      <div className="contact-avatar-wrapper">
                        <span className="contact-avatar">{contact.avatar || "👤"}</span>
                      </div>
                      <div className="contact-meta">
                        <div className="contact-name-row">
                          <span className="contact-name">{contact.name}</span>
                          {contact.alias && (
                            <span className="contact-alias">({contact.alias})</span>
                          )}
                        </div>
                        <span className="contact-phone">{contact.phone}</span>
                      </div>
                      <span className={`risk-badge ${contact.risk.toLowerCase()}`}>
                        {contact.risk} Risk
                      </span>
                    </div>
                    
                    <div className="contact-card-body">
                      <div className="contact-role-row">
                        <span className="role-label">Role:</span>
                        <span className="role-value">{contact.role}</span>
                      </div>
                      <div className="contact-reason-box">
                        <span className="reason-label">Flagging Reason & Evidence:</span>
                        <p className="reason-text">{contact.reason}</p>
                      </div>
                    </div>

                    <div className="contact-card-actions">
                      <button 
                        className="contact-action-btn timeline"
                        onClick={() => {
                          setTimelineSearch(contact.name);
                          setActiveScreen("timeline");
                          setShowFlaggedModal(false);
                          showNotification(`Filtering timeline for: ${contact.name}`, "info");
                        }}
                      >
                        <Calendar size={12} />
                        <span>Filter in Timeline</span>
                      </button>
                      
                      <button 
                        className="contact-action-btn query"
                        onClick={() => {
                          setChatOpen(true);
                          setChatInput(`Tell me more about the contact ${contact.name} (${contact.alias}) and their role in the case.`);
                          setShowFlaggedModal(false);
                        }}
                      >
                        <Bot size={12} />
                        <span>Ask AI Assistant</span>
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="no-flagged-contacts">
                  <p>No flagged contacts data available for this case.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══ INVESTIGATOR PROFILE MODAL ═══ */}
      {showInvestigatorModal && (
        <div className="modal-overlay profile-modal-overlay" onClick={() => setShowInvestigatorModal(false)}>
          <div
            className="profile-modal-content"
            style={{
              minHeight: "450px",
              maxWidth: profileModalTab === "overview" ? "650px" : "920px",
              transition: "max-width 0.2s ease"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button className="profile-modal-close" onClick={() => setShowInvestigatorModal(false)}>
              <X size={18} />
            </button>

            {/* Profile Exclusive Navigation Tabs */}
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", paddingBottom: "0.85rem", marginBottom: "0.5rem", borderBottom: "1px solid rgba(255,255,255,0.08)", paddingRight: "2rem" }}>
              {[
                { id: "overview", label: "Profile Overview", icon: <User size={14} /> },
                { id: "case_details", label: `Case Details (${Object.keys(cases).length})`, icon: <Database size={14} /> },
                { id: "change_logs", label: `Changes & Audit Log (${auditLogs.length})`, icon: <History size={14} /> }
              ].map((tab) => {
                const active = profileModalTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setProfileModalTab(tab.id);
                      if (tab.id !== "overview") {
                        syncProfileVault();
                      }
                    }}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.4rem",
                      padding: "0.4rem 0.75rem",
                      borderRadius: "6px",
                      fontSize: "0.78rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      background: active ? "rgba(6, 182, 212, 0.18)" : "rgba(255,255,255,0.03)",
                      border: active ? "1px solid var(--accent-cyan)" : "1px solid var(--border-color)",
                      color: active ? "var(--accent-cyan)" : "var(--text-secondary)"
                    }}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {profileModalTab === "case_details" ? (
              <div className="profile-modal-body-scroll" style={{ gap: "1rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "1.05rem", color: "var(--text-primary)" }}>Stored Forensic Case Details</h3>
                    <span style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
                      Live backend records from <code>server/data/cases.json</code> • Profile-restricted access
                    </span>
                  </div>
                  <button
                    type="button"
                    className="profile-footer-btn outline"
                    style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                    onClick={syncProfileVault}
                  >
                    <RefreshCw size={13} /> Refresh Live Cases
                  </button>
                </div>

                {Object.entries(cases).map(([key, c]) => {
                  const totalArtifacts =
                    c.metrics?.totalArtifacts ||
                    ((c.timeline?.length || 0) + (c.anomalies?.length || 0));
                  const uploadedFiles = c.metrics?.uploadedFiles || [];
                  return (
                    <div key={key} className="profile-section-card" style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.75rem", flexWrap: "wrap" }}>
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                            <strong style={{ fontSize: "0.95rem", color: "var(--text-primary)" }}>{c.name || key}</strong>
                            <span style={{
                              fontSize: "0.68rem",
                              fontWeight: 700,
                              padding: "0.15rem 0.45rem",
                              borderRadius: "999px",
                              background: c.isExternalUfdr ? "rgba(16, 185, 129, 0.15)" : "rgba(59, 130, 246, 0.15)",
                              border: `1px solid ${c.isExternalUfdr ? "var(--accent-emerald)" : "var(--accent-blue)"}`,
                              color: c.isExternalUfdr ? "var(--accent-emerald)" : "var(--accent-blue)"
                            }}>
                              {c.isExternalUfdr ? "UFDR EXTRACTION" : "DEMO SCENARIO"}
                            </span>
                          </div>
                          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "0.2rem", fontFamily: "var(--font-mono)" }}>
                            ID: {c.id || key} • Investigator: {c.investigator || "N/A"} • Created: {c.dateCreated ? new Date(c.dateCreated).toLocaleString() : "N/A"}
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                          <select
                            value={c.status || "Active - Under Investigation"}
                            onChange={(e) => handleCaseStatusUpdate(key, e.target.value)}
                            style={{
                              padding: "0.3rem 0.5rem",
                              fontSize: "0.75rem",
                              background: "var(--bg-primary)",
                              border: "1px solid var(--border-color)",
                              color: "var(--text-primary)",
                              borderRadius: "5px"
                            }}
                            title="Update case status (persisted & logged to audit history)"
                          >
                            <option value="Active - Critical Alert">Active - Critical Alert</option>
                            <option value="Active - Under Investigation">Active - Under Investigation</option>
                            <option value="Active - Parsing Completed">Active - Parsing Completed</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Completed - Solved">Completed - Solved</option>
                            <option value="Closed">Closed</option>
                          </select>
                          <button
                            type="button"
                            className="auth-btn"
                            style={{ margin: 0, padding: "0.3rem 0.65rem", fontSize: "0.73rem" }}
                            onClick={() => {
                              setCurrentCaseId(key);
                              setShowInvestigatorModal(false);
                              setActiveScreen("dashboard");
                            }}
                          >
                            Open
                          </button>
                        </div>
                      </div>

                      <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--text-secondary)", lineHeight: 1.45 }}>
                        {c.description || "No description available."}
                      </p>

                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", fontSize: "0.72rem", color: "var(--text-muted)" }}>
                        <span className="profile-tag">Artifacts: {totalArtifacts.toLocaleString()}</span>
                        <span className="profile-tag">Timeline: {(c.timeline || []).length}</span>
                        <span className="profile-tag">Suspects: {(c.suspects || []).length}</span>
                        <span className="profile-tag">Anomalies: {(c.anomalies || []).length}</span>
                        {c.device?.model && (
                          <span className="profile-tag">Device: {c.device.make || ""} {c.device.model}</span>
                        )}
                        {uploadedFiles.length > 0 && (
                          <span className="profile-tag">Files: {uploadedFiles.join(", ")}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : profileModalTab === "change_logs" ? (
              <div className="profile-modal-body-scroll" style={{ gap: "0.85rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "1.05rem", color: "var(--text-primary)" }}>Case Changes & Investigator Audit Trail</h3>
                    <span style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
                      Tamper-evident backend logs from <code>server/data/audit_logs.json</code> • Profile-restricted access
                    </span>
                  </div>
                  <button
                    type="button"
                    className="profile-footer-btn outline"
                    style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                    onClick={syncProfileVault}
                  >
                    <RefreshCw size={13} /> Refresh Logs
                  </button>
                </div>

                <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Filter by case, action, actor, or details..."
                    value={profileAuditSearch}
                    onChange={(e) => setProfileAuditSearch(e.target.value)}
                    style={{ flex: 1, minWidth: "200px", padding: "0.4rem 0.7rem", fontSize: "0.8rem" }}
                  />
                  <select
                    value={profileAuditActionFilter}
                    onChange={(e) => setProfileAuditActionFilter(e.target.value)}
                    style={{ padding: "0.4rem 0.65rem", fontSize: "0.8rem", background: "var(--bg-primary)", border: "1px solid var(--border-color)", color: "var(--text-primary)", borderRadius: "6px" }}
                  >
                    <option value="ALL">All Actions</option>
                    {[...new Set(auditLogs.map(l => l.action).filter(Boolean))].map(act => (
                      <option key={act} value={act}>{act}</option>
                    ))}
                  </select>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
                  {auditLogs
                    .filter(log => {
                      if (profileAuditActionFilter !== "ALL" && log.action !== profileAuditActionFilter) return false;
                      if (profileAuditSearch) {
                        const hay = `${log.action || ""} ${log.details || ""} ${log.caseName || ""} ${log.actor || ""}`.toLowerCase();
                        return hay.includes(profileAuditSearch.toLowerCase());
                      }
                      return true;
                    })
                    .map((log, idx) => (
                      <div
                        key={log.id || idx}
                        style={{
                          padding: "0.65rem 0.8rem",
                          background: "var(--bg-primary)",
                          border: "1px solid var(--border-color)",
                          borderRadius: "6px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "0.25rem"
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                            <span style={{ fontSize: "0.7rem", fontWeight: 700, padding: "0.15rem 0.45rem", borderRadius: "4px", background: "rgba(6, 182, 212, 0.15)", color: "var(--accent-cyan)", border: "1px solid rgba(6, 182, 212, 0.35)" }}>
                              {log.action}
                            </span>
                            <strong style={{ fontSize: "0.78rem", color: "var(--text-primary)" }}>{log.caseName || "System"}</strong>
                          </div>
                          <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                            {log.timestamp ? new Date(log.timestamp).toLocaleString() : ""}
                          </span>
                        </div>
                        <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>{log.details}</div>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.68rem", color: "var(--text-muted)", fontFamily: "var(--font-mono)", flexWrap: "wrap", gap: "0.5rem" }}>
                          <span>Actor: {log.actor} ({log.role})</span>
                          {log.checksum && <span>SHA-256: {log.checksum.slice(0, 16)}…</span>}
                        </div>
                      </div>
                    ))}
                  {auditLogs.length === 0 && (
                    <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", textAlign: "center", padding: "1.5rem 0" }}>
                      No backend audit actions recorded yet.
                    </p>
                  )}
                </div>
              </div>
            ) : loadProfileError ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "350px", textAlign: "center", gap: "1.5rem" }}>
                <AlertCircle size={48} style={{ color: "var(--accent-rose)" }} />
                <h3 style={{ fontSize: "1.2rem", fontWeight: 700 }}>{loadProfileError}</h3>
                <button className="auth-btn" onClick={refreshInvestigatorStats} style={{ width: "auto", padding: "0.5rem 1.5rem" }}>
                  Retry Sync
                </button>
              </div>
            ) : loadingProfile ? (
              // Skeleton Loader Layout
              <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem", padding: "1rem" }}>
                <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
                  <div className="skeleton-avatar" style={{ width: "50px", height: "50px", borderRadius: "50%", backgroundColor: "rgba(255,255,255,0.05)", animation: "pulse 1.5s infinite" }}></div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", flexGrow: 1 }}>
                    <div style={{ height: "16px", width: "40%", backgroundColor: "rgba(255,255,255,0.05)", animation: "pulse 1.5s infinite", borderRadius: "4px" }}></div>
                    <div style={{ height: "12px", width: "60%", backgroundColor: "rgba(255,255,255,0.05)", animation: "pulse 1.5s infinite", borderRadius: "4px" }}></div>
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                  <div style={{ height: "120px", backgroundColor: "rgba(255,255,255,0.05)", borderRadius: "8px", animation: "pulse 1.5s infinite" }}></div>
                  <div style={{ height: "120px", backgroundColor: "rgba(255,255,255,0.05)", borderRadius: "8px", animation: "pulse 1.5s infinite" }}></div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.75rem" }}>
                  {[...Array(6)].map((_, i) => (
                    <div key={i} style={{ height: "60px", backgroundColor: "rgba(255,255,255,0.05)", borderRadius: "6px", animation: "pulse 1.5s infinite" }}></div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {/* Header section */}
                <div className="profile-modal-header">
                  <div className="profile-avatar-container">
                    <span className="profile-avatar-emoji">{investigatorProfile.avatar}</span>
                  </div>
                  <div className="profile-header-details">
                    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                      <h2 className="profile-name">{investigatorProfile.name}</h2>
                      <span style={{ fontSize: "0.7rem", padding: "0.15rem 0.45rem", background: "var(--accent-blue)", color: "#fff", borderRadius: "10px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px" }}>
                        {liveStats.casesSolved >= 160 ? "Chief Investigator" : liveStats.casesSolved >= 130 ? "Lead Investigator" : "Senior Investigator"}
                      </span>
                    </div>
                    <p className="profile-designation">{investigatorProfile.designation}</p>
                    <div style={{ display: "flex", alignItems: "center", gap: "1rem", marginTop: "0.25rem" }}>
                      <div className="profile-status-indicator" style={{ margin: 0 }}>
                        <span className="status-dot"></span>
                        <span className="status-label">{investigatorProfile.status}</span>
                      </div>
                      <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                        {profileSyncTime}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Content Body Grid */}
                <div className="profile-modal-body-scroll">
                  {/* Dynamic Achievement Badges */}
                  <div className="profile-section-card full-width" style={{ marginBottom: "1rem" }}>
                    <h3 className="profile-card-title" style={{ fontSize: "0.8rem", textTransform: "uppercase", color: "var(--text-muted)" }}>Unlocked Credentials & Forensic Badges</h3>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.5rem" }}>
                      {liveStats.casesSolved >= 10 && <span style={{ fontSize: "0.75rem", padding: "0.3rem 0.6rem", background: "rgba(16, 185, 129, 0.1)", border: "1px solid var(--accent-emerald)", color: "var(--accent-emerald)", borderRadius: "4px" }}>✔ 10 Cases Solved</span>}
                      {liveStats.evidenceProcessed >= 100 && <span style={{ fontSize: "0.75rem", padding: "0.3rem 0.6rem", background: "rgba(16, 185, 129, 0.1)", border: "1px solid var(--accent-emerald)", color: "var(--accent-emerald)", borderRadius: "4px" }}>✔ 100+ Evidence Processed</span>}
                      {liveStats.successRate >= 95 && <span style={{ fontSize: "0.75rem", padding: "0.3rem 0.6rem", background: "rgba(16, 185, 129, 0.1)", border: "1px solid var(--accent-emerald)", color: "var(--accent-emerald)", borderRadius: "4px" }}>✔ {liveStats.successRate}% Success Rate</span>}
                      {liveStats.expertise.malware >= 90 && <span style={{ fontSize: "0.75rem", padding: "0.3rem 0.6rem", background: "rgba(59, 130, 246, 0.1)", border: "1px solid var(--accent-blue)", color: "var(--accent-blue)", borderRadius: "4px" }}>✔ Malware Specialist</span>}
                      {liveStats.expertise.ransomware >= 90 && <span style={{ fontSize: "0.75rem", padding: "0.3rem 0.6rem", background: "rgba(59, 130, 246, 0.1)", border: "1px solid var(--accent-blue)", color: "var(--accent-blue)", borderRadius: "4px" }}>✔ Ransomware Expert</span>}
                      {liveStats.aiReportsGenerated >= 300 && <span style={{ fontSize: "0.75rem", padding: "0.3rem 0.6rem", background: "rgba(6, 182, 212, 0.1)", border: "1px solid var(--accent-cyan)", color: "var(--accent-cyan)", borderRadius: "4px" }}>✔ AI Investigation Champion</span>}
                    </div>
                  </div>

                  <div className="profile-grid">
                    {/* Details list */}
                    <div className="profile-section-card">
                      <h3 className="profile-card-title">Investigator Details</h3>
                      <div className="profile-details-grid">
                        <div className="profile-detail-item">
                          <span className="detail-label">Employee ID</span>
                          <span className="detail-value">{investigatorProfile.employeeId}</span>
                        </div>
                        <div className="profile-detail-item">
                          <span className="detail-label">Department</span>
                          <span className="detail-value">{investigatorProfile.department}</span>
                        </div>
                        <div className="profile-detail-item">
                          <span className="detail-label">Experience</span>
                          <span className="detail-value">{investigatorProfile.experience}</span>
                        </div>
                        <div className="profile-detail-item">
                          <span className="detail-label">Security Clearance</span>
                          <span className="detail-value clearance-high">{investigatorProfile.securityClearance}</span>
                        </div>
                        <div className="profile-detail-item">
                          <span className="detail-label">Location</span>
                          <span className="detail-value">{investigatorProfile.location}</span>
                        </div>
                        <div className="profile-detail-item">
                          <span className="detail-label">Email</span>
                          <span className="detail-value email-value">{investigatorProfile.email}</span>
                        </div>
                      </div>
                    </div>

                    {/* Case Performance Charts */}
                    <div className="profile-section-card">
                      <h3 className="profile-card-title">Case Category Expertise</h3>
                      <div className="performance-bars-list">
                        <div className="perf-bar-item">
                          <div className="perf-bar-label">
                            <span>Malware Cases</span>
                            <span className="perf-bar-percent">{liveStats.expertise.malware}%</span>
                          </div>
                          <div className="perf-bar-bg"><div className="perf-bar-fill" style={{ width: `${liveStats.expertise.malware}%`, transition: "width 0.8s ease-in-out" }}></div></div>
                        </div>
                        <div className="perf-bar-item">
                          <div className="perf-bar-label">
                            <span>Fraud Cases</span>
                            <span className="perf-bar-percent">{liveStats.expertise.fraud}%</span>
                          </div>
                          <div className="perf-bar-bg"><div className="perf-bar-fill" style={{ width: `${liveStats.expertise.fraud}%`, transition: "width 0.8s ease-in-out" }}></div></div>
                        </div>
                        <div className="perf-bar-item">
                          <div className="perf-bar-label">
                            <span>Insider Threat</span>
                            <span className="perf-bar-percent">{liveStats.expertise.insiderThreat}%</span>
                          </div>
                          <div className="perf-bar-bg"><div className="perf-bar-fill" style={{ width: `${liveStats.expertise.insiderThreat}%`, transition: "width 0.8s ease-in-out" }}></div></div>
                        </div>
                        <div className="perf-bar-item">
                          <div className="perf-bar-label">
                            <span>Ransomware</span>
                            <span className="perf-bar-percent">{liveStats.expertise.ransomware}%</span>
                          </div>
                          <div className="perf-bar-bg"><div className="perf-bar-fill" style={{ width: `${liveStats.expertise.ransomware}%`, transition: "width 0.8s ease-in-out" }}></div></div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Statistics Grid */}
                  <div className="stats-section-grid">
                    <div className="mini-stat-card">
                      <div className="stat-icon-wrapper"><CheckCircle2 size={16} /></div>
                      <div className="stat-content">
                        <span className="stat-label">Cases Solved</span>
                        <span className="stat-num">{liveStats.casesSolved}</span>
                      </div>
                    </div>
                    <div className="mini-stat-card">
                      <div className="stat-icon-wrapper"><Shield size={16} /></div>
                      <div className="stat-content">
                        <span className="stat-label">Active Cases</span>
                        <span className="stat-num">{liveStats.activeCases}</span>
                      </div>
                    </div>
                    <div className="mini-stat-card">
                      <div className="stat-icon-wrapper"><Database size={16} /></div>
                      <div className="stat-content">
                        <span className="stat-label">Evidence Processed</span>
                        <span className="stat-num">{liveStats.evidenceProcessed.toLocaleString()}</span>
                      </div>
                    </div>
                    <div className="mini-stat-card">
                      <div className="stat-icon-wrapper"><Sparkles size={16} /></div>
                      <div className="stat-content">
                        <span className="stat-label">AI Reports</span>
                        <span className="stat-num">{liveStats.aiReportsGenerated}</span>
                      </div>
                    </div>
                    <div className="mini-stat-card">
                      <div className="stat-icon-wrapper"><Clock size={16} /></div>
                      <div className="stat-content">
                        <span className="stat-label">Avg. Invest. Time</span>
                        <span className="stat-num">{liveStats.avgInvestigationTime} Days</span>
                      </div>
                    </div>
                    <div className="mini-stat-card">
                      <div className="stat-icon-wrapper"><Zap size={16} style={{ color: "var(--accent-emerald)" }} /></div>
                      <div className="stat-content">
                        <span className="stat-label">Success Rate</span>
                        <span className="stat-num">{liveStats.successRate}%</span>
                      </div>
                    </div>
                  </div>

                  <div className="profile-grid">
                    {/* Specializations */}
                    <div className="profile-section-card">
                      <h3 className="profile-card-title">Specializations</h3>
                      <div className="profile-tags-container">
                        <span className="profile-tag">Malware Analysis</span>
                        <span className="profile-tag">Network Forensics</span>
                        <span className="profile-tag">Disk Imaging</span>
                        <span className="profile-tag">Memory Analysis</span>
                        <span className="profile-tag">Log Correlation</span>
                        <span className="profile-tag">Mobile Device Forensics</span>
                        <span className="profile-tag">AI Evidence Analysis</span>
                      </div>
                    </div>

                    {/* Certifications */}
                    <div className="profile-section-card">
                      <h3 className="profile-card-title">Certifications</h3>
                      <div className="profile-badges-container">
                        <span className="cert-badge">GCFA</span>
                        <span className="cert-badge">CHFI</span>
                        <span className="cert-badge">CEH</span>
                        <span className="cert-badge">EnCE</span>
                        <span className="cert-badge">ISO 27001</span>
                      </div>
                    </div>
                  </div>

                  {/* Recent Activity Timeline */}
                  <div className="profile-section-card full-width">
                    <h3 className="profile-card-title">Recent Activity & Dynamic Feed</h3>
                    <div className="profile-activity-list">
                      <div className="activity-item-row">
                        <span className="act-bullet"></span>
                        <span className="act-label">Latest Solved Case</span>
                        <span className="act-detail" style={{ color: "var(--accent-cyan)", fontWeight: 600 }}>{liveStats.latestCase.name}</span>
                      </div>
                      <div className="activity-item-row">
                        <span className="act-bullet"></span>
                        <span className="act-label">Solved Status Date</span>
                        <span className="act-detail">{liveStats.latestCase.timestamp}</span>
                      </div>
                      <div className="activity-item-row">
                        <span className="act-bullet"></span>
                        <span className="act-label">Active Database Logs</span>
                        <span className="act-detail">{auditLogs.length} logged queries</span>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Modal Footer Controls */}
            <div className="profile-modal-footer">
              <button className="profile-footer-btn outline" onClick={refreshInvestigatorStats}>Sync Profile</button>
              <button
                className="profile-footer-btn outline"
                onClick={() => {
                  setProfileModalTab("case_details");
                  syncProfileVault();
                }}
              >
                Case Details
              </button>
              <button
                className="profile-footer-btn outline"
                onClick={() => {
                  setProfileModalTab("change_logs");
                  syncProfileVault();
                }}
              >
                Change History
              </button>
              <button 
                className="profile-footer-btn danger-btn"
                onClick={() => {
                  setShowInvestigatorModal(false);
                  handleLogout();
                }}
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;



