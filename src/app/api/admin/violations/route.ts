import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export async function GET() {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = await getDb();
  const violations = await db.query(
    'SELECT * FROM violation_records ORDER BY created_at DESC LIMIT 500'
  );

  return NextResponse.json({ violations });
}
