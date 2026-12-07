import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { getDb } from '@/lib/db';
import { signStudentToken, COOKIE_NAMES, checkRateLimit } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') || 'local';
    if (!checkRateLimit(`student-login:${ip}`, 30, 60_000)) {
      return NextResponse.json(
        { error: 'Too many login attempts. Please wait a minute and try again.' },
        { status: 429 }
      );
    }

    const body = await req.json();
    const rawName = typeof body.name === 'string' ? body.name.trim() : '';
    const rawUsn = typeof body.usn === 'string' ? body.usn.trim().toUpperCase() : '';

    if (!rawName || rawName.length < 2 || rawName.length > 100) {
      return NextResponse.json(
        { error: 'Please enter a valid full name (at least 2 characters).' },
        { status: 400 }
      );
    }

    if (!/^[A-Za-z\s.'-]+$/.test(rawName)) {
      return NextResponse.json(
        { error: 'Student name may only contain letters, spaces, dots, hyphens, or apostrophes.' },
        { status: 400 }
      );
    }

    if (!rawUsn || rawUsn.length < 4 || rawUsn.length > 30 || !/^[A-Z0-9_-]+$/.test(rawUsn)) {
      return NextResponse.json(
        { error: 'Please enter a valid USN (4–30 alphanumeric characters).' },
        { status: 400 }
      );
    }

    const db = await getDb();
    const now = new Date().toISOString();
    const sessionId = crypto.randomUUID();

    let student = await db.queryOne<{
      id: string;
      name: string;
      usn: string;
      usn_hash: string;
    }>('SELECT id, name, usn, usn_hash FROM students WHERE usn = ?', [rawUsn]);

    if (student) {
      const usnMatches = await bcrypt.compare(rawUsn, student.usn_hash);
      if (!usnMatches) {
        return NextResponse.json(
          { error: 'Invalid credentials. Please verify your Name and USN.' },
          { status: 401 }
        );
      }

      // Update name and rotate active_session_id to prevent duplicate simultaneous sessions
      await db.execute(
        'UPDATE students SET name = ?, active_session_id = ?, updated_at = ? WHERE id = ?',
        [rawName, sessionId, now, student.id]
      );
      student.name = rawName;
    } else {
      const studentId = crypto.randomUUID();
      const usnHash = await bcrypt.hash(rawUsn, 10);
      await db.execute(
        `INSERT INTO students (id, name, usn, usn_hash, active_session_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [studentId, rawName, rawUsn, usnHash, sessionId, now, now]
      );
      student = { id: studentId, name: rawName, usn: rawUsn, usn_hash: usnHash };
    }

    await db.execute(
      `INSERT INTO audit_logs (id, actor_type, actor_id, action, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), 'student', student.id, 'STUDENT_LOGIN', `USN: ${student.usn}`, now]
    );

    const token = await signStudentToken({
      role: 'student',
      studentId: student.id,
      name: student.name,
      usn: student.usn,
      sessionId,
    });

    const response = NextResponse.json({
      success: true,
      student: {
        id: student.id,
        name: student.name,
        usn: student.usn,
      },
    });

    response.cookies.set(COOKIE_NAMES.STUDENT, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 8,
    });

    return response;
  } catch (error) {
    console.error('Student login error:', error);
    return NextResponse.json(
      { error: 'An unexpected error occurred during login.' },
      { status: 500 }
    );
  }
}
