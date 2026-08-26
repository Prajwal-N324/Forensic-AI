/**
 * ForensicAI — UFDR Ingestion & Normalization Unit Tests
 */

import { describe, it, expect, beforeAll } from "vitest";
import fs from "fs";
import { Buffer } from "node:buffer";
import JSZip from "jszip";
import { parseUfdrFile } from "./ufdrParser";
import { validateZipSignature } from "./ufdrExtractor";
import { generateSyntheticUfdr } from "../../../fixtures/generate_ufdr_fixture";

describe("UFDR Native Extraction & Canonical Normalization Pipeline", () => {
  let fixturePath;
  let fixtureBuffer;

  beforeAll(async () => {
    fixturePath = await generateSyntheticUfdr();
    fixtureBuffer = fs.readFileSync(fixturePath);
  });

  it("should validate binary ZIP headers correctly", () => {
    expect(validateZipSignature(fixtureBuffer)).toBe(true);
    expect(validateZipSignature(new Uint8Array([0x50, 0x4B, 0x03, 0x04]))).toBe(true);
    expect(validateZipSignature(new Uint8Array([0x7B, 0x22, 0x69, 0x64]))).toBe(false); // '{"id'
    expect(validateZipSignature(null)).toBe(false);
  });

  it("should parse a genuine external .ufdr binary container and extract all forensic artifacts", async () => {
    const progressLogs = [];
    const parsedCase = await parseUfdrFile(fixtureBuffer, {
      fileName: "Operation_CyberShadow.ufdr",
      onProgress: (pct, msg, sub) => {
        progressLogs.push({ pct, msg, sub });
      }
    });

    // 1. Core Case & Device Metadata
    expect(parsedCase.id).toBe("CASE_2026_UFDR_DEMO");
    expect(parsedCase.name).toBe("Operation CyberShadow Mobile Extraction");
    expect(parsedCase.isExternalUfdr).toBe(true);
    expect(parsedCase.device.make).toBe("Apple");
    expect(parsedCase.device.model).toBe("iPhone 15 Pro Max");
    expect(parsedCase.device.os).toBe("iOS");
    expect(parsedCase.device.imei).toBe("359123456789012");
    expect(parsedCase.extraction.tool).toBe("Cellebrite UFED Physical Analyzer");

    // 2. Extracted Contacts
    expect(parsedCase.contacts.length).toBe(3);
    const victor = parsedCase.contacts.find(c => c.name.includes("Victor Vance"));
    expect(victor).toBeDefined();
    expect(victor.phoneNumbers).toContain("+14155550188");
    expect(victor.emailAddresses).toContain("victor.vance@shadowmail.io");
    expect(victor.provenance.sourceTable).toBe("contacts");

    // 3. Extracted Calls
    expect(parsedCase.calls.length).toBe(3);
    const deletedCall = parsedCase.calls.find(c => c.deleted);
    expect(deletedCall).toBeDefined();
    expect(deletedCall.callType).toBe("WhatsApp Audio");

    // 4. Extracted Messages (SMS, Signal, WhatsApp, Telegram)
    expect(parsedCase.messages.length).toBe(4);
    const signalMsg = parsedCase.messages.find(m => m.sourceApp === "Signal");
    expect(signalMsg).toBeDefined();
    expect(signalMsg.body).toContain("BTC address verified");
    const deletedMsg = parsedCase.messages.find(m => m.deleted);
    expect(deletedMsg).toBeDefined();
    expect(deletedMsg.sourceApp).toBe("Telegram");

    // 5. Extracted Locations
    expect(parsedCase.locations.length).toBe(2);
    expect(parsedCase.locations[0].latitude).toBeCloseTo(37.7749, 3);
    expect(parsedCase.locations[0].address).toContain("Market Street");

    // 6. Extracted Browser History
    expect(parsedCase.browserHistory.length).toBe(2);
    expect(parsedCase.browserHistory[0].url).toContain("blockchain.info");

    // 7. Extracted Applications
    expect(parsedCase.applications.length).toBe(4);
    expect(parsedCase.applications.some(a => a.name === "Signal")).toBe(true);

    // 8. System Events
    expect(parsedCase.systemEvents.length).toBe(2);
    expect(parsedCase.systemEvents.some(e => e.eventType === "AIRPLANE_MODE_ON")).toBe(true);
    expect(parsedCase.systemEvents.some(e => e.eventType === "SIM_CHANGE")).toBe(true);

    // 9. Recovered / Deleted Artifacts
    expect(parsedCase.deletedArtifacts.length).toBeGreaterThanOrEqual(2);

    // 10. Dynamic Suspects Derivation
    expect(parsedCase.suspects.length).toBeGreaterThanOrEqual(3);
    expect(parsedCase.suspects.some(s => s.name.includes("Victor Vance"))).toBe(true);

    // 11. Unified Timeline
    expect(parsedCase.timeline.length).toBeGreaterThanOrEqual(10);
    // Verify chronological ordering
    for (let i = 0; i < parsedCase.timeline.length - 1; i++) {
      const t1 = new Date(parsedCase.timeline[i].timestamp).getTime();
      const t2 = new Date(parsedCase.timeline[i + 1].timestamp).getTime();
      expect(t1).toBeLessThanOrEqual(t2);
    }

    // 12. Dynamic Communication Graph
    expect(parsedCase.graph.nodes.length).toBeGreaterThan(0);
    expect(parsedCase.graph.links.length).toBeGreaterThan(0);

    // 13. Rule-Based Anomalies
    expect(parsedCase.anomalies.length).toBeGreaterThan(0);
    expect(parsedCase.anomalies.some(a => a.category.includes("Anti-Forensics") || a.description.includes("recovered"))).toBe(true);
    expect(parsedCase.anomalies.some(a => a.category.includes("Temporal") || a.category.includes("Keyword"))).toBe(true);

    // 14. Metrics
    expect(parsedCase.metrics.totalMessages).toBe(4);
    expect(parsedCase.metrics.totalCalls).toBe(3);
    expect(parsedCase.metrics.totalLocations).toBe(2);
    expect(parsedCase.metrics.totalApplications).toBe(4);
    expect(parsedCase.metrics.totalDeletedArtifacts).toBeGreaterThanOrEqual(2);

    // 15. Progress callbacks fired to 100%
    expect(progressLogs.length).toBeGreaterThan(4);
    expect(progressLogs[progressLogs.length - 1].pct).toBe(100);
  });

  it("should reject non-UFDR / plain JSON files with a clear error", async () => {
    const fakeJsonBuffer = Buffer.from(JSON.stringify({ timeline: [], suspects: [] }));

    await expect(parseUfdrFile(fakeJsonBuffer, { fileName: "fake_file.ufdr" })).rejects.toThrow(
      "Unsupported or invalid UFDR extraction format"
    );
  });

  it("should reject corrupted UFDR containers with a clear parser error", async () => {
    const corruptBuffer = Buffer.from("PK\x03\x04" + "corrupted_payload_data_here");

    await expect(parseUfdrFile(corruptBuffer, { fileName: "corrupted.ufdr" })).rejects.toThrow(
      /Corrupted UFDR archive|Unsupported or invalid UFDR/
    );
  });

  it("should handle empty UFDR extraction containers gracefully", async () => {
    const zip = new JSZip();
    zip.file("report.xml", `<?xml version="1.0" encoding="UTF-8"?><report case_id="EMPTY_CASE"><device_info><model>Generic Phone</model></device_info></report>`);
    const emptyBuffer = await zip.generateAsync({ type: "nodebuffer" });

    const parsedCase = await parseUfdrFile(emptyBuffer, { fileName: "empty.ufdr" });
    expect(parsedCase.id).toBe("EMPTY_CASE");
    expect(parsedCase.device.model).toBe("Generic Phone");
    expect(parsedCase.messages.length).toBe(0);
    expect(parsedCase.calls.length).toBe(0);
    expect(parsedCase.contacts.length).toBe(0);
    expect(parsedCase.locations.length).toBe(0);
    expect(parsedCase.timeline.length).toBeGreaterThan(0); // System init event
  });
});
