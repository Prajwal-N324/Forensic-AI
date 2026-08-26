/**
 * ForensicAI — Forensic Extractor Interface
 * 
 * Defines standard contract for all digital forensic artifact extractors
 * (UFDR, XRY, AXIOM, Generic ZIP, SQLite).
 */

/**
 * @interface ForensicExtractor
 */
export class ForensicExtractorInterface {
  /**
   * Determine whether this extractor can parse the given file or buffer
   * @param {File|Blob|ArrayBuffer|Buffer} fileInput
   * @param {string} [fileName]
   * @returns {Promise<boolean>}
   */
  async canParse(fileInput, _fileName = "") {
    if (!fileInput) return false;
    throw new Error("canParse() must be implemented by subclass");
  }

  /**
   * Extract raw forensic artifacts from the given container
   * @param {File|Blob|ArrayBuffer|Buffer} fileInput
   * @param {Object} [_options]
   * @param {Function} [_options.onProgress]
   * @param {string} [_options.fileName]
   * @returns {Promise<import('./ufdrTypes').ForensicCase>}
   */
  async extract(_fileInput, _options = {}) {
    throw new Error("extract() must be implemented by subclass");
  }
}
