'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Maximize2,
  Send,
} from 'lucide-react';

interface ExamOption {
  displayKey: 'A' | 'B' | 'C' | 'D';
  originalKey: 'A' | 'B' | 'C' | 'D';
  text: string;
}

interface ExamQuestion {
  assignedId: string;
  questionOrder: number;
  questionText: string;
  selectedOption: string | null;
  options: ExamOption[];
}

interface ExamData {
  attempt: {
    id: string;
    examCode: string;
    durationMinutes: number;
    totalQuestions: number;
    remainingSeconds: number;
  };
  student: { name: string; usn: string };
  questions: ExamQuestion[];
}

export default function ExaminationPage() {
  const params = useParams<{ attemptId: string }>();
  const attemptId = params.attemptId;
  const router = useRouter();

  const [exam, setExam] = useState<ExamData | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | null>>({});
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [savingStatus, setSavingStatus] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [warningModal, setWarningModal] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(true);

  const terminatedRef = useRef(false);
  const submittingRef = useRef(false);

  const requestFullscreen = useCallback(() => {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  }, []);

  const submitExam = useCallback(async () => {
    if (submittingRef.current || terminatedRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await fetch(`/api/exam/${attemptId}/submit`, { method: 'POST' });
    } finally {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      router.replace(`/result/${attemptId}`);
    }
  }, [attemptId, router]);

  const recordViolationAndTerminate = useCallback(
    async (violationType: string, details: string) => {
      if (terminatedRef.current || submittingRef.current) return;
      terminatedRef.current = true;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([400, 150, 400, 150, 600]);
      }
      setWarningModal(
        `Security Violation Detected (${violationType}): ${details}. Your examination is being automatically submitted and terminated.`
      );
      try {
        await fetch(`/api/exam/${attemptId}/violation`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ violationType, details, terminate: true }),
        });
      } catch {
        // Best-effort
      }
      setTimeout(() => {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        router.replace(`/result/${attemptId}`);
      }, 2200);
    },
    [attemptId, router]
  );

  // Load exam data
  useEffect(() => {
    fetch(`/api/exam/${attemptId}`)
      .then(async (res) => {
        if (res.status === 401) {
          router.replace('/');
          return;
        }
        const json = await res.json();
        if (json.redirect) {
          router.replace(json.redirect);
          return;
        }
        setExam(json);
        setRemainingSeconds(json.attempt.remainingSeconds);

        const initialAnswers: Record<string, string | null> = {};
        const cached = localStorage.getItem(`spm_exam_${attemptId}`);
        const cachedMap: Record<string, string | null> = cached ? JSON.parse(cached) : {};

        for (const q of json.questions as ExamQuestion[]) {
          initialAnswers[q.assignedId] = q.selectedOption ?? cachedMap[q.assignedId] ?? null;
        }
        setAnswers(initialAnswers);
        setLoading(false);
        requestFullscreen();
      })
      .catch(() => {
        router.replace('/dashboard');
      });
  }, [attemptId, router, requestFullscreen]);

  // Countdown timer
  useEffect(() => {
    if (!exam || loading) return;
    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          submitExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [exam, loading, submitExam]);

  // Server heartbeat every 15s
  useEffect(() => {
    if (!exam || loading) return;
    const hb = setInterval(async () => {
      try {
        const res = await fetch(`/api/exam/${attemptId}/heartbeat`, { method: 'POST' });
        const json = await res.json();
        if (!json.active) {
          router.replace(`/result/${attemptId}`);
        } else if (typeof json.remainingSeconds === 'number') {
          setRemainingSeconds(json.remainingSeconds);
        }
      } catch {
        setSavingStatus('offline');
      }
    }, 15000);
    return () => clearInterval(hb);
  }, [exam, loading, attemptId, router]);

  // Anti-cheating listeners
  useEffect(() => {
    if (!exam || loading) return;

    const handleVisibility = () => {
      if (document.hidden) {
        recordViolationAndTerminate('TAB_SWITCH', 'Candidate switched browser tab or minimized window.');
      }
    };

    const handleBlur = () => {
      recordViolationAndTerminate('WINDOW_BLUR', 'Examination window lost focus.');
    };

    const handleFullscreenChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs && !submittingRef.current && !terminatedRef.current) {
        recordViolationAndTerminate('FULLSCREEN_EXIT', 'Candidate exited fullscreen mode.');
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!submittingRef.current && !terminatedRef.current) {
        navigator.sendBeacon(
          `/api/exam/${attemptId}/violation`,
          new Blob(
            [
              JSON.stringify({
                violationType: 'PAGE_UNLOAD',
                details: 'Candidate attempted to close or reload the examination tab.',
                terminate: false,
              }),
            ],
            { type: 'application/json' }
          )
        );
        e.preventDefault();
        e.returnValue = '';
      }
    };

    const preventContext = (e: MouseEvent) => e.preventDefault();
    const preventCopy = (e: ClipboardEvent) => e.preventDefault();
    const preventDrag = (e: DragEvent) => e.preventDefault();

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('contextmenu', preventContext);
    document.addEventListener('copy', preventCopy);
    document.addEventListener('dragstart', preventDrag);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('contextmenu', preventContext);
      document.removeEventListener('copy', preventCopy);
      document.removeEventListener('dragstart', preventDrag);
    };
  }, [exam, loading, attemptId, recordViolationAndTerminate]);

  async function selectOption(assignedId: string, originalKey: string) {
    const updated = { ...answers, [assignedId]: originalKey };
    setAnswers(updated);
    localStorage.setItem(`spm_exam_${attemptId}`, JSON.stringify(updated));
    setSavingStatus('saving');

    try {
      const res = await fetch(`/api/exam/${attemptId}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedId, selectedOption: originalKey }),
      });
      if (res.ok) {
        setSavingStatus('saved');
      } else {
        setSavingStatus('offline');
      }
    } catch {
      setSavingStatus('offline');
    }
  }

  if (loading || !exam) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-amber-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-300">Initializing secure examination environment...</p>
        </div>
      </div>
    );
  }

  const currentQuestion = exam.questions[currentIdx];
  const answeredCount = Object.values(answers).filter(Boolean).length;
  const progressPct = Math.round((answeredCount / exam.questions.length) * 100);
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const isLowTime = remainingSeconds <= 120;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 select-none relative overflow-hidden flex flex-col">
      {/* Subtle Student-Specific Watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 opacity-[0.045] flex flex-wrap items-center justify-center gap-16 -rotate-12 overflow-hidden"
      >
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="text-slate-900 font-mono text-sm font-bold whitespace-nowrap">
            {exam.student.name} • {exam.student.usn} • {exam.attempt.examCode}
          </div>
        ))}
      </div>

      {/* Security Violation Modal */}
      {warningModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl p-6 border-2 border-red-600 shadow-2xl text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-red-700">Examination Terminated</h2>
            <p className="text-sm text-slate-700">{warningModal}</p>
          </div>
        </div>
      )}

      {/* Top Examination Bar */}
      <header className="relative z-20 sticky top-0 bg-slate-900 text-white px-3 sm:px-6 py-3 border-b border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] sm:text-xs text-amber-400 font-semibold uppercase tracking-wider truncate">
            Brindavan College of Engineering • {exam.attempt.examCode}
          </p>
          <h1 className="text-xs sm:text-base font-bold truncate">
            {exam.student.name} ({exam.student.usn})
          </h1>
        </div>

        <div className="flex items-center gap-4">
          <span className="text-xs text-slate-300 hidden sm:inline">
            {savingStatus === 'saved'
              ? 'All answers saved'
              : savingStatus === 'saving'
                ? 'Saving...'
                : 'Offline (cached locally)'}
          </span>

          {!isFullscreen && (
            <button
              onClick={requestFullscreen}
              className="text-xs bg-amber-500 text-slate-950 font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Fullscreen</span>
            </button>
          )}

          <div
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-mono text-base font-bold border ${
              isLowTime
                ? 'bg-red-600/20 border-red-500 text-red-300 animate-pulse'
                : 'bg-slate-800 border-slate-700 text-amber-400'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </span>
          </div>
        </div>
      </header>

      {/* Mobile Horizontal Question Strip */}
      <div className="lg:hidden relative z-20 bg-white border-b border-slate-200 px-3 py-2 overflow-x-auto flex items-center gap-1.5">
        {exam.questions.map((q, idx) => {
          const isAnswered = Boolean(answers[q.assignedId]);
          const isCurrent = idx === currentIdx;
          return (
            <button
              key={q.assignedId}
              type="button"
              onClick={() => setCurrentIdx(idx)}
              className={`w-8 h-8 rounded-lg text-xs font-bold shrink-0 transition cursor-pointer ${
                isCurrent
                  ? 'bg-blue-700 text-white ring-2 ring-blue-700 ring-offset-1'
                  : isAnswered
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              {q.questionOrder}
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      <main className="relative z-20 flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 grid grid-cols-1 lg:grid-cols-4 gap-4 sm:gap-6">
        {/* Question Area */}
        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 flex flex-col justify-between">
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <span className="text-sm font-bold text-blue-800 bg-blue-50 px-3.5 py-1.5 rounded-lg">
                Question {currentQuestion.questionOrder} of {exam.questions.length}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                Progress: {progressPct}% ({answeredCount}/{exam.questions.length} Answered)
              </span>
            </div>

            <h2 className="text-lg sm:text-xl font-semibold text-slate-900 leading-relaxed">
              {currentQuestion.questionText}
            </h2>

            <div className="space-y-3 pt-2">
              {currentQuestion.options.map((opt) => {
                const isSelected = answers[currentQuestion.assignedId] === opt.originalKey;
                return (
                  <button
                    key={opt.displayKey}
                    type="button"
                    onClick={() => selectOption(currentQuestion.assignedId, opt.originalKey)}
                    className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-start gap-3.5 cursor-pointer ${
                      isSelected
                        ? 'border-blue-700 bg-blue-50/80 text-slate-900 shadow-sm'
                        : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold shrink-0 ${
                        isSelected
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-100 text-slate-700 border border-slate-300'
                      }`}
                    >
                      {opt.displayKey}
                    </span>
                    <span className="text-sm sm:text-base leading-snug pt-0.5">{opt.text}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between pt-8 mt-8 border-t border-slate-100">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous</span>
            </button>

            {currentIdx < exam.questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(exam.questions.length - 1, i + 1))}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm cursor-pointer"
              >
                <span>Next Question</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={submitExam}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Submitting...' : 'Submit Examination'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Question Navigation Panel */}
        <aside className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Question Navigator
            </h3>

            <div className="grid grid-cols-5 gap-2">
              {exam.questions.map((q, idx) => {
                const isAnswered = Boolean(answers[q.assignedId]);
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={q.assignedId}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-9 rounded-lg text-xs font-bold transition cursor-pointer ${
                      isCurrent
                        ? 'ring-2 ring-blue-700 ring-offset-1 bg-blue-700 text-white'
                        : isAnswered
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    {q.questionOrder}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-100 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded bg-emerald-100 border border-emerald-300 inline-block" />
                <span>Answered ({answeredCount})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded bg-slate-100 border border-slate-200 inline-block" />
                <span>Unanswered ({exam.questions.length - answeredCount})</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={submitExam}
            className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-blue-900 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
          >
            <CheckCircle2 className="w-4 h-4 text-amber-400" />
            <span>{submitting ? 'Submitting...' : 'Finish & Submit'}</span>
          </button>
        </aside>
      </main>
    </div>
  );
}
