/**
 * ForensicAI — UFDR Parser & Ingestion Pipeline Orchestrator
 * 
 * Implements ForensicExtractorInterface. Coordinates:
 * 1. Extraction (validates ZIP & extracts XML/JSON/DBs)
 * 2. Normalization (maps raw artifacts to canonical ForensicCase)
 * 3. Entity Correlation (derives suspects & identities)
 * 4. Timeline Construction (unifies chronologically sorted events)
 * 5. Network Graph Generation (D3 nodes & interaction weights)
 * 6. Anomaly Detection (transparent rule-based detection)
 * 7. Metrics Calculation (dynamic statistics)
 */

import { ForensicExtractorInterface } from "./forensicExtractorInterface.js";
import { UfdrExtractor } from "./ufdrExtractor.js";
import { UfdrNormalizer } from "./ufdrNormalizer.js";
import { buildUnifiedTimeline } from "./timelineBuilder.js";
import { correlateEntities } from "./entityCorrelator.js";
import { buildCommunicationGraph } from "./graphBuilder.js";
import { detectForensicAnomalies } from "./anomalyDetector.js";
import { calculateForensicMetrics } from "./metricsCalculator.js";

/**
 * Generate intelligent dynamic query presets based on actual case artifacts
 * @param {import('./ufdrTypes').ForensicCase} forensicCase
 * @returns {Array<{query: string, label: string}>}
 */
export function generateDynamicPresets(forensicCase) {
  const presets = [];
  const suspects = forensicCase.suspects || [];
  const primarySuspect = suspects[0]?.name;
  const secondarySuspect = suspects[1]?.name;

  if (primarySuspect && secondarySuspect) {
    presets.push({
      label: `Communications between ${primarySuspect} & ${secondarySuspect}`,
      query: `Find all communications and calls between ${primarySuspect} and ${secondarySuspect}.`
    });
  } else if (primarySuspect) {
    presets.push({
      label: `Activity involving ${primarySuspect}`,
      query: `Show all messages, calls, and location records involving ${primarySuspect}.`
    });
  }

  if ((forensicCase.deletedArtifacts || []).length > 0) {
    presets.push({
      label: "Recovered Deleted Evidence",
      query: "Analyze all recovered deleted messages, calls, and database artifacts for anti-forensic activity."
    });
  }

  if ((forensicCase.locations || []).length > 0) {
    presets.push({
      label: "GPS Movement & Waypoints",
      query: "Summarize the suspect's geographic movements and key locations visited."
    });
  }

  if ((forensicCase.anomalies || []).length > 0) {
    presets.push({
      label: "Forensic Anomalies & Irregularities",
      query: "Detail all detected forensic anomalies and temporal communication bursts."
    });
  }

  presets.push({
    label: "Executive Incident Timeline",
    query: "Provide a chronological executive summary of all critical events identified in this extraction."
  });

  return presets.slice(0, 5);
}

/**
 * Main UFDR Parser Implementation
 */
export class UfdrParser extends ForensicExtractorInterface {
  constructor() {
    super();
    this.extractor = new UfdrExtractor();
    this.normalizer = new UfdrNormalizer();
  }

  /**
   * Determine if the file is a valid UFDR container
   * @param {File|Blob|ArrayBuffer} fileInput
   * @param {string} [fileName]
   * @returns {Promise<boolean>}
   */
  async canParse(fileInput, fileName = "") {
    return await this.extractor.canParse(fileInput, fileName);
  }

  /**
   * Complete end-to-end parse and normalization of UFDR file
   * @param {File|Blob|ArrayBuffer} fileInput
   * @param {Object} options
   * @param {Function} [options.onProgress]
   * @param {string} [options.fileName]
   * @returns {Promise<import('./ufdrTypes').ForensicCase>}
   */
  async extract(fileInput, options = {}) {
    const startTime = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const onProgress = options.onProgress || (() => {});
    const fileName = options.fileName || fileInput?.name || "CASE_EVIDENCE.ufdr";

    // 1. Extract raw artifacts from container
    onProgress(10, "Validating container signature...", `Inspecting binary header of ${fileName}`);
    const rawOutput = await this.extractor.extractRaw(fileInput, {
      onProgress,
      fileName
    });

    // 2. Normalize into canonical model
    onProgress(60, "Normalizing forensic records...", "Mapping artifact schemas to canonical model");
    const normalizedCase = this.normalizer.normalize(rawOutput, fileName);

    // 3. Dynamic Suspect / Entity Discovery
    onProgress(75, "Correlating entities...", "Resolving contacts, communicators & phone numbers");
    normalizedCase.suspects = correlateEntities(normalizedCase);

    // 4. Construct Unified Timeline
    onProgress(82, "Building unified timeline...", "Sorting multi-channel event timeline");
    normalizedCase.timeline = buildUnifiedTimeline(normalizedCase);

    // 5. Construct Communication Network Graph
    onProgress(88, "Building network graph...", "Calculating interaction frequencies and node weights");
    normalizedCase.graph = buildCommunicationGraph(normalizedCase);

    // 6. Detect Rule-Based Anomalies
    onProgress(93, "Detecting forensic anomalies...", "Scanning communication bursts, deletions & temporal patterns");
    normalizedCase.anomalies = detectForensicAnomalies(normalizedCase);

    // 7. Calculate Forensic Metrics
    onProgress(97, "Calculating forensic metrics...", "Compiling statistical health metrics");
    const endTime = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const elapsedSeconds = ((endTime - startTime) / 1000).toFixed(2);
    normalizedCase.metrics = calculateForensicMetrics(normalizedCase, elapsedSeconds);

    // 8. Generate Case Presets for AI Engine
    normalizedCase.presets = generateDynamicPresets(normalizedCase);

    onProgress(100, "UFDR PARSED SUCCESSFULLY", `Extracted ${normalizedCase.metrics.totalArtifacts} artifacts in ${elapsedSeconds}s`);

    return normalizedCase;
  }
}

/**
 * Convenience export for direct invocation
 */
export async function parseUfdrFile(fileInput, options = {}) {
  const parser = new UfdrParser();
  return await parser.extract(fileInput, options);
}
