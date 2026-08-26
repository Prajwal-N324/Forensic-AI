/**
 * ForensicAI — Synthetic UFDR Fixture Generator
 * 
 * Generates a genuine binary .ufdr ZIP container complying with Cellebrite UFDR
 * structure (report.xml, embedded SQLite DB references, contacts, messages, calls, GPS points).
 * 
 * NOTICE: All data is completely fictional and generated solely for automated pipeline testing.
 */

import JSZip from "jszip";
import fs from "fs";
import path from "path";
import crypto from "crypto";

export async function generateSyntheticUfdr() {
  const zip = new JSZip();

  const reportXmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<report version="8.2.0" case_id="CASE_2026_UFDR_DEMO" case_name="Operation CyberShadow Mobile Extraction">
  <metadata>
    <tool>Cellebrite UFED Physical Analyzer</tool>
    <version>8.2.1.44</version>
    <acquisition_type>Full Physical Device Dump</acquisition_type>
    <operator>Detective M. Vance (Cyber Forensics Unit)</operator>
    <extraction_date>2026-08-26T09:15:00Z</extraction_date>
    <notice>SYNTHETIC TEST FIXTURE FOR FORENSIC-AI UFDR INGESTION TESTS</notice>
  </metadata>

  <device_info>
    <make>Apple</make>
    <model>iPhone 15 Pro Max</model>
    <os>iOS</os>
    <os_version>17.5.1</os_version>
    <serial_number>F2LZZ999ABCD</serial_number>
    <imei>359123456789012</imei>
    <imsi>310410123456789</imsi>
    <sim_iccid>89014103211118510720</sim_iccid>
    <phone_number>+1 (415) 555-0199</phone_number>
    <timezone>America/Los_Angeles</timezone>
    <language>en-US</language>
  </device_info>

  <contacts>
    <contact id="c_101" name="Victor Vance" organization="Syndicate Ops">
      <phone>+14155550188</phone>
      <email>victor.vance@shadowmail.io</email>
      <account>@v_vance_secure</account>
    </contact>
    <contact id="c_102" name="Elena Rostova" organization="Logistics Courier">
      <phone>+14155550277</phone>
      <email>elena.r@courierops.net</email>
      <account>@elena_drop</account>
    </contact>
    <contact id="c_103" name="Marcus 'Ghost' Wright" organization="Technical Exploits">
      <phone>+14155550366</phone>
      <account>@ghost_exploit</account>
    </contact>
  </contacts>

  <calls>
    <call id="call_201">
      <time>2026-08-25T22:30:00Z</time>
      <direction>Incoming</direction>
      <duration>345</duration>
      <caller>+14155550188</caller>
      <receiver>+14155550199</receiver>
      <contact_name>Victor Vance</contact_name>
      <call_type>Signal Voice Call</call_type>
      <app>Signal</app>
    </call>
    <call id="call_202">
      <time>2026-08-26T01:15:00Z</time>
      <direction>Outgoing</direction>
      <duration>120</duration>
      <caller>+14155550199</caller>
      <receiver>+14155550277</receiver>
      <contact_name>Elena Rostova</contact_name>
      <call_type>Cellular Voice</call_type>
      <app>Phone</app>
    </call>
    <call id="call_203" deleted="true">
      <time>2026-08-26T03:45:00Z</time>
      <direction>Incoming</direction>
      <duration>45</duration>
      <caller>+14155550366</caller>
      <receiver>+14155550199</receiver>
      <contact_name>Marcus 'Ghost' Wright</contact_name>
      <call_type>WhatsApp Audio</call_type>
      <app>WhatsApp</app>
    </call>
  </calls>

  <instant_messages>
    <message id="msg_301">
      <time>2026-08-25T20:10:00Z</time>
      <from>Victor Vance</from>
      <to>Device User</to>
      <app>Signal</app>
      <body>Target payload has been transferred. BTC address verified for payment.</body>
      <direction>Incoming</direction>
      <status>Read</status>
    </message>
    <message id="msg_302">
      <time>2026-08-25T20:14:00Z</time>
      <from>Device User</from>
      <to>Victor Vance</to>
      <app>Signal</app>
      <body>Received. Moving to secondary drop point near marina at 02:00.</body>
      <direction>Outgoing</direction>
      <status>Sent</status>
    </message>
    <message id="msg_303">
      <time>2026-08-26T01:40:00Z</time>
      <from>Elena Rostova</from>
      <to>Device User</to>
      <app>WhatsApp</app>
      <body>Package is secured in locker 44. Deliver the encrypted keys immediately.</body>
      <direction>Incoming</direction>
      <status>Read</status>
    </message>
    <message id="msg_304" deleted="true">
      <time>2026-08-26T02:05:00Z</time>
      <from>Device User</from>
      <to>Marcus 'Ghost' Wright</to>
      <app>Telegram</app>
      <body>Wiping the burner SIM card now. Meet at safehouse waypoint.</body>
      <direction>Outgoing</direction>
      <status>Sent</status>
    </message>
  </instant_messages>

  <locations>
    <location id="loc_401">
      <time>2026-08-25T20:00:00Z</time>
      <latitude>37.7749</latitude>
      <longitude>-122.4194</longitude>
      <accuracy>5.0</accuracy>
      <source>GPS Sensor</source>
      <address>Market Street &amp; 4th St, San Francisco, CA</address>
    </location>
    <location id="loc_402">
      <time>2026-08-26T01:50:00Z</time>
      <latitude>37.8080</latitude>
      <longitude>-122.4177</longitude>
      <accuracy>8.5</accuracy>
      <source>GPS Sensor</source>
      <address>Marina District Drop Point, Pier 39, SF</address>
    </location>
  </locations>

  <web_history>
    <entry id="web_501">
      <time>2026-08-25T19:40:00Z</time>
      <url>https://blockchain.info/tx/3b128fa99c</url>
      <title>Bitcoin Blockchain Transaction Explorer</title>
      <browser>Safari</browser>
      <search_term>BTC transaction verification</search_term>
    </entry>
    <entry id="web_502">
      <time>2026-08-25T21:15:00Z</time>
      <url>https://flightradar24.com/airport/sfo</url>
      <title>SFO Outbound Departures</title>
      <browser>Safari</browser>
    </entry>
  </web_history>

  <applications>
    <app id="app_601" name="Signal" identifier="org.thoughtcrime.securesms" version="6.42.0" install_date="2026-01-10T12:00:00Z" />
    <app id="app_602" name="Telegram" identifier="ph.telegra.Telegraph" version="10.2.1" install_date="2026-02-14T15:30:00Z" />
    <app id="app_603" name="WhatsApp" identifier="net.whatsapp.WhatsApp" version="24.3.75" install_date="2025-11-01T08:00:00Z" />
    <app id="app_604" name="ProtonMail" identifier="ch.protonmail.android" version="4.1.0" install_date="2026-03-05T19:00:00Z" />
  </applications>

  <system_events>
    <event id="sys_701" type="AIRPLANE_MODE_ON" time="2026-08-26T02:10:00Z" description="Cellular &amp; Wi-Fi radios disabled by user" />
    <event id="sys_702" type="SIM_CHANGE" time="2026-08-26T02:15:00Z" description="SIM Card ICCID removed and replaced" />
  </system_events>

  <deleted_records>
    <record id="del_801" type="message" time="2026-08-26T02:05:00Z">
      <content>Wiping the burner SIM card now. Meet at safehouse waypoint.</content>
      <recovery_source>SQLite WAL Journal (msgstore.db)</recovery_source>
    </record>
  </deleted_records>
</report>`;

  // Add primary XML report
  zip.file("report.xml", reportXmlContent);

  // Add simulated SQLite database structure & media files in evidence directories
  zip.file("evidence/databases/contacts2.db", new Uint8Array([0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66, 0x6f, 0x72, 0x6d, 0x61, 0x74, 0x20, 0x33, 0x00]));
  zip.file("evidence/databases/msgstore.db", new Uint8Array([0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66, 0x6f, 0x72, 0x6d, 0x61, 0x74, 0x20, 0x33, 0x00]));
  zip.file("evidence/media/surveillance_pier39.jpg", new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]));
  zip.file("evidence/media/voice_memo_01.mp3", new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00]));

  // Compute checksums for hashes.json
  const reportXmlHash = crypto.createHash("sha256").update(reportXmlContent).digest("hex");
  zip.file("hashes/sha256.json", JSON.stringify({
    "report.xml": reportXmlHash,
    "evidence/databases/msgstore.db": "a8f5c38912e742304918eeb6849921e102f9c445690b213c49a184f932840581",
    "evidence/media/surveillance_pier39.jpg": "e4d2847291a13b41295982847192841284719284712984712984712984712984"
  }, null, 2));

  const fixtureBuffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  
  const fixturesDir = path.resolve("./fixtures");
  if (!fs.existsSync(fixturesDir)) {
    fs.mkdirSync(fixturesDir, { recursive: true });
  }

  const outputPath = path.join(fixturesDir, "synthetic_case.ufdr");
  fs.writeFileSync(outputPath, fixtureBuffer);
  console.log(`[+] Synthetic UFDR fixture generated successfully: ${outputPath} (${fixtureBuffer.byteLength} bytes)`);

  return outputPath;
}

// Generate immediately if executed directly
if (process.argv[1]?.endsWith("generate_ufdr_fixture.js")) {
  generateSyntheticUfdr();
}
