import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { getDb } from './db';

const STUDENT_COOKIE = 'spm_student_session';
const ADMIN_COOKIE = 'spm_admin_session';

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET || 'spm-portal-dev-secret-key-2026';
  return new TextEncoder().encode(secret);
}

export interface StudentSessionPayload {
  role: 'student';
  studentId: string;
  name: string;
  usn: string;
  sessionId: string;
}

export interface AdminSessionPayload {
  role: 'admin';
  adminId: string;
  username: string;
}

export async function signStudentToken(payload: StudentSessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(getSecretKey());
}

export async function signAdminToken(payload: AdminSessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(getSecretKey());
}

export async function getStudentSession(): Promise<StudentSessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(STUDENT_COOKIE)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, getSecretKey());
    if (payload.role !== 'student' || !payload.studentId || !payload.sessionId) {
      return null;
    }

    const db = await getDb();
    const student = await db.queryOne<{ id: string; name: string; usn: string; active_session_id: string | null }>(
      'SELECT id, name, usn, active_session_id FROM students WHERE id = ?',
      [String(payload.studentId)]
    );

    if (!student || student.active_session_id !== String(payload.sessionId)) {
      return null;
    }

    return {
      role: 'student',
      studentId: student.id,
      name: student.name,
      usn: student.usn,
      sessionId: String(payload.sessionId),
    };
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(ADMIN_COOKIE)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, getSecretKey());
    if (payload.role !== 'admin' || !payload.adminId || !payload.username) {
      return null;
    }

    return {
      role: 'admin',
      adminId: String(payload.adminId),
      username: String(payload.username),
    };
  } catch {
    return null;
  }
}

export const COOKIE_NAMES = {
  STUDENT: STUDENT_COOKIE,
  ADMIN: ADMIN_COOKIE,
};

// Simple in-memory rate limiter
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxRequests = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || entry.resetAt < now) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}
