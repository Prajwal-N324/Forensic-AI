import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";

async function generateBenchmarksPDF() {
  const mdPath = path.resolve("STATISTICAL_EVALUATION_AND_BENCHMARKS.md");
  const outputPath = path.resolve("ForensicAI_Evaluation_and_Statistical_Benchmarks.pdf");
  const publicOutputPath = path.resolve("public", "ForensicAI_Evaluation_and_Statistical_Benchmarks.pdf");

  if (!fs.existsSync(path.resolve("public"))) {
    fs.mkdirSync(path.resolve("public"), { recursive: true });
  }

  const content = fs.readFileSync(mdPath, "utf8");
  const lines = content.split("\n");

  const doc = new PDFDocument({
    size: "A4",
    bufferPages: true,
    margins: { top: 40, bottom: 40, left: 45, right: 45 },
    info: {
      Title: "ForensicAI — Statistical Evaluation, Models & Benchmarks",
      Author: "ForensicAI Research & Engineering Team",
      Subject: "Empirical Machine Learning Benchmarks & Mathematical Formulations"
    }
  });

  const writeStream = fs.createWriteStream(outputPath);
  const publicWriteStream = fs.createWriteStream(publicOutputPath);

  doc.pipe(writeStream);
  doc.pipe(publicWriteStream);

  // Styling
  const primaryColor = "#0f172a";
  const accentPurple = "#7c3aed";
  const accentEmerald = "#059669";
  const textDark = "#1e293b";
  const textMuted = "#64748b";
  const codeBg = "#f8fafc";

  // Top Header Banner
  doc.rect(45, 38, 505, 4).fill(accentPurple);
  doc.moveDown(0.5);

  doc.font("Helvetica-Bold")
     .fontSize(18)
     .fillColor(primaryColor)
     .text("ForensicAI — Statistical Evaluation & ML Benchmarks", { align: "left" });

  doc.font("Helvetica")
     .fontSize(10)
     .fillColor(textMuted)
     .text("Naïve Bayes, NER, TF-IDF, Cross-Correlation, Suspicion Scoring & Time Efficiency", { align: "left" });

  doc.moveDown(0.6);
  doc.strokeColor("#e2e8f0").lineWidth(1).moveTo(45, doc.y).lineTo(550, doc.y).stroke();
  doc.moveDown(0.6);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (!line) {
      doc.moveDown(0.25);
      continue;
    }

    if (line.startsWith("# ")) {
      continue;
    } else if (line.startsWith("## ")) {
      doc.moveDown(0.7);
      if (doc.y > 720) doc.addPage();
      const headingText = line.replace("## ", "");
      doc.font("Helvetica-Bold")
         .fontSize(13)
         .fillColor(accentPurple)
         .text(headingText);
      doc.moveDown(0.2);
      doc.strokeColor("#cbd5e1").lineWidth(0.5).moveTo(45, doc.y).lineTo(550, doc.y).stroke();
      doc.moveDown(0.3);
    } else if (line.startsWith("### ")) {
      doc.moveDown(0.4);
      if (doc.y > 730) doc.addPage();
      const subHeading = line.replace("### ", "");
      doc.font("Helvetica-Bold")
         .fontSize(10.5)
         .fillColor(primaryColor)
         .text(subHeading);
      doc.moveDown(0.15);
    } else if (line.startsWith("```")) {
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      const codeBlock = codeLines.join("\n");
      const blockHeight = Math.min(codeLines.length * 11 + 10, 180);

      if (doc.y + blockHeight > 740) {
        doc.addPage();
      }

      const startY = doc.y;
      doc.rect(45, startY, 505, blockHeight).fill(codeBg);

      doc.font("Courier")
         .fontSize(7.5)
         .fillColor("#334155")
         .text(codeBlock, 52, startY + 5, {
           width: 490,
           lineGap: 1.2
         });

      doc.y = startY + blockHeight + 4;
      doc.moveDown(0.2);
    } else if (line.startsWith("|")) {
      if (line.includes("---")) continue;
      const cells = line.split("|").filter((_, idx, arr) => idx > 0 && idx < arr.length - 1).map(c => c.trim().replace(/\*\*/g, ""));
      
      doc.font("Helvetica")
         .fontSize(8)
         .fillColor(textDark)
         .text(cells.join("   |   "), {
           indent: 8,
           lineGap: 1.8
         });
    } else if (line.startsWith("- ") || line.startsWith("* ") || /^\d+\.\s/.test(line)) {
      const bulletText = line.replace(/^[-*]\s+|\d+\.\s+/, "").replace(/\*\*/g, "");
      doc.font("Helvetica")
         .fontSize(9)
         .fillColor(textDark)
         .text(`• ${bulletText}`, {
           indent: 10,
           lineGap: 1.8
         });
    } else if (line.startsWith("$$") || line.startsWith("$$\\")) {
      const formula = line.replace(/\$\$/g, "").trim();
      doc.font("Courier-Oblique")
         .fontSize(8.5)
         .fillColor("#4338ca")
         .text(`[Formula]  ${formula}`, {
           indent: 14,
           lineGap: 2.5
         });
    } else {
      const cleanText = line.replace(/\*\*/g, "").replace(/\$/g, "");
      doc.font("Helvetica")
         .fontSize(9)
         .fillColor(textDark)
         .text(cleanText, {
           lineGap: 1.8
         });
    }
  }

  // Page Numbers
  const range = doc.bufferedPageRange();
  for (let p = 0; p < range.count; p++) {
    doc.switchToPage(p);
    doc.font("Helvetica")
       .fontSize(7.5)
       .fillColor(textMuted)
       .text(
         `ForensicAI Evaluation & Statistical Benchmarks — Page ${p + 1} of ${range.count}`,
         45,
         790,
         { align: "center", width: 505 }
       );
  }

  doc.end();

  return new Promise((resolve) => {
    writeStream.on("finish", () => {
      console.log(`[+] Evaluation PDF Generated at: ${outputPath}`);
      console.log(`[+] Web-accessible Evaluation PDF copied to: ${publicOutputPath}`);
      resolve({ outputPath, publicOutputPath });
    });
  });
}

generateBenchmarksPDF();
