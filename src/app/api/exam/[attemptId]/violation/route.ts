import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getStudentSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { finalizeAttempt } from '@/lib/exam';

const VALID_TYPES = ['TAB_SWITCH', 'WINDOW_BLUR', 'FULLSCREEN_EXIT', 'PAGE_UNLOAD'] as const;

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
  const violationType = VALID_TYPES.includes(body.violationType)
    ? body.violationType
    : 'TAB_SWITCH';
  const details = typeof body.details === 'string' ? body.details.slice(0, 300) : '';
  const terminate = Boolean(body.terminate);

  const db = await getDb();
  const attempt = await db.queryOne<{
    id: string;
    status: string;
  }>('SELECT id, status FROM examination_attempts WHERE id = ? AND student_id = ?', [
    attemptId,
    session.studentId,
  ]);

  if (!attempt) {
    return NextResponse.json({ error: 'Attempt not found.' }, { status: 404 });
  }

  const now = new Date().toISOString();
  const nextStatus = terminate && attempt.status === 'ACTIVE' ? 'TERMINATED' : attempt.status;

  await db.execute(
    `INSERT INTO violation_records (
      id, attempt_id, student_id, student_name, usn, violation_type, details, attempt_status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      attempt.id,
      session.studentId,
      session.name,
      session.usn,
      violationType,
      details,
      nextStatus,
      now,
    ]
  );

  if (terminate && attempt.status === 'ACTIVE') {
    const finalized = await finalizeAttempt(
      db,
      attempt.id,
      'TERMINATED',
      `Security violation: ${violationType}`
    );
    return NextResponse.json({
      terminated: true,
      attempt: finalized,
    });
  }

  return NextResponse.json({ recorded: true, terminated: false });
}
