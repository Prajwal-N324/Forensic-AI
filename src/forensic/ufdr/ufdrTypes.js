/**
 * ForensicAI — Canonical UFDR Forensic Types & Data Model
 * 
 * Defines strongly-typed schemas for extracted, normalized,
 * and synthesized mobile forensic evidence.
 */

/**
 * @typedef {Object} Provenance
 * @property {string} artifactId - Unique artifact identifier
 * @property {string} sourceFile - Original file within the container (e.g. report.xml, databases/msgstore.db)
 * @property {string} [sourceDatabase] - Specific SQLite database name if extracted from DB
 * @property {string} [sourceTable] - Specific table name within source database
 * @property {string|number} [sourceRecordId] - Primary key or record ID in source
 * @property {string} artifactType - Type of artifact (e.g. CALL, MESSAGE, LOCATION, APP)
 * @property {string} parserVersion - Parser version used for extraction
 */

/**
 * @typedef {Object} DeviceInfo
 * @property {string} [make] - Manufacturer (e.g. Apple, Samsung, Google)
 * @property {string} [model] - Model name/number (e.g. iPhone 15 Pro, SM-S928B)
 * @property {string} [os] - Operating system (e.g. iOS, Android)
 * @property {string} [osVersion] - OS Version (e.g. 17.4.1, 14.0)
 * @property {string} [serialNumber] - Hardware serial number
 * @property {string} [imei] - IMEI number(s)
 * @property {string} [imsi] - IMSI number(s)
 * @property {string} [iccid] - SIM ICCID
 * @property {string} [phoneNumber] - Extracted device MSISDN
 * @property {string} [timezone] - Device timezone
 * @property {string} [language] - Configured device locale
 * @property {string} [bluetoothAddress] - Bluetooth MAC
 * @property {string} [wifiMac] - Wi-Fi MAC
 */

/**
 * @typedef {Object} ExtractionMetadata
 * @property {string} tool - Forensic acquisition tool (e.g. Cellebrite UFED, Physical Analyzer)
 * @property {string} [version] - Tool version
 * @property {string} [acquisitionType] - Physical, File System, Logical, Advanced Logical
 * @property {string} [operator] - Examiner / Investigator name
 * @property {string} [extractionDate] - Acquisition timestamp (ISO-8601)
 * @property {string} [extractionId] - Extraction GUID/ID
 * @property {string} [sourceFileName] - Uploaded filename (.ufdr)
 * @property {number} [sourceFileSize] - Size in bytes
 * @property {string} [sha256] - Checksum of container
 */

/**
 * @typedef {Object} Contact
 * @property {string} id - Unique contact ID
 * @property {string} name - Display name
 * @property {string[]} phoneNumbers - Associated phone numbers
 * @property {string[]} emailAddresses - Associated email addresses
 * @property {string[]} accounts - Associated social/messaging usernames
 * @property {string} [organization] - Company or org
 * @property {string} [notes] - Additional notes
 * @property {boolean} [deleted] - Whether contact was recovered from deleted state
 * @property {Provenance} [provenance]
 */

/**
 * @typedef {Object} CallRecord
 * @property {string} id - Unique call record ID
 * @property {string} timestamp - Call start timestamp (ISO-8601)
 * @property {string} direction - Incoming, Outgoing, Missed, Rejected, Blocked
 * @property {number} duration - Duration in seconds
 * @property {string} caller - Caller identifier (phone or username)
 * @property {string} receiver - Recipient identifier
 * @property {string} [contactName] - Matched contact name
 * @property {string} callType - Voice, Video, Cellular, WhatsApp, Telegram, Signal, Facetime
 * @property {string} sourceApp - Application originating the call record
 * @property {boolean} [deleted] - Whether recovered from deleted database records
 * @property {Provenance} [provenance]
 */

