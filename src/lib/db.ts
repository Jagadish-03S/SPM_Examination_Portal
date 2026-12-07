import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import questionsData from '@/data/questions.json';

type SqlParam = string | number | boolean | null;

export interface DbClient {
  query<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | null>;
  execute(sql: string, params?: SqlParam[]): Promise<{ changes: number }>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
}

let initPromise: Promise<void> | null = null;

function convertPlaceholdersToPg(sql: string): string {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

async function createSqliteClient(): Promise<DbClient> {
  const Database = (await import('better-sqlite3')).default;
  const dataDir = path.join(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, 'exam_portal.db');
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  const wrap = (): DbClient => ({
    async query<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      return db.prepare(sql).all(...params) as T[];
    },
    async queryOne<T>(sql: string, params: SqlParam[] = []): Promise<T | null> {
      const row = db.prepare(sql).get(...params) as T | undefined;
      return row ?? null;
    },
    async execute(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
      const info = db.prepare(sql).run(...params);
      return { changes: info.changes };
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(wrap());
        db.exec('COMMIT');
        return result;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
  });

  return wrap();
}

async function createPgClient(): Promise<DbClient> {
  const { Pool } = await import('pg');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });

  const makeClient = (runner: { query: (sql: string, params?: SqlParam[]) => Promise<{ rows: unknown[]; rowCount: number | null }> }): DbClient => ({
    async query<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      const res = await runner.query(convertPlaceholdersToPg(sql), params);
      return res.rows as T[];
    },
    async queryOne<T>(sql: string, params: SqlParam[] = []): Promise<T | null> {
      const res = await runner.query(convertPlaceholdersToPg(sql), params);
      return (res.rows[0] as T) ?? null;
    },
    async execute(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
      const res = await runner.query(convertPlaceholdersToPg(sql), params);
      return { changes: res.rowCount ?? 0 };
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(makeClient(client));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  });

  return makeClient(pool);
}

let cachedClient: DbClient | null = null;

async function getRawClient(): Promise<DbClient> {
  if (cachedClient) return cachedClient;
  if (process.env.DATABASE_URL) {
    cachedClient = await createPgClient();
  } else {
    cachedClient = await createSqliteClient();
  }
  return cachedClient;
}

async function initializeSchemaAndSeed(client: DbClient): Promise<void> {
  const statements = [
    `CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      usn TEXT NOT NULL UNIQUE,
      usn_hash TEXT NOT NULL,
      active_session_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS administrators (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY,
      source_question_number INTEGER NOT NULL UNIQUE,
      question_text TEXT NOT NULL,
      option_a TEXT NOT NULL,
      option_b TEXT NOT NULL,
      option_c TEXT NOT NULL,
      option_d TEXT NOT NULL,
      correct_option TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS examination_attempts (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      exam_code TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL,
      started_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      submitted_at TEXT,
      last_heartbeat_at TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      total_questions INTEGER NOT NULL,
      attempted_count INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      incorrect_count INTEGER NOT NULL DEFAULT 0,
      unanswered_count INTEGER NOT NULL DEFAULT 0,
      score INTEGER NOT NULL DEFAULT 0,
      percentage REAL NOT NULL DEFAULT 0,
      fingerprint TEXT NOT NULL,
      termination_reason TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS assigned_questions (
      id TEXT PRIMARY KEY,
      attempt_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      question_id INTEGER NOT NULL,
      question_order INTEGER NOT NULL,
      option_order_json TEXT NOT NULL,
      selected_option TEXT,
      is_correct INTEGER,
      answered_at TEXT,
      UNIQUE(attempt_id, question_id),
      UNIQUE(student_id, question_id)
    )`,
    `CREATE TABLE IF NOT EXISTS violation_records (
      id TEXT PRIMARY KEY,
      attempt_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      student_name TEXT NOT NULL,
      usn TEXT NOT NULL,
      violation_type TEXT NOT NULL,
      details TEXT,
      attempt_status TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS examination_settings (
      id INTEGER PRIMARY KEY,
      exam_title TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      questions_per_exam INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_type TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT,
      created_at TEXT NOT NULL
    )`
  ];

  for (const stmt of statements) {
    await client.execute(stmt);
  }

  // Seed settings
  const existingSettings = await client.queryOne<{ id: number }>(
    'SELECT id FROM examination_settings WHERE id = 1'
  );
  if (!existingSettings) {
    await client.execute(
      `INSERT INTO examination_settings (id, exam_title, duration_minutes, questions_per_exam, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
      [
        1,
        'Module 4 – Software Project Management Examination',
        30,
        30,
        new Date().toISOString(),
      ]
    );
  }

  // Seed 98 questions if not already seeded
  const qCountRow = await client.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM questions'
  );
  const qCount = Number(qCountRow?.cnt ?? 0);
  if (qCount < 98) {
    for (const q of questionsData) {
      await client.execute(
        `INSERT INTO questions (id, source_question_number, question_text, option_a, option_b, option_c, option_d, correct_option)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (source_question_number) DO NOTHING`,
        [
          q.sourceQuestionNumber,
          q.sourceQuestionNumber,
          q.questionText,
          q.optionA,
          q.optionB,
          q.optionC,
          q.optionD,
          q.correctOption,
        ]
      );
    }
  }

  // Seed default administrator from env (and sync if env changed)
  const adminUsername = process.env.ADMIN_USERNAME || 'Admin';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin123';
  const existingAdmin = await client.queryOne<{ id: string; username: string }>(
    'SELECT id, username FROM administrators WHERE id = ?',
    ['admin-1']
  );
  const hash = await bcrypt.hash(adminPassword, 10);
  if (!existingAdmin) {
    await client.execute(
      `INSERT INTO administrators (id, username, password_hash, created_at)
       VALUES (?, ?, ?, ?)`,
      ['admin-1', adminUsername, hash, new Date().toISOString()]
    );
  } else {
    await client.execute(
      `UPDATE administrators SET username = ?, password_hash = ? WHERE id = ?`,
      [adminUsername, hash, 'admin-1']
    );
  }
}

export async function getDb(): Promise<DbClient> {
  const client = await getRawClient();
  if (!initPromise) {
    initPromise = initializeSchemaAndSeed(client).catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return client;
}
