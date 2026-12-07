import { NextResponse } from 'next/server';
import { getStudentSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { finalizeAttempt } from '@/lib/exam';

export async function GET() {
  const session = await getStudentSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = await getDb();
  const settings = await db.queryOne<{
    exam_title: string;
    duration_minutes: number;
    questions_per_exam: number;
  }>('SELECT exam_title, duration_minutes, questions_per_exam FROM examination_settings WHERE id = 1');

  // Check for any active attempt and auto-finalize if expired
  const activeAttempt = await db.queryOne<{
    id: string;
    exam_code: string;
    expires_at: string;
    started_at: string;
  }>(
    `SELECT id, exam_code, expires_at, started_at
     FROM examination_attempts
     WHERE student_id = ? AND status = 'ACTIVE'
     ORDER BY started_at DESC LIMIT 1`,
    [session.studentId]
  );

  let validActiveAttempt = activeAttempt;
  if (activeAttempt && new Date() > new Date(activeAttempt.expires_at)) {
    await finalizeAttempt(db, activeAttempt.id, 'COMPLETED', 'Time expired');
    validActiveAttempt = null;
  }

  const attempts = await db.query<{
    id: string;
    exam_code: string;
    status: string;
    score: number;
    percentage: number;
    total_questions: number;
    started_at: string;
    submitted_at: string | null;
  }>(
    `SELECT id, exam_code, status, score, percentage, total_questions, started_at, submitted_at
     FROM examination_attempts
     WHERE student_id = ?
     ORDER BY started_at DESC`,
    [session.studentId]
  );

  const usedRow = await db.queryOne<{ cnt: number }>(
    'SELECT COUNT(DISTINCT question_id) as cnt FROM assigned_questions WHERE student_id = ?',
    [session.studentId]
  );
  const usedCount = Number(usedRow?.cnt ?? 0);
  const totalBankRow = await db.queryOne<{ cnt: number }>('SELECT COUNT(*) as cnt FROM questions');
  const totalBank = Number(totalBankRow?.cnt ?? 98);
  const remainingUnseen = Math.max(0, totalBank - usedCount);

  return NextResponse.json({
    student: {
      id: session.studentId,
      name: session.name,
      usn: session.usn,
    },
    settings: settings ?? {
      exam_title: 'Module 4 – Software Project Management Examination',
      duration_minutes: 30,
      questions_per_exam: 30,
    },
    activeAttempt: validActiveAttempt,
    attempts,
    remainingUnseenQuestions: remainingUnseen,
  });
}
