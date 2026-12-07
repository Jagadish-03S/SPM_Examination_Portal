import PDFDocument from 'pdfkit';

export interface AnswerKeyQuestionItem {
  questionNumber: number;
  questionText: string;
  options: { key: string; text: string }[];
  selectedOption: string | null;
  correctOption: string;
  status: 'Correct' | 'Incorrect' | 'Unanswered';
}

export interface AnswerKeyPdfInput {
  examTitle: string;
  studentName: string;
  usn: string;
  examCode: string;
  attemptStatus: string;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  score: number;
  percentage: number;
  submittedAt: string;
  questions: AnswerKeyQuestionItem[];
}

function collectPdfBuffer(buildFn: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      bufferPages: true,
      info: {
        Title: 'Module 4 – Software Project Management Examination',
        Author: 'SPM Examination Portal',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    buildFn(doc);

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc
        .fontSize(8)
        .fillColor('#64748b')
        .text(
          `Page ${i + 1} of ${range.count}  |  Module 4 – Software Project Management Examination Portal`,
          48,
          doc.page.height - 32,
          { align: 'center', width: doc.page.width - 96 }
        );
    }

    doc.end();
  });
}

export async function generateAnswerKeyPdf(data: AnswerKeyPdfInput): Promise<Buffer> {
  return collectPdfBuffer((doc) => {
    // Header Banner
    doc.rect(48, 42, doc.page.width - 96, 62).fill('#0f172a');
    doc
      .fillColor('#f8fafc')
      .fontSize(15)
      .font('Helvetica-Bold')
      .text(data.examTitle, 64, 54, { width: doc.page.width - 128 });
    doc
      .fillColor('#cbd5e1')
      .fontSize(10)
      .font('Helvetica')
      .text(`Official Individual Answer Key  •  Exam ID: ${data.examCode}`, 64, 78);

    doc.moveDown(2.2);
    doc.y = 118;

    // Student Info Box
    doc.rect(48, doc.y, doc.page.width - 96, 56).fill('#f8fafc').stroke('#cbd5e1');
    const infoY = doc.y + 10;
    doc.fillColor('#0f172a').fontSize(10).font('Helvetica-Bold').text(`Student: ${data.studentName}`, 60, infoY);
    doc.font('Helvetica').text(`USN: ${data.usn}`, 60, infoY + 18);
    doc.text(`Status: ${data.attemptStatus}`, 320, infoY);
    doc.text(`Score: ${data.score} / ${data.totalQuestions} (${data.percentage}%)`, 320, infoY + 18);

    doc.y = infoY + 54;

    // Questions
    for (const q of data.questions) {
      if (doc.y > doc.page.height - 150) {
        doc.addPage();
      }

      doc
        .fillColor('#0f172a')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(`Q${q.questionNumber}. ${q.questionText}`, 48, doc.y, {
          width: doc.page.width - 96,
        });
      doc.moveDown(0.3);

      for (const opt of q.options) {
        const isCorrect = opt.key === q.correctOption;
        const isSelected = opt.key === q.selectedOption;
        let prefix = `   ${opt.key}) `;
        let color = '#334155';
        if (isCorrect) {
          color = '#15803d';
          prefix = `   ${opt.key}) `;
        } else if (isSelected && !isCorrect) {
          color = '#b91c1c';
        }
        doc
          .fillColor(color)
          .font(isCorrect || isSelected ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(9.5)
          .text(`${prefix}${opt.text}${isCorrect ? '  [Correct Answer]' : ''}${isSelected ? '  [Your Selection]' : ''}`, {
            width: doc.page.width - 108,
          });
      }

      const statusColor =
        q.status === 'Correct' ? '#15803d' : q.status === 'Incorrect' ? '#b91c1c' : '#64748b';
      doc
        .moveDown(0.2)
        .fillColor(statusColor)
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(
          `Result: ${q.status}   |   Your Answer: ${q.selectedOption ?? 'None'}   |   Correct Answer: ${q.correctOption}`
        );

      doc.moveDown(0.6);
      doc
        .moveTo(48, doc.y)
        .lineTo(doc.page.width - 48, doc.y)
        .strokeColor('#e2e8f0')
        .stroke();
      doc.moveDown(0.6);
    }

    // Final Summary
    if (doc.y > doc.page.height - 140) {
      doc.addPage();
    }
    doc.rect(48, doc.y, doc.page.width - 96, 86).fill('#0f172a');
    const sumY = doc.y + 12;
    doc.fillColor('#fbbf24').font('Helvetica-Bold').fontSize(11).text('FINAL EXAMINATION SUMMARY', 62, sumY);
    doc
      .fillColor('#f8fafc')
      .font('Helvetica')
      .fontSize(10)
      .text(`Student: ${data.studentName} (${data.usn})`, 62, sumY + 20)
      .text(
        `Total Marks: ${data.score} / ${data.totalQuestions}   |   Percentage: ${data.percentage}%`,
        62,
        sumY + 36
      )
      .text(
        `Correct: ${data.correctCount}   |   Incorrect: ${data.incorrectCount}   |   Unanswered: ${data.unansweredCount}`,
        62,
        sumY + 52
      );
  });
}

export async function generateAdminResultsPdf(
  rows: {
    name: string;
    usn: string;
    examCode: string;
    status: string;
    score: number;
    totalQuestions: number;
    percentage: number;
    startedAt: string;
  }[]
): Promise<Buffer> {
  return collectPdfBuffer((doc) => {
    doc.rect(48, 42, doc.page.width - 96, 52).fill('#0f172a');
    doc
      .fillColor('#f8fafc')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text('Module 4 – SPM Examination Results Report', 62, 54);
    doc
      .fillColor('#cbd5e1')
      .font('Helvetica')
      .fontSize(9.5)
      .text(`Generated: ${new Date().toLocaleString()}  •  Total Records: ${rows.length}`, 62, 74);

    doc.y = 112;

    for (const r of rows) {
      if (doc.y > doc.page.height - 70) doc.addPage();
      doc
        .fillColor('#0f172a')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(`${r.name} (${r.usn}) — ${r.examCode}`, 48, doc.y);
      doc
        .fillColor('#334155')
        .font('Helvetica')
        .fontSize(9)
        .text(
          `Status: ${r.status}  |  Score: ${r.score}/${r.totalQuestions} (${r.percentage}%)  |  Date: ${new Date(r.startedAt).toLocaleString()}`
        );
      doc.moveDown(0.5);
      doc.moveTo(48, doc.y).lineTo(doc.page.width - 48, doc.y).strokeColor('#e2e8f0').stroke();
      doc.moveDown(0.5);
    }
  });
}

export async function generateAdminViolationsPdf(
  rows: {
    studentName: string;
    usn: string;
    violationType: string;
    details: string | null;
    attemptStatus: string;
    createdAt: string;
  }[]
): Promise<Buffer> {
  return collectPdfBuffer((doc) => {
    doc.rect(48, 42, doc.page.width - 96, 52).fill('#7f1d1d');
    doc
      .fillColor('#f8fafc')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text('Module 4 – SPM Examination Violation Report', 62, 54);
    doc
      .fillColor('#fecaca')
      .font('Helvetica')
      .fontSize(9.5)
      .text(`Generated: ${new Date().toLocaleString()}  •  Total Violations: ${rows.length}`, 62, 74);

    doc.y = 112;

    for (const v of rows) {
      if (doc.y > doc.page.height - 70) doc.addPage();
      doc
        .fillColor('#0f172a')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(`${v.studentName} (${v.usn}) — ${v.violationType}`, 48, doc.y);
      doc
        .fillColor('#334155')
        .font('Helvetica')
        .fontSize(9)
        .text(
          `Attempt Status: ${v.attemptStatus}  |  Time: ${new Date(v.createdAt).toLocaleString()}${v.details ? `  |  ${v.details}` : ''}`
        );
      doc.moveDown(0.5);
      doc.moveTo(48, doc.y).lineTo(doc.page.width - 48, doc.y).strokeColor('#e2e8f0').stroke();
      doc.moveDown(0.5);
    }
  });
}
