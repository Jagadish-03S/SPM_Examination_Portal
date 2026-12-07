'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Award,
  Download,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  MinusCircle,
  ShieldAlert,
} from 'lucide-react';

interface ResultData {
  student: { name: string; usn: string };
  result: {
    id: string;
    examCode: string;
    status: string;
    totalQuestions: number;
    attemptedCount: number;
    correctCount: number;
    incorrectCount: number;
    unansweredCount: number;
    score: number;
    percentage: number;
    terminationReason: string | null;
  };
}

export default function ResultPage() {
  const params = useParams<{ attemptId: string }>();
  const router = useRouter();
  const [data, setData] = useState<ResultData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/exam/${params.attemptId}/result`)
      .then(async (res) => {
        if (res.status === 401) {
          router.replace('/');
          return;
        }
        if (!res.ok) {
          router.replace('/dashboard');
          return;
        }
        const json = await res.json();
        setData(json);
        setLoading(false);
      })
      .catch(() => router.replace('/dashboard'));
  }, [params.attemptId, router]);

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-blue-700 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const { student, result } = data;
  const isTerminated = result.status === 'TERMINATED';

  return (
    <div className="min-h-screen bg-slate-100 py-10 px-4 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-3xl mx-auto bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden"
      >
        <div
          className={`px-8 py-7 text-white ${
            isTerminated
              ? 'bg-gradient-to-r from-red-900 to-slate-900'
              : 'bg-gradient-to-r from-slate-900 to-blue-900'
          }`}
        >
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <p className="text-xs uppercase tracking-widest text-amber-400 font-semibold">
                Official Examination Result
              </p>
              <h1 className="text-2xl font-bold mt-1">{student.name}</h1>
              <p className="text-sm text-slate-300 font-mono">
                USN: {student.usn} • Exam ID: {result.examCode}
              </p>
            </div>
            <div className="text-right">
              <span
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold ${
                  isTerminated ? 'bg-red-500/20 text-red-200' : 'bg-emerald-500/20 text-emerald-200'
                }`}
              >
                {isTerminated ? <ShieldAlert className="w-4 h-4" /> : <Award className="w-4 h-4" />}
                {result.status}
              </span>
            </div>
          </div>
        </div>

        <div className="p-8 space-y-8">
          {result.terminationReason && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
              <strong>Note:</strong> {result.terminationReason}
            </div>
          )}

          {/* Score Highlight */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Marks Obtained
              </p>
              <p className="text-4xl font-extrabold text-slate-900 mt-2">
                {result.score} <span className="text-lg font-medium text-slate-500">/ {result.totalQuestions}</span>
              </p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Percentage
              </p>
              <p className="text-4xl font-extrabold text-blue-800 mt-2">{result.percentage}%</p>
            </div>
          </div>

          {/* Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-xs text-slate-500 font-medium">Attempted</p>
              <p className="text-xl font-bold text-slate-900 mt-1">{result.attemptedCount}</p>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
              <p className="text-xs text-emerald-700 font-medium flex items-center justify-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Correct
              </p>
              <p className="text-xl font-bold text-emerald-800 mt-1">{result.correctCount}</p>
            </div>
            <div className="p-4 rounded-xl bg-red-50 border border-red-200">
              <p className="text-xs text-red-700 font-medium flex items-center justify-center gap-1">
                <XCircle className="w-3.5 h-3.5" /> Incorrect
              </p>
              <p className="text-xl font-bold text-red-800 mt-1">{result.incorrectCount}</p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-xs text-slate-500 font-medium flex items-center justify-center gap-1">
                <MinusCircle className="w-3.5 h-3.5" /> Unanswered
              </p>
              <p className="text-xl font-bold text-slate-700 mt-1">{result.unansweredCount}</p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100">
            <button
              onClick={() => router.push('/dashboard')}
              className="flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900 px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Dashboard</span>
            </button>

            <a
              href={`/api/exam/${result.id}/answer-key-pdf`}
              className="flex items-center gap-2 text-sm font-semibold bg-gradient-to-r from-blue-700 to-blue-800 hover:from-blue-800 hover:to-slate-900 text-white px-6 py-3 rounded-xl shadow-lg shadow-blue-900/15 transition"
            >
              <Download className="w-4 h-4" />
              <span>Download My Answer Key (PDF)</span>
            </a>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
