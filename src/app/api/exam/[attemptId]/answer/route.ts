import { NextRequest, NextResponse } from 'next/server';
import { getStudentSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { finalizeAttempt } from '@/lib/exam';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ attemptId: string }> }
) {
  const session = await getStudentSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { attemptId } = await context.params;
  const body = await req.json();
  const assignedId = typeof body.assignedId === 'string' ? body.assignedId : '';
  const selectedOption =
    body.selectedOption === null
      ? null
      : typeof body.selectedOption === 'string' && ['A', 'B', 'C', 'D'].includes(body.selectedOption)
        ? body.selectedOption
        : undefined;

  if (!assignedId || selectedOption === undefined) {
    return NextResponse.json({ error: 'Invalid answer payload.' }, { status: 400 });
  }

  const db = await getDb();
  const attempt = await db.queryOne<{
    id: string;
    status: string;
    expires_at: string;
  }>('SELECT id, status, expires_at FROM examination_attempts WHERE id = ? AND student_id = ?', [
    attemptId,
    session.studentId,
  ]);

  if (!attempt) {
    return NextResponse.json({ error: 'Attempt not found.' }, { status: 404 });
  }

  if (attempt.status !== 'ACTIVE') {
    return NextResponse.json({ error: 'Examination is already closed.' }, { status: 409 });
  }

  if (new Date() > new Date(attempt.expires_at)) {
    await finalizeAttempt(db, attempt.id, 'COMPLETED', 'Time expired');
    return NextResponse.json({ error: 'Time expired. Examination submitted.', expired: true }, { status: 409 });
  }

  const now = new Date().toISOString();
  await db.execute(
    `UPDATE assigned_questions
     SET selected_option = ?, answered_at = ?
     WHERE id = ? AND attempt_id = ? AND student_id = ?`,
    [selectedOption, now, assignedId, attemptId, session.studentId]
  );

  await db.execute('UPDATE examination_attempts SET last_heartbeat_at = ? WHERE id = ?', [
    now,
    attemptId,
  ]);

  return NextResponse.json({ success: true, savedAt: now });
}
