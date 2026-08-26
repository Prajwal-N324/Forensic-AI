import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { 
  parseUfdrxPackage, 
  loadEvidenceContent, 
  isUfdrxFile, 
  isUfdrFile
} from "./ufdrx-parser";

describe("UFDRX Native Container Ingestion Pipeline", () => {
  it("should identify .ufdrx and .ufdr file extensions correctly", () => {
    expect(isUfdrxFile({ name: "CASE001.ufdrx" })).toBe(true);
    expect(isUfdrxFile({ name: "CASE001.UFDRX" })).toBe(true);
    expect(isUfdrxFile({ name: "CASE001.ufdr" })).toBe(false);
    expect(isUfdrFile({ name: "extraction.ufdr" })).toBe(true);
    expect(isUfdrFile({ name: "extraction.ufdrx" })).toBe(false);
  });

  it("should parse a valid CASE001.ufdrx package with hashes/sha256.json (flat root)", async () => {
    const zip = new JSZip();

    // 1. Root metadata
    zip.file("manifest.json", JSON.stringify({
      caseId: "CASE001",
      caseName: "Case 001: Mobile Evidence Audit",
      description: "Custom UFDRX export from target mobile device.",
      investigator: "Investigator John Doe",
      timestamp: "2026-08-22T10:00:00Z",
      status: "Active - Extracted",
      suspects: [
        { id: "s1", name: "Alice Smith", alias: "A_Smith", phone: "+1555001", role: "Primary Suspect", avatar: "👤" },
        { id: "s2", name: "Bob Jones", alias: "B_Jones", phone: "+1555002", role: "Associate", avatar: "👤" }
      ]
    }));

    zip.file("device.json", JSON.stringify({
      make: "Samsung",
      model: "Galaxy S24",
      os: "Android 14",
      imei: "358912345678901"
    }));

    zip.file("extraction.json", JSON.stringify({
      tool: "ForensicEvidenceParser",
      version: "2.4.0",
      operator: "Detective Miller",
      timestamp: "2026-08-22T09:30:00Z"
    }));

    // 2. Evidence artifacts (simulate both metadata and binary files)
    zip.file("evidence/contacts.json", JSON.stringify([
      { name: "Alice Smith", phone: "+1555001" },
      { name: "Bob Jones", phone: "+1555002" }
    ]));
    zip.file("evidence/databases/contacts2.db", new Uint8Array([0x53, 0x51, 0x4c, 0x69, 0x74, 0x65])); // SQLite header bytes
    zip.file("evidence/media/photo_001.jpg", new Uint8Array([0xff, 0xd8, 0xff, 0xe0])); // JPEG header bytes

    // 3. Timeline
    zip.file("timeline/timeline.json", JSON.stringify([
      { id: "ev_1", timestamp: "2026-08-22T08:00:00Z", type: "chat", actor: "Alice Smith", recipient: "Bob Jones", content: "Meeting at 9", channel: "WhatsApp", severity: "Normal" },
      { id: "ev_2", timestamp: "2026-08-22T08:30:00Z", type: "call", actor: "Bob Jones", recipient: "Alice Smith", content: "Call 5 mins", channel: "Cellular", severity: "Normal" }
    ]));

    // 4. Hashes using hashes/sha256.json
    zip.file("hashes/sha256.json", JSON.stringify({
      "evidence/databases/contacts2.db": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      "manifest.json": "8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92"
    }));

    const buffer = await zip.generateAsync({ type: "arraybuffer" });
    const progressUpdates = [];
    
    const parsedCase = await parseUfdrxPackage(buffer, (pct, stepMsg, subMsg) => {
      progressUpdates.push({ pct, stepMsg, subMsg });
    });

    expect(parsedCase.id).toBe("CASE001");
    expect(parsedCase.name).toBe("Case 001: Mobile Evidence Audit");
    expect(parsedCase.device.model).toBe("Galaxy S24");
    expect(parsedCase.extraction.operator).toBe("Detective Miller");
    expect(parsedCase.timeline.length).toBe(2);
    expect(parsedCase.suspects.length).toBe(2);
    expect(parsedCase.evidenceIndex.length).toBe(3);
    expect(parsedCase.hashes["evidence/databases/contacts2.db"]).toBeDefined();
    
    // Verify evidence indexing without binary extraction
    const dbEntry = parsedCase.evidenceIndex.find(e => e.name === "contacts2.db");
    expect(dbEntry).toBeDefined();
    expect(dbEntry.isDatabase).toBe(true);

    const imgEntry = parsedCase.evidenceIndex.find(e => e.name === "photo_001.jpg");
    expect(imgEntry).toBeDefined();
    expect(imgEntry.isMedia).toBe(true);

    // Verify progress callback fired
    expect(progressUpdates.length).toBeGreaterThanOrEqual(4);
    expect(progressUpdates[progressUpdates.length - 1].pct).toBe(100);
    expect(progressUpdates[progressUpdates.length - 1].stepMsg).toBe("CASE READY");

    // Test on-demand lazy file reading
    const lazyContacts = await loadEvidenceContent("CASE001", "evidence/contacts.json", "json");
    expect(lazyContacts.length).toBe(2);
    expect(lazyContacts[0].name).toBe("Alice Smith");
  });

  it("should handle packages structured with a top-level directory wrapper (e.g. CASE001.ufdrx/manifest.json)", async () => {
    const zip = new JSZip();

    // Package wrapped in CASE001.ufdrx/ folder
    zip.file("CASE001.ufdrx/manifest.json", JSON.stringify({
      caseId: "CASE001_DIR",
      caseName: "Case 001 Wrapped: Mobile Extract",
      investigator: "Agent Smith"
    }));

    zip.file("CASE001.ufdrx/device.json", JSON.stringify({
      make: "Google",
      model: "Pixel 8 Pro"
    }));

    zip.file("CASE001.ufdrx/evidence/messages.json", JSON.stringify([
      { id: 1, text: "Evidence test" }
    ]));
    zip.file("CASE001.ufdrx/evidence/media/video.mp4", new Uint8Array([0x00, 0x00, 0x00, 0x18]));

    zip.file("CASE001.ufdrx/timeline/timeline.json", JSON.stringify([
      { id: "t1", timestamp: "2026-08-22T09:00:00Z", actor: "Alice", content: "Test event" }
    ]));

    zip.file("CASE001.ufdrx/hashes/sha256.json", JSON.stringify({
      "manifest.json": "abcdef123456"
    }));

    const buffer = await zip.generateAsync({ type: "arraybuffer" });
    const parsedCase = await parseUfdrxPackage(buffer);

    expect(parsedCase.id).toBe("CASE001_DIR");
    expect(parsedCase.name).toBe("Case 001 Wrapped: Mobile Extract");
    expect(parsedCase.device.model).toBe("Pixel 8 Pro");
    expect(parsedCase.evidenceIndex.length).toBe(2);
    expect(parsedCase.timeline.length).toBe(1);
    expect(parsedCase.hashes["manifest.json"]).toBe("abcdef123456");

    // Lazy load from wrapped directory
    const loadedMsg = await loadEvidenceContent("CASE001_DIR", "evidence/messages.json", "json");
    expect(loadedMsg[0].text).toBe("Evidence test");
  });

  it("should fail gracefully when manifest.json is missing", async () => {
    const zip = new JSZip();
    zip.file("some_random_file.txt", "Hello world");
    const buffer = await zip.generateAsync({ type: "arraybuffer" });

    await expect(parseUfdrxPackage(buffer)).rejects.toThrow("Missing required 'manifest.json'");
  });

  it("should fail gracefully when buffer is corrupted", async () => {
    const corruptBuffer = new ArrayBuffer(100);
    await expect(parseUfdrxPackage(corruptBuffer)).rejects.toThrow("Corrupted or invalid UFDRX package");
  });
});
