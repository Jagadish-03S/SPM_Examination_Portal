import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export async function GET() {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = await getDb();

  const totalStudents = Number(
    (await db.queryOne<{ cnt: number }>('SELECT COUNT(*) as cnt FROM students'))?.cnt ?? 0
  );
  const totalAttempts = Number(
    (await db.queryOne<{ cnt: number }>('SELECT COUNT(*) as cnt FROM examination_attempts'))?.cnt ?? 0
  );
  const completedAttempts = Number(
    (
      await db.queryOne<{ cnt: number }>(
        "SELECT COUNT(*) as cnt FROM examination_attempts WHERE status = 'COMPLETED'"
      )
    )?.cnt ?? 0
  );
  const terminatedAttempts = Number(
    (
      await db.queryOne<{ cnt: number }>(
        "SELECT COUNT(*) as cnt FROM examination_attempts WHERE status = 'TERMINATED'"
      )
    )?.cnt ?? 0
  );
  const activeAttempts = Number(
    (
      await db.queryOne<{ cnt: number }>(
        "SELECT COUNT(*) as cnt FROM examination_attempts WHERE status = 'ACTIVE'"
      )
    )?.cnt ?? 0
  );
  const totalViolations = Number(
    (await db.queryOne<{ cnt: number }>('SELECT COUNT(*) as cnt FROM violation_records'))?.cnt ?? 0
  );

  const scoreStats = await db.queryOne<{
    avg_score: number | null;
    max_score: number | null;
    min_score: number | null;
  }>(
    `SELECT AVG(score) as avg_score, MAX(score) as max_score, MIN(score) as min_score
     FROM examination_attempts
     WHERE status IN ('COMPLETED', 'TERMINATED')`
  );

  const violationsByType = await db.query<{ violation_type: string; count: number }>(
    `SELECT violation_type, COUNT(*) as count
     FROM violation_records
     GROUP BY violation_type`
  );

  const statusBreakdown = [
    { name: 'Completed', value: completedAttempts },
    { name: 'Terminated', value: terminatedAttempts },
    { name: 'Active', value: activeAttempts },
  ];

  return NextResponse.json({
    stats: {
      totalStudents,
      totalAttempts,
      completedAttempts,
      terminatedAttempts,
      activeAttempts,
      totalViolations,
      averageMarks: scoreStats?.avg_score ? Math.round(scoreStats.avg_score * 100) / 100 : 0,
      highestMarks: scoreStats?.max_score ?? 0,
      lowestMarks: scoreStats?.min_score ?? 0,
    },
    violationsByType,
    statusBreakdown,
  });
}
