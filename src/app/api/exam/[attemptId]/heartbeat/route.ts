import { NextRequest, NextResponse } from 'next/server';
import { getStudentSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { finalizeAttempt } from '@/lib/exam';

export async function POST(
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
    return NextResponse.json({ status: attempt.status, active: false });
  }

  if (new Date() > new Date(attempt.expires_at)) {
    await finalizeAttempt(db, attempt.id, 'COMPLETED', 'Time expired');
    return NextResponse.json({ status: 'COMPLETED', active: false, expired: true });
  }

  const now = new Date().toISOString();
  await db.execute('UPDATE examination_attempts SET last_heartbeat_at = ? WHERE id = ?', [
    now,
    attempt.id,
  ]);

  const remainingSeconds = Math.max(
    0,
    Math.floor((new Date(attempt.expires_at).getTime() - Date.now()) / 1000)
  );

  return NextResponse.json({ status: 'ACTIVE', active: true, remainingSeconds });
}
