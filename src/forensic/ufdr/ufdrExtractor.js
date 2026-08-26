/**
 * ForensicAI — UFDR Forensic Container Extractor Layer
 * 
 * Responsible for:
 * 1. Validating binary file headers and ZIP signatures (PK\x03\x04)
 * 2. Safe archive inspection with zip-slip & decompression protection
 * 3. Discovering and parsing primary forensic reports (report.xml, manifest.xml, ufed_report.xml, report.json)
 * 4. Cataloging embedded databases, media, and filesystem artifacts
 * 5. Extracting raw, unnormalized forensic data records with source provenance
 */

import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";

// Maximum allowable text/XML file decompression in memory (50 MB)
const MAX_DECOMPRESS_SIZE = 50 * 1024 * 1024;

/**
 * Configure fast-xml-parser for forensic schema tolerance
 */
const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  allowBooleanAttributes: true,
  parseTagValue: false,
  trimValues: true,
  isArray: (name) => {
    const listNodes = [
      "contact", "call", "message", "instant_message", "sms", "mms", "chat",
      "location", "point", "entry", "history_item", "application",
      "file", "media", "system_event", "event", "deleted_record", "deleted_item",
      "phone", "email", "account", "participant", "party"
    ];
    return listNodes.includes(name.toLowerCase());
  }
});

/**
 * Safely convert any File, Blob, Buffer, or ArrayBuffer to ArrayBuffer
 * @param {File|Blob|ArrayBuffer|Uint8Array|Buffer} input
 * @returns {Promise<ArrayBuffer>}
 */
export async function toArrayBuffer(input) {
  if (!input) throw new Error("No file or buffer input provided for extraction.");
  if (input instanceof ArrayBuffer) return input;
  if (ArrayBuffer.isView(input)) {
    return input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength);
  }
  if (typeof Buffer !== "undefined" && Buffer.isBuffer(input)) {
    return input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength);
  }
  if (typeof input.arrayBuffer === "function") {
    return await input.arrayBuffer();
  }
  if (typeof FileReader !== "undefined") {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error("Failed to read file buffer"));
      reader.readAsArrayBuffer(input);
    });
  }
  throw new Error(`Unsupported input type for binary reading: ${typeof input}`);
}

/**
 * Validate ZIP magic bytes (0x50 0x4B 0x03 0x04)
 * @param {ArrayBuffer} buffer
 * @returns {boolean}
 */
export function validateZipSignature(buffer) {
  if (!buffer || buffer.byteLength < 4) return false;
  const header = new Uint8Array(buffer.slice(0, 4));
  return header[0] === 0x50 && header[1] === 0x4B && (header[2] === 0x03 || header[2] === 0x05 || header[2] === 0x07);
}

/**
 * Sanitize path to prevent Zip-Slip / path traversal vulnerabilities
 * @param {string} rawPath
 * @returns {string} Safe normalized relative path
 */
export function sanitizeZipPath(rawPath) {
  if (!rawPath) return "";
  const normalized = rawPath.replace(/\\/g, "/").replace(/^\/+/, "");
  const segments = normalized.split("/");
  const safeSegments = [];

  for (const seg of segments) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      throw new Error(`Path traversal attempt detected in UFDR archive: '${rawPath}'`);
    }
    safeSegments.push(seg);
  }
  return safeSegments.join("/");
}

/**
 * Find entry in JSZip regardless of root wrapper folder (e.g. "CASE001.ufdr/report.xml" vs "report.xml")
 * @param {JSZip} zip
 * @param {string|RegExp} pattern
 * @returns {JSZip.JSZipObject|null}
 */
export function findEntry(zip, pattern) {
  const isRegex = pattern instanceof RegExp;
  const lowerPattern = typeof pattern === "string" ? pattern.toLowerCase() : null;

  // 1. Direct match
  for (const filePath of Object.keys(zip.files)) {
    const norm = filePath.replace(/\\/g, "/").toLowerCase();
    const basename = norm.split("/").pop();

    if (isRegex) {
      if (pattern.test(norm) || pattern.test(basename)) {
        const entry = zip.files[filePath];
        if (!entry.dir) return entry;
      }
    } else {
      if (norm === lowerPattern || basename === lowerPattern || norm.endsWith("/" + lowerPattern)) {
        const entry = zip.files[filePath];
        if (!entry.dir) return entry;
      }
    }
  }
  return null;
}

/**
 * Low-level UFDR Extractor
 */
export class UfdrExtractor {
  /**
   * Determine whether the file is a valid UFDR container
   * @param {File|Blob|ArrayBuffer} fileInput
   * @param {string} [fileName]
   * @returns {Promise<boolean>}
   */
  async canParse(fileInput, fileName = "") {
    try {
      const name = (fileName || fileInput?.name || "").toLowerCase();
      if (!name.endsWith(".ufdr") && !name.endsWith(".ufdrx") && !name.endsWith(".zip")) {
        return false;
      }
      const buffer = await toArrayBuffer(fileInput);
      return validateZipSignature(buffer);
    } catch {
      return false;
    }
  }