/**
 * @typedef {Object} MessageRecord
 * @property {string} id - Unique message ID
 * @property {string} timestamp - Message timestamp (ISO-8601)
 * @property {string} sender - Sender identifier
 * @property {string} recipient - Recipient identifier or group name
 * @property {string[]} [participants] - Group participants if applicable
 * @property {string} body - Text content or caption
 * @property {string} [threadId] - Conversation/thread ID
 * @property {string} sourceApp - SMS, MMS, WhatsApp, Telegram, Signal, Messenger, Email
 * @property {string} direction - Incoming, Outgoing, Draft
 * @property {string} status - Sent, Received, Read, Unread, Failed
 * @property {string[]} [attachments] - Filenames/hashes of attached media
 * @property {boolean} [deleted] - Whether recovered from deleted space/WAL journal
 * @property {Provenance} [provenance]
 */

/**
 * @typedef {Object} LocationRecord
 * @property {string} id - Unique location ID
 * @property {string} timestamp - Fix timestamp (ISO-8601)
 * @property {number} latitude - Latitude in decimal degrees
 * @property {number} longitude - Longitude in decimal degrees
 * @property {number} [accuracy] - Accuracy in meters
 * @property {number} [altitude] - Altitude in meters
 * @property {string} source - GPS, Wi-Fi, Cell Tower, Application (e.g. Google Maps, WhatsApp)
 * @property {string} [address] - Reverse geocoded address or place name
 * @property {string} [associatedUser] - Associated user or subject
 * @property {Provenance} [provenance]
 */

/**
 * @typedef {Object} MediaRecord
 * @property {string} id - Unique media ID
 * @property {string} filename - Base filename
 * @property {string} path - Internal path within device extraction
 * @property {string} mimeType - MIME type (image/jpeg, video/mp4, etc.)
 * @property {number} size - File size in bytes
 * @property {string} [created] - Creation timestamp
 * @property {string} [modified] - Modification timestamp
 * @property {string} [sha256] - Cryptographic hash
 * @property {string} [category] - photo, video, audio, voice_note, document
 * @property {string} [sourceApp] - Camera, WhatsApp, Downloads, etc.
 * @property {boolean} [deleted] - Whether carved or recovered
 * @property {Provenance} [provenance]
 */

/**
 * @typedef {Object} FileRecord
 * @property {string} id
 * @property {string} path
 * @property {string} filename
 * @property {number} size
 * @property {string} [created]
 * @property {string} [modified]
 * @property {string} [accessed]
 * @property {string} [sha256]
 * @property {boolean} [deleted]
 * @property {Provenance} [provenance]
 */

/**
 * @typedef {Object} BrowserRecord
 * @property {string} id
 * @property {string} url
 * @property {string} [title]
 * @property {string} timestamp
 * @property {string} browser - Chrome, Safari, Firefox, DuckDuckGo
 * @property {number} [visitCount]
 * @property {string} [searchTerm]
 * @property {Provenance} [provenance]
 */

/**
 * @typedef {Object} ApplicationRecord
 * @property {string} id
 * @property {string} name - Display name
 * @property {string} identifier - Bundle ID / package name (e.g. com.whatsapp)
 * @property {string} [version]
 * @property {string} [installDate]
 * @property {string} [lastUsed]
 * @property {Provenance} [provenance]
 */

/**
 * @typedef {Object} SystemEvent
 * @property {string} id
 * @property {string} timestamp
 * @property {string} eventType - BOOT, SHUTDOWN, SIM_CHANGE, AIRPLANE_MODE_ON, AIRPLANE_MODE_OFF, WIFI_CONNECT, BT_PAIR, CHARGING
 * @property {string} description
 * @property {string} [source]
 * @property {Provenance} [provenance]
 */

/**
 * @typedef {Object} DeletedArtifact
 * @property {string} id
 * @property {string} originalType - message, call, contact, file, location
 * @property {string} timestamp
 * @property {string} summary
 * @property {string} recoverySource - SQLite WAL, Carved Fragment, Unallocated Space
 * @property {Provenance} [provenance]
 */

/**
 * @typedef {Object} SuspectEntity
 * @property {string} id
 * @property {string} name
 * @property {string} [alias]
 * @property {string} [phone]
 * @property {string} [role]
 * @property {string} [avatar]
 * @property {string[]} [identifiers]
 * @property {number} [interactionCount]
 * @property {string} [riskLevel]
 */

