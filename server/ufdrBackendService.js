/**
 * ForensicAI — Dedicated Backend UFDR Ingestion Service
 * 
 * Handles multipart/form-data upload streams, secure temporary file storage,
 * binary format validation, UFDR artifact extraction & normalization.
 */

import fs from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";
import { parseUfdrFile } from "../src/forensic/ufdr/ufdrParser.js";

// Max upload size limit: 500MB
export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;

/**
 * Process uploaded UFDR buffer or stream
 * @param {Buffer|ArrayBuffer} fileBuffer
 * @param {string} originalFileName
 * @returns {Promise<Object>} Structured forensic case response
 */
export async function processUfdrUpload(fileBuffer, originalFileName = "evidence.ufdr") {
  const tempDir = path.join(os.tmpdir(), "forensicai_ufdr_tmp");
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const randomSuffix = crypto.randomBytes(8).toString("hex");
  const tempFilePath = path.join(tempDir, `upload_${randomSuffix}_${path.basename(originalFileName)}`);

  try {
    // 1. Write buffer to secure temporary file
    fs.writeFileSync(tempFilePath, Buffer.from(fileBuffer));

    console.log(`[Backend UFDR Ingestion] Received ${fileBuffer.byteLength} bytes for '${originalFileName}'. Processing...`);

    // 2. Execute UFDR parsing & extraction pipeline
    const parsedCase = await parseUfdrFile(fileBuffer, {
      fileName: originalFileName,
      onProgress: (pct, msg, sub) => {
        console.log(`[Backend UFDR Ingestion] ${pct}% - ${msg} (${sub || ""})`);
      }
    });

    const summary = {
      caseId: parsedCase.id,
      caseName: parsedCase.name,
      device: parsedCase.device,
      totalArtifacts: parsedCase.metrics?.totalArtifacts || 0,
      messages: parsedCase.messages?.length || 0,
      calls: parsedCase.calls?.length || 0,
      locations: parsedCase.locations?.length || 0,
      files: parsedCase.files?.length || 0,
      media: parsedCase.media?.length || 0,
      contacts: parsedCase.contacts?.length || 0,
      applications: parsedCase.applications?.length || 0,
      deletedArtifacts: parsedCase.deletedArtifacts?.length || 0,
      processingTimeSeconds: parsedCase.metrics?.processingTimeSeconds || "0.5"
    };

    console.log(`[Backend UFDR Ingestion] Successfully parsed '${originalFileName}'. Artifacts: ${summary.totalArtifacts}`);

    return {
      success: true,
      case: parsedCase,
      summary
    };
  } catch (err) {
    console.error(`[Backend UFDR Ingestion Error] Failed to parse '${originalFileName}':`, err.message);
    return {
      success: false,
      error: err.message || "Unsupported or invalid UFDR extraction format."
    };
  } finally {
    // 3. Clean up temporary file securely
    try {
      if (fs.existsSync(tempFilePath)) {
        fs.unlinkSync(tempFilePath);
      }
    } catch (cleanupErr) {
      console.warn(`[Backend UFDR Ingestion] Warning cleaning temp file: ${cleanupErr.message}`);
    }
  }
}