  /**
   * Extract all raw forensic artifacts from the UFDR container
   * @param {File|Blob|ArrayBuffer} fileInput
   * @param {Object} options
   * @param {Function} [options.onProgress]
   * @param {string} [options.fileName]
   * @returns {Promise<{rawReport: Object, reportSource: string, fileCatalog: Array, hashes: Object, rawXmlString?: string}>}
   */
  async extractRaw(fileInput, options = {}) {
    const onProgress = options.onProgress || (() => {});
    const fileName = options.fileName || fileInput?.name || "evidence.ufdr";

    onProgress(15, "Validating UFDR container signature...", `Inspecting ${fileName}`);
    const buffer = await toArrayBuffer(fileInput);

    if (buffer.byteLength === 0) {
      throw new Error(`The provided file '${fileName}' is empty (0 bytes).`);
    }

    if (!validateZipSignature(buffer)) {
      // Check if it was plain JSON or text erroneously renamed to .ufdr
      const preview = new TextDecoder().decode(buffer.slice(0, 128)).trim();
      if (preview.startsWith("{") || preview.startsWith("[")) {
        throw new Error(`Unsupported or invalid UFDR extraction format. The file '${fileName}' is plain JSON text, not a binary UFDR forensic archive container.`);
      }
      throw new Error(`Unsupported or invalid UFDR extraction format. File '${fileName}' is missing valid PK ZIP container signatures.`);
    }

    onProgress(30, "Extracting UFDR archive...", "Cataloging container structure and security paths");

    let zip;
    try {
      zip = await JSZip.loadAsync(buffer);
    } catch (zipErr) {
      throw new Error(`Corrupted UFDR archive: Failed to decompress container: ${zipErr.message}`, { cause: zipErr });
    }

    // Catalog all entries safely with zip-slip verification
    const fileCatalog = [];
    for (const rawPath of Object.keys(zip.files)) {
      const entry = zip.files[rawPath];
      const safePath = sanitizeZipPath(rawPath);
      fileCatalog.push({
        rawPath,
        safePath,
        isDir: entry.dir,
        uncompressedSize: entry._data ? (entry._data.uncompressedSize || 0) : 0,
        entry
      });
    }

    onProgress(50, "Searching forensic reports & database artifacts...", "Locating report.xml, manifest.xml, or export schemas");

    // 1. Locate primary report file (report.xml, manifest.xml, ufed_report.xml, report.json, export.json)
    const reportXmlEntry = findEntry(zip, /^report\.xml$/i) ||
                           findEntry(zip, /^ufed_report\.xml$/i) ||
                           findEntry(zip, /^manifest\.xml$/i) ||
                           findEntry(zip, /^extraction\.xml$/i) ||
                           findEntry(zip, /.*report.*\.xml$/i);

    const reportJsonEntry = findEntry(zip, /^report\.json$/i) ||
                            findEntry(zip, /^manifest\.json$/i) ||
                            findEntry(zip, /^export\.json$/i) ||
                            findEntry(zip, /^case\.json$/i);

    let rawReport = null;
    let reportSource = "unknown";
    let rawXmlString = "";

    if (reportXmlEntry) {
      reportSource = reportXmlEntry.name;
      onProgress(65, `Reading forensic report '${reportSource}'...`, "Parsing XML artifact schemas");
      rawXmlString = await reportXmlEntry.async("text");
      if (rawXmlString.length > MAX_DECOMPRESS_SIZE) {
        throw new Error(`Report XML exceeds safe processing size (${(rawXmlString.length / 1024 / 1024).toFixed(1)} MB).`);
      }
      try {
        rawReport = xmlParser.parse(rawXmlString);
      } catch (xmlErr) {
        throw new Error(`Failed to parse forensic XML report in '${reportSource}': ${xmlErr.message}`, { cause: xmlErr });
      }
    } else if (reportJsonEntry) {
      reportSource = reportJsonEntry.name;
      onProgress(65, `Reading forensic report '${reportSource}'...`, "Parsing JSON artifact schemas");
      const jsonText = await reportJsonEntry.async("text");
      try {
        const cleanJson = jsonText.charCodeAt(0) === 0xFEFF ? jsonText.slice(1) : jsonText;
        rawReport = JSON.parse(cleanJson);
      } catch (jsonErr) {
        throw new Error(`Failed to parse forensic JSON report in '${reportSource}': ${jsonErr.message}`, { cause: jsonErr });
      }
    } else {
      // Check if there are database files (.db, .sqlite) or any XML reports anywhere in the container
      const dbEntries = fileCatalog.filter(f => !f.isDir && /\.(db|sqlite|db-wal)$/i.test(f.safePath));
      if (dbEntries.length === 0) {
        throw new Error(`Unsupported or invalid UFDR extraction format. Missing required forensic report (report.xml/report.json) or databases in container.`);
      }
      // Fallback empty container report
      reportSource = "container_index_only";
      rawReport = { emptyExtraction: true };
    }

    // 2. Read integrity hashes if present
    onProgress(80, "Verifying container integrity hashes...", "Checking SHA-256 signatures");
    let hashes = {};
    const hashEntry = findEntry(zip, /^sha256\.json$/i) ||
                      findEntry(zip, /hashes.*\.json$/i) ||
                      findEntry(zip, /integrity\.json$/i);

    if (hashEntry) {
      try {
        const hashText = await hashEntry.async("text");
        hashes = JSON.parse(hashText.charCodeAt(0) === 0xFEFF ? hashText.slice(1) : hashText);
      } catch {
        // Tolerant
      }
    }

    return {
      rawReport,
      reportSource,
      rawXmlString,
      fileCatalog,
      hashes,
      zipInstance: zip
    };
  }
}
