import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export async function GET() {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = await getDb();
  const questions = await db.query(
    'SELECT id, source_question_number, question_text, option_a, option_b, option_c, option_d, correct_option FROM questions ORDER BY source_question_number ASC'
  );

  return NextResponse.json({
    totalCount: questions.length,
    questions,
  });
}
