import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export async function GET() {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = await getDb();
  const settings = await db.queryOne(
    'SELECT exam_title, duration_minutes, questions_per_exam, updated_at FROM examination_settings WHERE id = 1'
  );

  return NextResponse.json({ settings });
}

export async function PUT(req: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const examTitle =
    typeof body.exam_title === 'string' && body.exam_title.trim().length >= 3
      ? body.exam_title.trim()
      : 'Module 4 – Software Project Management Examination';
  const durationMinutes = Math.min(180, Math.max(5, Number(body.duration_minutes) || 30));
  const questionsPerExam = Math.min(98, Math.max(5, Number(body.questions_per_exam) || 30));

  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE examination_settings
     SET exam_title = ?, duration_minutes = ?, questions_per_exam = ?, updated_at = ?
     WHERE id = 1`,
    [examTitle, durationMinutes, questionsPerExam, now]
  );

  return NextResponse.json({
    success: true,
    settings: { exam_title: examTitle, duration_minutes: durationMinutes, questions_per_exam: questionsPerExam, updated_at: now },
  });
}
