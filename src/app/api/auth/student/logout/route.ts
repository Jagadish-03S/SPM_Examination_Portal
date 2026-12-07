import { NextResponse } from 'next/server';
import { COOKIE_NAMES, getStudentSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export async function POST() {
  const session = await getStudentSession();
  if (session) {
    const db = await getDb();
    await db.execute('UPDATE students SET active_session_id = NULL WHERE id = ?', [
      session.studentId,
    ]);
  }

  const response = NextResponse.json({ success: true });
  response.cookies.delete(COOKIE_NAMES.STUDENT);
  return response;
}
