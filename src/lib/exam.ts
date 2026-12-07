import crypto from 'crypto';
import { DbClient } from './db';

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function generateExamCode(): string {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  const ts = Date.now().toString(36).toUpperCase().slice(-4);
  return `SPM-${ts}-${rand}`;
}

export async function finalizeAttempt(
  db: DbClient,
  attemptId: string,
  status: 'COMPLETED' | 'TERMINATED' | 'ABANDONED',
  terminationReason?: string
) {
  const attempt = await db.queryOne<{
    id: string;
    status: string;
    total_questions: number;
  }>('SELECT id, status, total_questions FROM examination_attempts WHERE id = ?', [attemptId]);

  if (!attempt) {
    throw new Error('Attempt not found');
  }

  // Idempotent: if already finalized, return existing
  if (attempt.status !== 'ACTIVE') {
    return await db.queryOne('SELECT * FROM examination_attempts WHERE id = ?', [attemptId]);
  }

  const assigned = await db.query<{
    id: string;
    question_id: number;
    selected_option: string | null;
    correct_option: string;
  }>(
    `SELECT aq.id, aq.question_id, aq.selected_option, q.correct_option
     FROM assigned_questions aq
     JOIN questions q ON q.id = aq.question_id
     WHERE aq.attempt_id = ?`,
    [attemptId]
  );

  let attemptedCount = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  for (const row of assigned) {
    if (!row.selected_option) {
      unansweredCount++;
      await db.execute('UPDATE assigned_questions SET is_correct = 0 WHERE id = ?', [row.id]);
    } else {
      attemptedCount++;
      const isCorrect = row.selected_option === row.correct_option ? 1 : 0;
      if (isCorrect) correctCount++;
      else incorrectCount++;
      await db.execute('UPDATE assigned_questions SET is_correct = ? WHERE id = ?', [
        isCorrect,
        row.id,
      ]);
    }
  }

  const totalQuestions = attempt.total_questions || 30;
  const score = correctCount;
  const percentage = Math.round((correctCount / totalQuestions) * 10000) / 100;
  const now = new Date().toISOString();

  await db.execute(
    `UPDATE examination_attempts
     SET status = ?,
         submitted_at = ?,
         attempted_count = ?,
         correct_count = ?,
         incorrect_count = ?,
         unanswered_count = ?,
         score = ?,
         percentage = ?,
         termination_reason = ?
     WHERE id = ?`,
    [
      status,
      now,
      attemptedCount,
      correctCount,
      incorrectCount,
      unansweredCount,
      score,
      percentage,
      terminationReason ?? null,
      attemptId,
    ]
  );

  return await db.queryOne('SELECT * FROM examination_attempts WHERE id = ?', [attemptId]);
}
