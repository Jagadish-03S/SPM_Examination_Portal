import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { getDb } from '@/lib/db';
import { signAdminToken, COOKIE_NAMES, checkRateLimit } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') || 'local';
    if (!checkRateLimit(`admin-login:${ip}`, 15, 60_000)) {
      return NextResponse.json(
        { error: 'Too many login attempts. Please wait a minute.' },
        { status: 429 }
      );
    }

    const body = await req.json();
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username || !password) {
      return NextResponse.json(
        { error: 'Username and password are required.' },
        { status: 400 }
      );
    }

    const db = await getDb();
    const admin = await db.queryOne<{
      id: string;
      username: string;
      password_hash: string;
    }>('SELECT id, username, password_hash FROM administrators WHERE username = ?', [username]);

    if (!admin) {
      return NextResponse.json({ error: 'Invalid administrator credentials.' }, { status: 401 });
    }

    const valid = await bcrypt.compare(password, admin.password_hash);
    if (!valid) {
      return NextResponse.json({ error: 'Invalid administrator credentials.' }, { status: 401 });
    }

    await db.execute(
      `INSERT INTO audit_logs (id, actor_type, actor_id, action, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), 'admin', admin.id, 'ADMIN_LOGIN', `Username: ${admin.username}`, new Date().toISOString()]
    );

    const token = await signAdminToken({
      role: 'admin',
      adminId: admin.id,
      username: admin.username,
    });

    const response = NextResponse.json({
      success: true,
      admin: { id: admin.id, username: admin.username },
    });

    response.cookies.set(COOKIE_NAMES.ADMIN, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 8,
    });

    return response;
  } catch (error) {
    console.error('Admin login error:', error);
    return NextResponse.json({ error: 'Authentication failed.' }, { status: 500 });
  }
}
