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

  const attempt = await db.queryOne<{ id: string }>(
    'SELECT id FROM examination_attempts WHERE id = ? AND student_id = ?',
    [attemptId, session.studentId]
  );

  if (!attempt) {
    return NextResponse.json({ error: 'Attempt not found.' }, { status: 404 });
  }

  const finalized = await finalizeAttempt(db, attemptId, 'COMPLETED');
  return NextResponse.json({ success: true, attempt: finalized });
}
