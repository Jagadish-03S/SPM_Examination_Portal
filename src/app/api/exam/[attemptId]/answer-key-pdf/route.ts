import { NextRequest, NextResponse } from 'next/server';
import { getStudentSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { generateAnswerKeyPdf } from '@/lib/pdf';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ attemptId: string }> }
) {
  const session = await getStudentSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { attemptId } = await context.params;
  const db = await getDb();

  const attempt = await db.queryOne<{
    id: string;
    exam_code: string;
    status: string;
    total_questions: number;
    correct_count: number;
    incorrect_count: number;
    unanswered_count: number;
    score: number;
    percentage: number;
    submitted_at: string | null;
  }>('SELECT * FROM examination_attempts WHERE id = ? AND student_id = ?', [
    attemptId,
    session.studentId,
  ]);

  if (!attempt || attempt.status === 'ACTIVE') {
    return NextResponse.json({ error: 'Answer key not available.' }, { status: 404 });
  }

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

  const pdfBuffer = await generateAnswerKeyPdf({
    examTitle: settings?.exam_title ?? 'Module 4 – Software Project Management Examination',
    studentName: session.name,
    usn: session.usn,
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

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="Answer_Key_${session.usn}_${attempt.exam_code}.pdf"`,
    },
  });
}
