'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  GraduationCap,
  Clock,
  FileText,
  ShieldAlert,
  PlayCircle,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  Award,
} from 'lucide-react';

interface DashboardData {
  student: { id: string; name: string; usn: string };
  settings: {
    exam_title: string;
    duration_minutes: number;
    questions_per_exam: number;
  };
  activeAttempt: { id: string; exam_code: string; expires_at: string } | null;
  attempts: {
    id: string;
    exam_code: string;
    status: string;
    score: number;
    percentage: number;
    total_questions: number;
    started_at: string;
  }[];
  remainingUnseenQuestions: number;
}

export default function StudentDashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/exam/dashboard')
      .then(async (res) => {
        if (res.status === 401) {
          router.replace('/');
          return;
        }
        const json = await res.json();
        setData(json);
        setLoading(false);
      })
      .catch(() => {
        setError('Failed to load dashboard.');
        setLoading(false);
      });
  }, [router]);

  async function handleStartExam() {
    setError('');
    setStarting(true);
    try {
      const res = await fetch('/api/exam/start', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || json.error || 'Unable to start examination.');
        setStarting(false);
        return;
      }
      router.push(`/exam/${json.attemptId}`);
    } catch {
      setError('Network error while starting examination.');
      setStarting(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/student/logout', { method: 'POST' });
    router.replace('/');
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-blue-700 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-slate-600">Loading your examination portal...</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const canStartNew =
    Boolean(data.activeAttempt) ||
    data.remainingUnseenQuestions >= data.settings.questions_per_exam;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* Top Navbar */}
      <nav className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-widest text-amber-400 font-semibold">
                Brindavan College of Engineering
              </p>
              <h1 className="text-sm sm:text-base font-bold tracking-tight">
                {data.settings.exam_title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:block text-right">
              <p className="text-sm font-semibold text-white">{data.student.name}</p>
              <p className="text-xs text-amber-400 font-mono">{data.student.usn}</p>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-xs sm:text-sm bg-slate-800 hover:bg-slate-700 text-slate-200 px-3.5 py-2 rounded-lg border border-slate-700 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Welcome Banner */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 rounded-2xl p-6 sm:p-8 text-white shadow-xl"
        >
          <p className="text-amber-400 text-xs font-semibold uppercase tracking-widest mb-1">
            Welcome, Candidate
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold">{data.student.name}</h2>
          <p className="text-slate-300 text-sm mt-1">
            USN: <span className="font-mono font-semibold text-white">{data.student.usn}</span>
          </p>
        </motion.div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-5 py-4 rounded-xl flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="text-sm font-medium">{error}</p>
          </div>
        )}

        {/* Exam Info Card & Instructions */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6"
          >
            <div>
              <h3 className="text-xl font-bold text-slate-900">Examination Information</h3>
              <p className="text-sm text-slate-500 mt-1">
                Please read all instructions carefully before starting your examination.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="flex items-center gap-2 text-blue-700 text-xs font-semibold uppercase mb-1">
                  <FileText className="w-4 h-4" />
                  <span>Total Questions</span>
                </div>
                <p className="text-2xl font-bold text-slate-900">
                  {data.settings.questions_per_exam} MCQs
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="flex items-center gap-2 text-blue-700 text-xs font-semibold uppercase mb-1">
                  <Clock className="w-4 h-4" />
                  <span>Duration</span>
                </div>
                <p className="text-2xl font-bold text-slate-900">
                  {data.settings.duration_minutes} Minutes
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="flex items-center gap-2 text-amber-600 text-xs font-semibold uppercase mb-1">
                  <Award className="w-4 h-4" />
                  <span>Marking Scheme</span>
                </div>
                <p className="text-2xl font-bold text-slate-900">1 Mark / Q</p>
                <p className="text-xs text-slate-500">No negative marking</p>
              </div>
            </div>

            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-amber-800 font-semibold text-sm">
                <ShieldAlert className="w-4 h-4" />
                <span>Mandatory Examination Rules</span>
              </div>
              <ul className="text-sm text-slate-700 space-y-1.5 list-disc pl-5">
                <li>The examination will open in <strong>Fullscreen Mode</strong>. Exiting fullscreen is recorded as a security violation.</li>
                <li><strong>Do not switch tabs, minimize the browser, or open other applications.</strong> Doing so will automatically terminate and submit your examination.</li>
                <li>Your answers are saved automatically. The timer is synchronized with the server and will auto-submit when time expires.</li>
                <li>Each attempt receives a unique randomized set of 30 questions. Previously assigned questions are never repeated.</li>
              </ul>
            </div>

            <div className="pt-2">
              {canStartNew ? (
                <button
                  onClick={handleStartExam}
                  disabled={starting}
                  className="w-full sm:w-auto bg-gradient-to-r from-blue-700 to-blue-800 hover:from-blue-800 hover:to-slate-900 text-white font-semibold py-3.5 px-8 rounded-xl shadow-lg shadow-blue-900/15 flex items-center justify-center gap-2.5 transition cursor-pointer disabled:opacity-60"
                >
                  <PlayCircle className="w-5 h-5" />
                  <span>
                    {starting
                      ? 'Preparing Examination...'
                      : data.activeAttempt
                        ? 'Resume Active Examination'
                        : 'Start Examination'}
                  </span>
                </button>
              ) : (
                <div className="bg-slate-100 border border-slate-300 text-slate-700 px-5 py-4 rounded-xl text-sm">
                  Fewer than {data.settings.questions_per_exam} unseen questions remain ({data.remainingUnseenQuestions} left). No further full examination attempt is available.
                </div>
              )}
            </div>
          </motion.div>

          {/* Previous Attempts */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.14 }}
            className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-slate-900">Your Examination History</h3>
            {data.attempts.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                You have not attempted the examination yet.
              </p>
            ) : (
              <div className="space-y-3">
                {data.attempts.map((a) => (
                  <div
                    key={a.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-slate-600">
                        {a.exam_code}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                          a.status === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-700'
                            : a.status === 'TERMINATED'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {a.status}
                      </span>
                    </div>
                    {a.status !== 'ACTIVE' && (
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-bold text-slate-900">
                          {a.score} / {a.total_questions} ({a.percentage}%)
                        </span>
                        <button
                          onClick={() => router.push(`/result/${a.id}`)}
                          className="text-blue-700 hover:underline font-medium text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          View Result
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        </div>
      </main>

      <footer className="max-w-6xl mx-auto px-4 sm:px-6 py-6 text-center text-xs text-slate-500">
        Brindavan College of Engineering • Module 4 – Software Project Management Examination Portal
      </footer>
    </div>
  );
}
