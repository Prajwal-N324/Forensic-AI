import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";

async function generatePDF() {
  const mdPath = path.resolve("PROJECT_TECHNICAL_SPECIFICATION.md");
  const outputPath = path.resolve("ForensicAI_Technical_Specification.pdf");
  const publicOutputPath = path.resolve("public", "ForensicAI_Technical_Specification.pdf");

  if (!fs.existsSync(path.resolve("public"))) {
    fs.mkdirSync(path.resolve("public"), { recursive: true });
  }

  const content = fs.readFileSync(mdPath, "utf8");
  const lines = content.split("\n");

  const doc = new PDFDocument({
    size: "A4",
    bufferPages: true,
    margins: { top: 45, bottom: 45, left: 45, right: 45 },
    info: {
      Title: "ForensicAI — Technical Specification, Models, Algorithms & Architecture",
      Author: "ForensicAI Engineering Team",
      Subject: "Digital Forensics & Artificial Intelligence Technical Documentation"
    }
  });

  const writeStream = fs.createWriteStream(outputPath);
  const publicWriteStream = fs.createWriteStream(publicOutputPath);

  doc.pipe(writeStream);
  doc.pipe(publicWriteStream);

  // Styling Constants
  const primaryColor = "#0f172a";
  const accentBlue = "#2563eb";
  const accentEmerald = "#059669";
  const textDark = "#1e293b";
  const textMuted = "#64748b";
  const codeBg = "#f1f5f9";

  // Header Banner
  doc.rect(45, 40, 505, 4)
     .fill(accentBlue);

  doc.moveDown(0.5);
  doc.font("Helvetica-Bold")
     .fontSize(20)
     .fillColor(primaryColor)
     .text("ForensicAI — Technical Specification", { align: "left" });

  doc.font("Helvetica")
     .fontSize(11)
     .fillColor(textMuted)
     .text("Models, Forensic Algorithms, Mathematical Formulations & Architecture", { align: "left" });

  doc.moveDown(0.8);
  doc.strokeColor("#e2e8f0").lineWidth(1).moveTo(45, doc.y).lineTo(550, doc.y).stroke();
  doc.moveDown(0.8);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (!line) {
      doc.moveDown(0.3);
      continue;
    }

    if (line.startsWith("# ")) {
      // Skip main title since we drew custom header
      continue;
    } else if (line.startsWith("## ")) {
      doc.moveDown(0.8);
      // Section Heading
      const headingText = line.replace("## ", "");
      doc.font("Helvetica-Bold")
         .fontSize(14)
         .fillColor(accentBlue)
         .text(headingText);
      doc.moveDown(0.3);
      doc.strokeColor("#cbd5e1").lineWidth(0.5).moveTo(45, doc.y).lineTo(550, doc.y).stroke();
      doc.moveDown(0.4);
    } else if (line.startsWith("### ")) {
      doc.moveDown(0.5);
      const subHeading = line.replace("### ", "");
      doc.font("Helvetica-Bold")
         .fontSize(11.5)
         .fillColor(primaryColor)
         .text(subHeading);
      doc.moveDown(0.2);
    } else if (line.startsWith("#### ")) {
      doc.moveDown(0.3);
      const subSub = line.replace("#### ", "");
      doc.font("Helvetica-Bold")
         .fontSize(10)
         .fillColor(accentEmerald)
         .text(subSub);
      doc.moveDown(0.2);
    } else if (line.startsWith("```")) {
      // Code block
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      const codeBlock = codeLines.join("\n");
      const blockHeight = Math.min(codeLines.length * 12 + 12, 200);

      // Check page overflow
      if (doc.y + blockHeight > 750) {
        doc.addPage();
      }

      const startY = doc.y;
      doc.rect(45, startY, 505, blockHeight)
         .fill(codeBg);

      doc.font("Courier")
         .fontSize(8)
         .fillColor("#334155")
         .text(codeBlock, 52, startY + 6, {
           width: 490,
           lineGap: 1.5
         });

      doc.y = startY + blockHeight + 6;
      doc.moveDown(0.3);
    } else if (line.startsWith("|")) {
      // Table Row
      if (line.includes("---")) continue; // Skip divider row
      const cells = line.split("|").filter((_, idx, arr) => idx > 0 && idx < arr.length - 1).map(c => c.trim().replace(/\*\*/g, ""));
      
      doc.font("Helvetica")
         .fontSize(8.5)
         .fillColor(textDark)
         .text(cells.join("   |   "), {
           indent: 10,
           lineGap: 2
         });
    } else if (line.startsWith("- ") || line.startsWith("* ") || /^\d+\.\s/.test(line)) {
      // Bullet item
      const bulletText = line.replace(/^[-*]\s+|\d+\.\s+/, "").replace(/\*\*/g, "");
      doc.font("Helvetica")
         .fontSize(9.5)
         .fillColor(textDark)
         .text(`• ${bulletText}`, {
           indent: 12,
           lineGap: 2
         });
    } else if (line.startsWith("$$") || line.startsWith("$$\\")) {
      // Math formula
      const formula = line.replace(/\$\$/g, "").trim();
      doc.font("Courier-Oblique")
         .fontSize(9)
         .fillColor("#1e40af")
         .text(`[Formula]  ${formula}`, {
           indent: 16,
           lineGap: 3
         });
    } else {
      // Regular paragraph
      const cleanText = line.replace(/\*\*/g, "").replace(/\$/g, "");
      doc.font("Helvetica")
         .fontSize(9.5)
         .fillColor(textDark)
         .text(cleanText, {
           lineGap: 2
         });
    }
  }

  // Page Numbers
  const range = doc.bufferedPageRange();
  for (let p = 0; p < range.count; p++) {
    doc.switchToPage(p);
    doc.font("Helvetica")
       .fontSize(8)
       .fillColor(textMuted)
       .text(
         `ForensicAI Technical Specification — Page ${p + 1} of ${range.count}`,
         45,
         780,
         { align: "center", width: 505 }
       );
  }

  doc.end();

  return new Promise((resolve) => {
    writeStream.on("finish", () => {
      console.log(`[+] PDF Generated successfully at: ${outputPath}`);
      console.log(`[+] Web-accessible PDF copied to: ${publicOutputPath}`);
      resolve({ outputPath, publicOutputPath });
    });
  });
}

generatePDF();
