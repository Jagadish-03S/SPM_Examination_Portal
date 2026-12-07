import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import {
  generateAdminResultsPdf,
  generateAdminViolationsPdf,
  generateAnswerKeyPdf,
} from '@/lib/pdf';

export async function GET(req: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const type = req.nextUrl.searchParams.get('type') || 'all_results';
  const attemptId = req.nextUrl.searchParams.get('attemptId');
  const db = await getDb();

  if (type === 'violations') {
    const rows = await db.query<{
      student_name: string;
      usn: string;
      violation_type: string;
      details: string | null;
      attempt_status: string;
      created_at: string;
    }>('SELECT * FROM violation_records ORDER BY created_at DESC');

    const pdf = await generateAdminViolationsPdf(
      rows.map((r) => ({
        studentName: r.student_name,
        usn: r.usn,
        violationType: r.violation_type,
        details: r.details,
        attemptStatus: r.attempt_status,
        createdAt: r.created_at,
      }))
    );

    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="SPM_Violation_Report.pdf"',
      },
    });
  }

  if (type === 'student_detail' && attemptId) {
    const attempt = await db.queryOne<{
      id: string;
      student_id: string;
      exam_code: string;
      status: string;
      total_questions: number;
      correct_count: number;
      incorrect_count: number;
      unanswered_count: number;
      score: number;
      percentage: number;
      submitted_at: string | null;
    }>('SELECT * FROM examination_attempts WHERE id = ?', [attemptId]);

    if (!attempt) {
      return NextResponse.json({ error: 'Attempt not found.' }, { status: 404 });
    }

    const student = await db.queryOne<{ name: string; usn: string }>(
      'SELECT name, usn FROM students WHERE id = ?',
      [attempt.student_id]
    );
    const settings = await db.queryOne<{ exam_title: string }>(
      'SELECT exam_title FROM examination_settings WHERE id = 1'
    );
    const rows = await db.query<{
      question_order: number;
      selected_option: string | null;
      is_correct: number;
      question_text: string;
      option_a: string;
      option_b: string;
      option_c: string;
      option_d: string;
      correct_option: string;
    }>(
      `SELECT aq.question_order, aq.selected_option, aq.is_correct,
              q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option
       FROM assigned_questions aq
       JOIN questions q ON q.id = aq.question_id
       WHERE aq.attempt_id = ?
       ORDER BY aq.question_order ASC`,
      [attempt.id]
    );

    const pdf = await generateAnswerKeyPdf({
      examTitle: settings?.exam_title ?? 'Module 4 – Software Project Management Examination',
      studentName: student?.name ?? 'Unknown',
      usn: student?.usn ?? 'Unknown',
      examCode: attempt.exam_code,
      attemptStatus: attempt.status,
      totalQuestions: attempt.total_questions,
      correctCount: attempt.correct_count,
      incorrectCount: attempt.incorrect_count,
      unansweredCount: attempt.unanswered_count,
      score: attempt.score,
      percentage: attempt.percentage,
      submittedAt: attempt.submitted_at ?? new Date().toISOString(),
      questions: rows.map((r) => ({
        questionNumber: r.question_order,
        questionText: r.question_text,
        options: [
          { key: 'A', text: r.option_a },
          { key: 'B', text: r.option_b },
          { key: 'C', text: r.option_c },
          { key: 'D', text: r.option_d },
        ],
        selectedOption: r.selected_option,
        correctOption: r.correct_option,
        status: !r.selected_option ? 'Unanswered' : r.is_correct ? 'Correct' : 'Incorrect',
      })),
    });

    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="Student_Report_${student?.usn ?? 'student'}_${attempt.exam_code}.pdf"`,
      },
    });
  }

  // Default: all_results
  const rows = await db.query<{
    name: string;
    usn: string;
    exam_code: string;
    status: string;
    score: number;
    total_questions: number;
    percentage: number;
    started_at: string;
  }>(
    `SELECT s.name, s.usn, ea.exam_code, ea.status, ea.score, ea.total_questions, ea.percentage, ea.started_at
     FROM examination_attempts ea
     JOIN students s ON s.id = ea.student_id
     ORDER BY ea.started_at DESC`
  );

  const pdf = await generateAdminResultsPdf(
    rows.map((r) => ({
      name: r.name,
      usn: r.usn,
      examCode: r.exam_code,
      status: r.status,
      score: r.score,
      totalQuestions: r.total_questions,
      percentage: r.percentage,
      startedAt: r.started_at,
    }))
  );

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="SPM_All_Student_Results.pdf"',
    },
  });
}
