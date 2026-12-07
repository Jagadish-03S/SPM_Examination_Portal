import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getAdminSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ studentId: string }> }
) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { studentId } = await context.params;
  const db = await getDb();

  const student = await db.queryOne<{
    id: string;
    name: string;
    usn: string;
    created_at: string;
  }>('SELECT id, name, usn, created_at FROM students WHERE id = ?', [studentId]);

  if (!student) {
    return NextResponse.json({ error: 'Student not found.' }, { status: 404 });
  }

  const attempts = await db.query<{
    id: string;
    exam_code: string;
    status: string;
    started_at: string;
    submitted_at: string | null;
    duration_minutes: number;
    total_questions: number;
    attempted_count: number;
    correct_count: number;
    incorrect_count: number;
    unanswered_count: number;
    score: number;
    percentage: number;
    termination_reason: string | null;
  }>('SELECT * FROM examination_attempts WHERE student_id = ? ORDER BY started_at DESC', [
    studentId,
  ]);

  const violations = await db.query<{
    id: string;
    attempt_id: string;
    violation_type: string;
    details: string | null;
    attempt_status: string;
    created_at: string;
  }>('SELECT * FROM violation_records WHERE student_id = ? ORDER BY created_at DESC', [studentId]);

  const attemptDetails = await Promise.all(
    attempts.map(async (a) => {
      const questions = await db.query<{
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
        [a.id]
      );
      return { ...a, questions };
    })
  );

  return NextResponse.json({
    student,
    attempts: attemptDetails,
    violations,
  });
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ studentId: string }> }
) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { studentId } = await context.params;
  const db = await getDb();

  await db.execute('DELETE FROM assigned_questions WHERE student_id = ?', [studentId]);
  await db.execute(
    `INSERT INTO audit_logs (id, actor_type, actor_id, action, details, created_at)
     VALUES (?, 'admin', ?, 'RESET_QUESTION_HISTORY', ?, ?)`,
    [
      crypto.randomUUID(),
      admin.adminId,
      `Reset question history for student ${studentId}`,
      new Date().toISOString(),
    ]
  );

  return NextResponse.json({ success: true, message: 'Student question history reset.' });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ studentId: string }> }
) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { studentId } = await context.params;
  const db = await getDb();

  await db.transaction(async (tx) => {
    await tx.execute('DELETE FROM violation_records WHERE student_id = ?', [studentId]);
    await tx.execute('DELETE FROM assigned_questions WHERE student_id = ?', [studentId]);
    await tx.execute('DELETE FROM examination_attempts WHERE student_id = ?', [studentId]);
    await tx.execute('DELETE FROM students WHERE id = ?', [studentId]);
    await tx.execute(
      `INSERT INTO audit_logs (id, actor_type, actor_id, action, details, created_at)
       VALUES (?, 'admin', ?, 'DELETE_STUDENT', ?, ?)`,
      [
        crypto.randomUUID(),
        admin.adminId,
        `Deleted student ${studentId} and all associated records`,
        new Date().toISOString(),
      ]
    );
  });

  return NextResponse.json({ success: true, message: 'Student deleted successfully.' });
}
