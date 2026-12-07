import { NextRequest, NextResponse } from 'next/server';
import { getStudentSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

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
    attempted_count: number;
    correct_count: number;
    incorrect_count: number;
    unanswered_count: number;
    score: number;
    percentage: number;
    started_at: string;
    submitted_at: string | null;
    termination_reason: string | null;
  }>('SELECT * FROM examination_attempts WHERE id = ? AND student_id = ?', [
    attemptId,
    session.studentId,
  ]);

  if (!attempt) {
    return NextResponse.json({ error: 'Result not found.' }, { status: 404 });
  }

  if (attempt.status === 'ACTIVE') {
    return NextResponse.json({ error: 'Examination is still in progress.' }, { status: 409 });
  }

  return NextResponse.json({
    student: {
      name: session.name,
      usn: session.usn,
    },
    result: {
      id: attempt.id,
      examCode: attempt.exam_code,
      status: attempt.status,
      totalQuestions: attempt.total_questions,
      attemptedCount: attempt.attempted_count,
      correctCount: attempt.correct_count,
      incorrectCount: attempt.incorrect_count,
      unansweredCount: attempt.unanswered_count,
      score: attempt.score,
      percentage: attempt.percentage,
      startedAt: attempt.started_at,
      submittedAt: attempt.submitted_at,
      terminationReason: attempt.termination_reason,
    },
  });
}
