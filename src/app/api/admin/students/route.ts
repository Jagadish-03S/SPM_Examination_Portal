import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export async function GET(req: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const search = req.nextUrl.searchParams.get('q')?.trim().toLowerCase() || '';
  const statusFilter = req.nextUrl.searchParams.get('status')?.trim().toUpperCase() || 'ALL';

  const db = await getDb();

  const students = await db.query<{
    id: string;
    name: string;
    usn: string;
    created_at: string;
  }>('SELECT id, name, usn, created_at FROM students ORDER BY created_at DESC');

  const attempts = await db.query<{
    id: string;
    student_id: string;
    exam_code: string;
    status: string;
    score: number;
    percentage: number;
    total_questions: number;
    started_at: string;
    submitted_at: string | null;
  }>('SELECT * FROM examination_attempts ORDER BY started_at DESC');

  const attemptsByStudent = new Map<string, typeof attempts>();
  for (const a of attempts) {
    const list = attemptsByStudent.get(a.student_id) ?? [];
    list.push(a);
    attemptsByStudent.set(a.student_id, list);
  }

  let records = students.map((s) => {
    const sAttempts = attemptsByStudent.get(s.id) ?? [];
    const latest = sAttempts[0] ?? null;
    return {
      studentId: s.id,
      name: s.name,
      usn: s.usn,
      attemptsCount: sAttempts.length,
      latestAttemptId: latest?.id ?? null,
      latestExamCode: latest?.exam_code ?? null,
      score: latest?.score ?? 0,
      totalQuestions: latest?.total_questions ?? 30,
      percentage: latest?.percentage ?? 0,
      status: latest?.status ?? 'NOT_STARTED',
      date: latest?.started_at ?? s.created_at,
    };
  });

  if (search) {
    records = records.filter(
      (r) => r.name.toLowerCase().includes(search) || r.usn.toLowerCase().includes(search)
    );
  }

  if (statusFilter !== 'ALL') {
    records = records.filter((r) => r.status === statusFilter);
  }

  return NextResponse.json({ students: records });
}
