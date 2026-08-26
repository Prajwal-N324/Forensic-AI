# UFDR Forensic Parsing & Ingestion Guide

This document details the **Universal Forensic Data Reader (UFDR)** ingestion, extraction, and canonical normalization architecture integrated into **ForensicAI**.

---

## 1. What is a UFDR File?

A **UFDR (`.ufdr`)** file is a standardized digital forensic export container produced by **Cellebrite UFED Physical Analyzer / Reader**.

Technically, a `.ufdr` file is a compressed ZIP package (`PK\x03\x04` header signature) containing:
1. **Primary Forensic Reports**: `report.xml`, `ufed_report.xml`, or `report.json` detailing extracted device information, call logs, instant messages, contacts, web history, locations, and deleted records.
2. **Embedded Extraction Directories**: Subfolders such as `evidence/`, `Databases/`, or `Extractions/` containing native SQLite databases (`contacts2.db`, `mmssms.db`, `msgstore.db`, `wa.db`, etc.).
3. **Multimedia Files**: Carved or extracted photos (`.jpg`, `.png`), video recordings (`.mp4`), audio voice memos (`.mp3`, `.wav`), and documents.
4. **Cryptographic Hashes**: Integrity verification files (e.g. `hashes/sha256.json` or `hashes.txt`) validating evidence chain of custody.

---

## 2. Supported UFDR Capabilities & Artifact Categories

| Artifact Category | Supported Data Points & Extraction Fields | Extraction Method |
| :--- | :--- | :--- |
| **Case & Device Info** | Make, Model, OS, OS Version, IMEI, IMSI, ICCID, Serial Number, Timezone, Extraction Date, Examiner | XML Node & Attribute Extraction |
| **Contacts** | Contact Name, Multi-Phone Numbers, Emails, Messaging Handles, Notes, Organization | Schema Parsing & Identity Merging |
| **Call Logs** | Direction (Incoming/Outgoing/Missed), Duration, Caller, Receiver, Matched Contact, Call Type (Voice/Video/VoIP) | Call History Node Mapping |
| **Instant Messages** | SMS, MMS, WhatsApp, Telegram, Signal, Messenger, Email, Thread ID, Participants, Timestamps | Message Normalizer + App Classifier |
| **Geographic Locations**| GPS Coordinates (Lat/Long), Accuracy (meters), Altitude, Source (GPS/Cell/WiFi), Reverse Geocoded Addresses | Geolocation Map Array |
| **Browser History** | URLs, Page Titles, Visit Timestamps, Search Queries, Browser Type (Chrome, Safari, Firefox) | Web Log Parser |
| **Media & Files** | Filename, Path, File Size, Created/Modified Timestamps, MIME Type, SHA-256 Hash, File Category | XML + Container Catalog Indexing |
| **Applications** | Application Name, Package Identifier (Bundle ID), Version, Install Timestamp | Installed App Catalog |
| **System Events** | SIM Swap, Airplane Mode Toggles, Device Boot/Shutdown, Wi-Fi Connections | Kernel & System Log Mapper |
| **Deleted Artifacts** | Recovered Messages, Carved Calls, SQLite WAL Journal remnants | Anti-Forensics Analysis Engine |

---

## 3. Currently Unsupported / Proprietary UFDR Components

The following components are proprietary to Cellebrite and cannot legally or technically be decrypted without licensed Cellebrite proprietary libraries:
- **Hardware-Encrypted Physical Bit-Stream Partitions**: Proprietary Cellebrite encrypted blobs (`.ufd` raw hardware dumps locked with proprietary keys).
- **Proprietary Cellebrite Tagging Databases**: Cellebrite-specific encrypted examiner notes when password protected.
- **Obfuscated Proprietary App Plugins**: Third-party proprietary database decoders for apps not exporting to standard XML/SQLite schemas.

The application explicitly reports these limitations rather than fabricating data.

---

## 4. Architecture & Separation of Concerns

The pipeline follows a strict four-layer architecture:

```
┌──────────────────────────────────────────────────────────┐
│                   1. UI / UPLOAD LAYER                   │
│   User selects .ufdr file from local Windows drive       │
│   Multipart/form-data upload with 8-stage progress state │
└────────────────────────────┬─────────────────────────────┘
                             │
                             ▼
┌──────────────────────────────────────────────────────────┐
│             2. BINARY EXTRACTION LAYER (Extractor)       │
│   Validates PK ZIP signatures                            │
│   Protects against Zip-Slip & decompression bombs        │
│   Extracts report.xml / report.json & catalogs DBs       │
└────────────────────────────┬─────────────────────────────┘
                             │
                             ▼
┌──────────────────────────────────────────────────────────┐
│           3. CANONICAL NORMALIZATION LAYER (Normalizer)  │
│   Transforms raw XML/JSON schemas into ForensicCase      │
│   Preserves strict provenance (artifactId, sourceFile)   │
│   Derives suspects, timeline, graph, anomalies & metrics │
└────────────────────────────┬─────────────────────────────┘
                             │
                             ▼
┌──────────────────────────────────────────────────────────┐
│              4. APPLICATION & AI QUERY LAYER             │
│   Timeline Explorer, Correlation Map, Anomaly Inspector  │
│   Gemini 2.5 Flash + Llama 3.3 70B Multi-Model AI Engine │
└──────────────────────────────────────────────────────────┘
```

---

## 5. Modules in `src/forensic/ufdr/`

1. **`ufdrTypes.js`**: Canonical typed definitions (`ForensicCase`, `DeviceInfo`, `MessageRecord`, `CallRecord`, `LocationRecord`, `Anomaly`, `TimelineEvent`, `Provenance`).
2. **`forensicExtractorInterface.js`**: Pluggable interface abstraction (`canParse`, `extract`) allowing future engines (AXIOM, XRY, raw SQLite) to be dropped in.
3. **`ufdrExtractor.js`**: Low-level binary ZIP unpacker and `fast-xml-parser` report extractor.
4. **`ufdrNormalizer.js`**: Transforms raw heterogeneous report nodes into canonical models with full provenance.
5. **`timelineBuilder.js`**: Compiles unified chronological multi-channel timeline.
6. **`entityCorrelator.js`**: Dynamically derives persons and communicators from extracted evidence without hardcoding.
7. **`graphBuilder.js`**: Computes D3 force graph nodes and weighted interaction links.
8. **`anomalyDetector.js`**: Rule-based anomaly engine (temporal bursts, night activity, deleted items, SIM changes, rapid travel).
9. **`metricsCalculator.js`**: Calculates real statistical counters.
10. **`ufdrParser.js`**: Main orchestrator implementing the `ForensicExtractorInterface`.

---

## 6. How to Upload a Local UFDR File

1. Start the application:
   ```bash
   npm run dev
   ```
2. Navigate to **Case & Data Manager** in the sidebar.
3. In the **Forensic UFDR Container Ingestion Engine** panel, click **Upload UFDR Extraction** or drag & drop a `.ufdr` file from your local Windows drive.
4. The system will display the 8-stage progress tracker:
   - *Uploading binary UFDR archive...*
   - *Validating container signature & checksums...*
   - *Extracting UFDR archive container...*
   - *Reading Cellebrite reports & SQLite databases...*
   - *Normalizing canonical forensic schema...*
   - *Correlating entities & building unified timeline...*
   - *Generating communication graph & detecting anomalies...*
   - *UFDR parsed successfully!*
5. The dashboard and active case switcher will update to **EXTERNAL UFDR MODE**, displaying device specifications, extracted artifact counters, timeline events, D3 correlation map, and AI query capabilities.

---

## 7. How to Plug in a Licensed Proprietary UFDR Engine Later

The parser is decoupled behind the `ForensicExtractorInterface`:

```ts
import { ForensicExtractorInterface } from "./src/forensic/ufdr/forensicExtractorInterface";

export class ProprietaryCellebriteSdkExtractor extends ForensicExtractorInterface {
  async canParse(fileInput) {
    // Check proprietary container signatures
    return true;
  }

  async extract(fileInput, options = {}) {
    // Invoke licensed Cellebrite C++/Python/Native SDK binding
    // Normalize output into the canonical ForensicCase schema
    return canonicalForensicCase;
  }
}
```

---

## 8. Security & Evidence Integrity Safeguards

- **No Executable Execution**: Extracted files are never executed or evaluated.
- **Zip-Slip Protection**: All entry paths are sanitized (`sanitizeZipPath`) to block directory traversal attacks (`../`).
- **Decompression Size Guard**: Strict in-memory thresholds prevent ZIP bombs.
- **Temporary File Lifecycle**: Temporary files on the backend are created in isolated OS temp folders and cleaned up in `finally` blocks.
- **Cryptographic Provenance**: Every normalized artifact retains a `provenance` record tracking source container, source database, table, and record ID.
