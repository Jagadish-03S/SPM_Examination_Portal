import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { getStudentSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { finalizeAttempt, generateExamCode, shuffleArray } from '@/lib/exam';

export async function POST() {
  const session = await getStudentSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = await getDb();

  try {
    const result = await db.transaction(async (tx) => {
      // Check if student already has an ACTIVE attempt
      const existingActive = await tx.queryOne<{
        id: string;
        exam_code: string;
        expires_at: string;
      }>(
        `SELECT id, exam_code, expires_at FROM examination_attempts
         WHERE student_id = ? AND status = 'ACTIVE'
         ORDER BY started_at DESC LIMIT 1`,
        [session.studentId]
      );

      if (existingActive) {
        if (new Date() <= new Date(existingActive.expires_at)) {
          return { attemptId: existingActive.id, examCode: existingActive.exam_code, resumed: true };
        }
        await finalizeAttempt(tx, existingActive.id, 'COMPLETED', 'Time expired');
      }

      const settings = await tx.queryOne<{
        duration_minutes: number;
        questions_per_exam: number;
      }>('SELECT duration_minutes, questions_per_exam FROM examination_settings WHERE id = 1');

      const durationMinutes = settings?.duration_minutes ?? 30;
      const questionsPerExam = settings?.questions_per_exam ?? 30;

      // Get all unseen questions for this student (never repeat across any attempt)
      const unseenQuestions = await tx.query<{ id: number }>(
        `SELECT q.id FROM questions q
         WHERE q.id NOT IN (
           SELECT aq.question_id FROM assigned_questions aq WHERE aq.student_id = ?
         )`,
        [session.studentId]
      );

      if (unseenQuestions.length < questionsPerExam) {
        return {
          error: 'INSUFFICIENT_UNSEEN_QUESTIONS',
          remaining: unseenQuestions.length,
          required: questionsPerExam,
        };
      }

      const selected = shuffleArray(unseenQuestions).slice(0, questionsPerExam);
      const sortedIds = selected.map((q) => q.id).sort((a, b) => a - b);
      const now = new Date();
      const startedAt = now.toISOString();
      const expiresAt = new Date(now.getTime() + durationMinutes * 60_000).toISOString();

      const fingerprint = crypto
        .createHash('sha256')
        .update(`${session.studentId}:${sortedIds.join(',')}:${startedAt}`)
        .digest('hex');

      const attemptId = crypto.randomUUID();
      const examCode = generateExamCode();

      await tx.execute(
        `INSERT INTO examination_attempts (
          id, student_id, exam_code, status, started_at, expires_at, last_heartbeat_at,
          duration_minutes, total_questions, fingerprint
        ) VALUES (?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?, ?)`,
        [
          attemptId,
          session.studentId,
          examCode,
          startedAt,
          expiresAt,
          startedAt,
          durationMinutes,
          questionsPerExam,
          fingerprint,
        ]
      );

      for (let i = 0; i < selected.length; i++) {
        const optionOrder = shuffleArray(['A', 'B', 'C', 'D']);
        await tx.execute(
          `INSERT INTO assigned_questions (
            id, attempt_id, student_id, question_id, question_order, option_order_json
          ) VALUES (?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            attemptId,
            session.studentId,
            selected[i].id,
            i + 1,
            JSON.stringify(optionOrder),
          ]
        );
      }

      await tx.execute(
        `INSERT INTO audit_logs (id, actor_type, actor_id, action, details, created_at)
         VALUES (?, 'student', ?, 'EXAM_STARTED', ?, ?)`,
        [crypto.randomUUID(), session.studentId, `Attempt ${examCode} (${questionsPerExam} Qs)`, startedAt]
      );

      return { attemptId, examCode, resumed: false };
    });

    if ('error' in result && result.error === 'INSUFFICIENT_UNSEEN_QUESTIONS') {
      return NextResponse.json(
        {
          error: 'INSUFFICIENT_UNSEEN_QUESTIONS',
          message: `Only ${result.remaining} unseen questions remain, but ${result.required} are required for a full examination. No further full examination attempt is available. Please contact your administrator.`,
        },
        { status: 400 }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error('Start exam error:', error);
    return NextResponse.json({ error: 'Failed to start examination.' }, { status: 500 });
  }
}
