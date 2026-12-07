import { NextRequest, NextResponse } from 'next/server';
import { getStudentSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { finalizeAttempt } from '@/lib/exam';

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
    student_id: string;
    exam_code: string;
    status: string;
    started_at: string;
    expires_at: string;
    duration_minutes: number;
    total_questions: number;
  }>('SELECT * FROM examination_attempts WHERE id = ? AND student_id = ?', [
    attemptId,
    session.studentId,
  ]);

  if (!attempt) {
    return NextResponse.json({ error: 'Examination attempt not found.' }, { status: 404 });
  }

  // Auto-submit if timer expired
  if (attempt.status === 'ACTIVE' && new Date() > new Date(attempt.expires_at)) {
    await finalizeAttempt(db, attempt.id, 'COMPLETED', 'Time expired');
    return NextResponse.json({
      status: 'COMPLETED',
      redirect: `/result/${attempt.id}`,
    });
  }

  if (attempt.status !== 'ACTIVE') {
    return NextResponse.json({
      status: attempt.status,
      redirect: `/result/${attempt.id}`,
    });
  }

  const rows = await db.query<{
    assigned_id: string;
    question_order: number;
    option_order_json: string;
    selected_option: string | null;
    question_text: string;
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
  }>(
    `SELECT aq.id as assigned_id, aq.question_order, aq.option_order_json, aq.selected_option,
            q.question_text, q.option_a, q.option_b, q.option_c, q.option_d
     FROM assigned_questions aq
     JOIN questions q ON q.id = aq.question_id
     WHERE aq.attempt_id = ?
     ORDER BY aq.question_order ASC`,
    [attempt.id]
  );

  const displayLabels = ['A', 'B', 'C', 'D'] as const;
  const questions = rows.map((r) => {
    const order: string[] = JSON.parse(r.option_order_json);
    const optionMap: Record<string, string> = {
      A: r.option_a,
      B: r.option_b,
      C: r.option_c,
      D: r.option_d,
    };
    const options = order.map((origKey, idx) => ({
      displayKey: displayLabels[idx],
      originalKey: origKey,
      text: optionMap[origKey],
    }));

    return {
      assignedId: r.assigned_id,
      questionOrder: r.question_order,
      questionText: r.question_text,
      selectedOption: r.selected_option,
      options,
    };
  });

  const remainingSeconds = Math.max(
    0,
    Math.floor((new Date(attempt.expires_at).getTime() - Date.now()) / 1000)
  );

  return NextResponse.json({
    status: 'ACTIVE',
    attempt: {
      id: attempt.id,
      examCode: attempt.exam_code,
      startedAt: attempt.started_at,
      expiresAt: attempt.expires_at,
      durationMinutes: attempt.duration_minutes,
      totalQuestions: attempt.total_questions,
      remainingSeconds,
    },
    student: {
      name: session.name,
      usn: session.usn,
    },
    questions,
  });
}