/**
 * @typedef {Object} TimelineEvent
 * @property {string} id
 * @property {string} timestamp
 * @property {string} type - chat, call, location, media, system, browser, file
 * @property {string} actor
 * @property {string} recipient
 * @property {string} content
 * @property {string} channel
 * @property {string} severity - Normal, Suspicious, Critical, High
 * @property {boolean} [deleted]
 * @property {Provenance} [provenance]
 */

/**
 * @typedef {Object} GraphNode
 * @property {string} id
 * @property {string} type - suspect, associate, number, account, device, location
 * @property {number} count
 * @property {string} [role]
 * @property {string} [alias]
 */

/**
 * @typedef {Object} GraphLink
 * @property {string} source
 * @property {string} target
 * @property {number} value
 * @property {string} type - direct, message, call, shared_location
 */

/**
 * @typedef {Object} CommunicationGraph
 * @property {GraphNode[]} nodes
 * @property {GraphLink[]} links
 */

/**
 * @typedef {Object} Anomaly
 * @property {string} id
 * @property {string} risk - High, Medium, Low, Critical
 * @property {string} category
 * @property {string} description
 * @property {string} evidence
 * @property {string} recommendation
 * @property {string} [timestamp]
 * @property {string[]} [evidenceIds]
 */

/**
 * @typedef {Object} ForensicMetrics
 * @property {number} totalArtifacts
 * @property {number} totalMessages
 * @property {number} totalCalls
 * @property {number} totalLocations
 * @property {number} totalFiles
 * @property {number} totalMedia
 * @property {number} totalContacts
 * @property {number} totalApplications
 * @property {number} totalDeletedArtifacts
 * @property {number} uniqueContacts
 * @property {number} flaggedContacts
 * @property {string} activeTimeRange
 * @property {string} dataHealth
 * @property {string[]} uploadedFiles
 * @property {number} filesCount
 * @property {string} processingTimeSeconds
 */

/**
 * @typedef {Object} ForensicCase
 * @property {string} id
 * @property {string} name
 * @property {string} description
 * @property {string} status
 * @property {string} investigator
 * @property {string} dateCreated
 * @property {boolean} isExternalUfdr
 * @property {DeviceInfo} device
 * @property {ExtractionMetadata} extraction
 * @property {Contact[]} contacts
 * @property {CallRecord[]} calls
 * @property {MessageRecord[]} messages
 * @property {LocationRecord[]} locations
 * @property {MediaRecord[]} media
 * @property {FileRecord[]} files
 * @property {BrowserRecord[]} browserHistory
 * @property {ApplicationRecord[]} applications
 * @property {SystemEvent[]} systemEvents
 * @property {DeletedArtifact[]} deletedArtifacts
 * @property {SuspectEntity[]} suspects
 * @property {TimelineEvent[]} timeline
 * @property {CommunicationGraph} graph
 * @property {Anomaly[]} anomalies
 * @property {ForensicMetrics} metrics
 * @property {Array<{query: string, label: string}>} [presets]
 * @property {Object.<string, string>} [hashes]
 */

export const ARTIFACT_TYPES = {
  CALL: "CALL",
  SMS: "SMS",
  WHATSAPP: "WHATSAPP",
  TELEGRAM: "TELEGRAM",
  SIGNAL: "SIGNAL",
  MESSENGER: "MESSENGER",
  EMAIL: "EMAIL",
  LOCATION_GPS: "LOCATION_GPS",
  LOCATION_CELL: "LOCATION_CELL",
  LOCATION_WIFI: "LOCATION_WIFI",
  BROWSER_HISTORY: "BROWSER_HISTORY",
  FILE_CREATED: "FILE_CREATED",
  FILE_MODIFIED: "FILE_MODIFIED",
  FILE_DELETED: "FILE_DELETED",
  APPLICATION: "APPLICATION",
  SYSTEM_EVENT: "SYSTEM_EVENT",
  CONTACT: "CONTACT",
  MEDIA: "MEDIA"
};
