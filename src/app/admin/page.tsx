'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  Shield,
  Users,
  FileCheck2,
  AlertTriangle,
  Settings,
  BookOpen,
  Download,
  LogOut,
  Search,
  RotateCcw,
  Eye,
  X,
  Trash2,
} from 'lucide-react';

interface OverviewStats {
  totalStudents: number;
  totalAttempts: number;
  completedAttempts: number;
  terminatedAttempts: number;
  activeAttempts: number;
  totalViolations: number;
  averageMarks: number;
  highestMarks: number;
  lowestMarks: number;
}

interface StudentRow {
  studentId: string;
  name: string;
  usn: string;
  attemptsCount: number;
  latestAttemptId: string | null;
  latestExamCode: string | null;
  score: number;
  totalQuestions: number;
  percentage: number;
  status: string;
  date: string;
}

interface QuestionRow {
  id: number;
  source_question_number: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: string;
}

interface ViolationRow {
  id: string;
  student_name: string;
  usn: string;
  violation_type: string;
  details: string | null;
  attempt_status: string;
  created_at: string;
}

interface StudentDetail {
  student: { id: string; name: string; usn: string };
  attempts: {
    id: string;
    exam_code: string;
    status: string;
    score: number;
    total_questions: number;
    percentage: number;
    started_at: string;
    submitted_at: string | null;
    questions: {
      question_order: number;
      question_text: string;
      selected_option: string | null;
      correct_option: string;
      is_correct: number;
    }[];
  }[];
  violations: ViolationRow[];
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [tab, setTab] = useState<'overview' | 'students' | 'questions' | 'violations' | 'settings'>('overview');
  const [loading, setLoading] = useState(true);

  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [statusBreakdown, setStatusBreakdown] = useState<{ name: string; value: number }[]>([]);
  const [violationsByType, setViolationsByType] = useState<{ violation_type: string; count: number }[]>([]);

  const [students, setStudents] = useState<StudentRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedStudent, setSelectedStudent] = useState<StudentDetail | null>(null);

  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [violations, setViolations] = useState<ViolationRow[]>([]);
  const [settings, setSettings] = useState({
    exam_title: 'Module 4 – Software Project Management Examination',
    duration_minutes: 30,
    questions_per_exam: 30,
  });
  const [settingsSaved, setSettingsSaved] = useState(false);

  const loadOverview = useCallback(async () => {
    const res = await fetch('/api/admin/overview');
    if (res.status === 401) {
      router.replace('/admin/login');
      return false;
    }
    const json = await res.json();
    setStats(json.stats);
    setStatusBreakdown(json.statusBreakdown || []);
    setViolationsByType(json.violationsByType || []);
    return true;
  }, [router]);

  const loadStudents = useCallback(async () => {
    const res = await fetch(
      `/api/admin/students?q=${encodeURIComponent(search)}&status=${encodeURIComponent(statusFilter)}`
    );
    if (res.ok) {
      const json = await res.json();
      setStudents(json.students || []);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadOverview().then((ok) => {
      if (ok) {
        loadStudents();
        fetch('/api/admin/questions').then((r) => r.json()).then((d) => setQuestions(d.questions || []));
        fetch('/api/admin/violations').then((r) => r.json()).then((d) => setViolations(d.violations || []));
        fetch('/api/admin/settings').then((r) => r.json()).then((d) => d.settings && setSettings(d.settings));
        setLoading(false);
      }
    });
  }, [loadOverview, loadStudents]);

  useEffect(() => {
    if (!loading) loadStudents();
  }, [search, statusFilter, loading, loadStudents]);

  // Live auto-refresh every 5 seconds without manual page reload
  useEffect(() => {
    if (loading) return;
    const interval = setInterval(() => {
      loadOverview();
      loadStudents();
      fetch('/api/admin/violations')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d?.violations && setViolations(d.violations))
        .catch(() => {});
    }, 5000);
    return () => clearInterval(interval);
  }, [loading, loadOverview, loadStudents]);

  async function viewStudentDetail(studentId: string) {
    const res = await fetch(`/api/admin/students/${studentId}`);
    if (res.ok) {
      setSelectedStudent(await res.json());
    }
  }

  async function resetStudentHistory(studentId: string) {
    const res = await fetch(`/api/admin/students/${studentId}`, { method: 'POST' });
    if (res.ok) {
      alert('Student question history has been reset.');
      viewStudentDetail(studentId);
    }
  }

  async function deleteStudent(studentId: string, name: string) {
    if (!confirm(`Are you sure you want to permanently delete ${name} and all their examination records?`)) {
      return;
    }
    const res = await fetch(`/api/admin/students/${studentId}`, { method: 'DELETE' });
    if (res.ok) {
      if (selectedStudent?.student.id === studentId) {
        setSelectedStudent(null);
      }
      loadStudents();
      loadOverview();
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSettingsSaved(false);
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    if (res.ok) {
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 3000);
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/admin/logout', { method: 'POST' });
    router.replace('/admin/login');
  }

  if (loading || !stats) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-slate-900 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {/* Admin Header */}
      <header className="bg-slate-950 text-white border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold">Brindavan College of Engineering — Admin</h1>
            <p className="text-xs text-slate-400">SPM Examination Management Console</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-full">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Live Updates
          </span>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 px-3.5 py-2 rounded-lg border border-slate-700 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <div className="bg-white border-b border-slate-200 px-6">
        <div className="max-w-7xl mx-auto flex gap-2 overflow-x-auto py-2">
          {[
            { id: 'overview', label: 'Overview & Analytics', icon: FileCheck2 },
            { id: 'students', label: 'Student Records', icon: Users },
            { id: 'questions', label: `Question Bank (${questions.length})`, icon: BookOpen },
            { id: 'violations', label: `Violations (${violations.length})`, icon: AlertTriangle },
            { id: 'settings', label: 'Exam Settings', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <main className="max-w-7xl w-full mx-auto p-6 space-y-6 flex-1">
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-xl font-bold text-slate-900">Examination Statistics</h2>
              <div className="flex flex-wrap gap-3">
                <a
                  href="/api/admin/reports/pdf?type=all_results"
                  className="flex items-center gap-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white px-4 py-2.5 rounded-xl"
                >
                  <Download className="w-4 h-4" />
                  <span>All Results (PDF)</span>
                </a>
                <a
                  href="/api/admin/reports/pdf?type=violations"
                  className="flex items-center gap-2 text-xs font-semibold bg-red-700 hover:bg-red-800 text-white px-4 py-2.5 rounded-xl"
                >
                  <Download className="w-4 h-4" />
                  <span>Violations Report (PDF)</span>
                </a>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {[
                { label: 'Registered Students', value: stats.totalStudents },
                { label: 'Total Exams Started', value: stats.totalAttempts },
                { label: 'Completed', value: stats.completedAttempts },
                { label: 'Terminated', value: stats.terminatedAttempts },
                { label: 'Active Now', value: stats.activeAttempts },
                { label: 'Average Marks', value: stats.averageMarks },
                { label: 'Highest Marks', value: stats.highestMarks },
                { label: 'Lowest Marks', value: stats.lowestMarks },
                { label: 'Total Violations', value: stats.totalViolations },
              ].map((card) => (
                <div
                  key={card.label}
                  className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm"
                >
                  <p className="text-xs font-semibold text-slate-500 uppercase">{card.label}</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">{card.value}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <h3 className="text-sm font-bold text-slate-800 mb-4">Attempt Status Breakdown</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={statusBreakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="value" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <h3 className="text-sm font-bold text-slate-800 mb-4">Violations by Type</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={violationsByType}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="violation_type" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#b91c1c" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'students' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by Student Name or USN..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="COMPLETED">Completed</option>
                <option value="TERMINATED">Terminated</option>
                <option value="ACTIVE">Active</option>
                <option value="NOT_STARTED">Not Started</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Student Name</th>
                    <th className="py-3 px-4 font-semibold">USN</th>
                    <th className="py-3 px-4 font-semibold">Attempts</th>
                    <th className="py-3 px-4 font-semibold">Score</th>
                    <th className="py-3 px-4 font-semibold">Percentage</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((s) => (
                    <tr key={s.studentId} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium">{s.name}</td>
                      <td className="py-3 px-4 font-mono text-xs">{s.usn}</td>
                      <td className="py-3 px-4">{s.attemptsCount}</td>
                      <td className="py-3 px-4 font-semibold">
                        {s.score} / {s.totalQuestions}
                      </td>
                      <td className="py-3 px-4">{s.percentage}%</td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                            s.status === 'COMPLETED'
                              ? 'bg-emerald-100 text-emerald-700'
                              : s.status === 'TERMINATED'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => viewStudentDetail(s.studentId)}
                            className="text-blue-700 hover:underline font-semibold text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Details
                          </button>
                          <button
                            onClick={() => deleteStudent(s.studentId, s.name)}
                            className="text-red-600 hover:underline font-semibold text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'questions' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <h2 className="text-lg font-bold">Question Bank ({questions.length} Questions)</h2>
            <div className="space-y-4">
              {questions.map((q) => (
                <div key={q.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <p className="font-semibold text-slate-900">
                    Q{q.source_question_number}. {q.question_text}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                    {(['A', 'B', 'C', 'D'] as const).map((k) => {
                      const text = q[`option_${k.toLowerCase()}` as keyof QuestionRow] as string;
                      const isCorrect = q.correct_option === k;
                      return (
                        <div
                          key={k}
                          className={`px-3 py-2 rounded-lg border ${
                            isCorrect
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          {k}) {text}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'violations' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Violation Monitoring</h2>
              <a
                href="/api/admin/reports/pdf?type=violations"
                className="flex items-center gap-2 text-xs font-semibold bg-red-700 text-white px-4 py-2 rounded-xl"
              >
                <Download className="w-4 h-4" />
                <span>Download PDF</span>
              </a>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">USN</th>
                    <th className="py-3 px-4">Violation Type</th>
                    <th className="py-3 px-4">Attempt Status</th>
                    <th className="py-3 px-4">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {violations.map((v) => (
                    <tr key={v.id}>
                      <td className="py-3 px-4 font-medium">{v.student_name}</td>
                      <td className="py-3 px-4 font-mono text-xs">{v.usn}</td>
                      <td className="py-3 px-4 text-red-700 font-semibold">{v.violation_type}</td>
                      <td className="py-3 px-4">{v.attempt_status}</td>
                      <td className="py-3 px-4 text-xs text-slate-500">
                        {new Date(v.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <form
            onSubmit={saveSettings}
            className="max-w-xl bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5"
          >
            <h2 className="text-lg font-bold">Examination Settings</h2>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Examination Title
              </label>
              <input
                type="text"
                value={settings.exam_title}
                onChange={(e) => setSettings({ ...settings, exam_title: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Duration (Minutes)
              </label>
              <input
                type="number"
                min={5}
                max={180}
                value={settings.duration_minutes}
                onChange={(e) =>
                  setSettings({ ...settings, duration_minutes: Number(e.target.value) })
                }
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Questions Per Examination
              </label>
              <input
                type="number"
                min={5}
                max={98}
                value={settings.questions_per_exam}
                onChange={(e) =>
                  setSettings({ ...settings, questions_per_exam: Number(e.target.value) })
                }
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="flex items-center gap-4">
              <button
                type="submit"
                className="bg-slate-900 hover:bg-blue-900 text-white font-semibold px-6 py-2.5 rounded-xl text-sm cursor-pointer"
              >
                Save Settings
              </button>
              {settingsSaved && (
                <span className="text-sm text-emerald-700 font-semibold">Settings saved!</span>
              )}
            </div>
          </form>
        )}
      </main>

      {/* Student Detail Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-xl font-bold">{selectedStudent.student.name}</h3>
                <p className="text-sm text-slate-500 font-mono">{selectedStudent.student.usn}</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => resetStudentHistory(selectedStudent.student.id)}
                  className="flex items-center gap-1.5 text-xs font-semibold bg-amber-100 text-amber-800 px-3 py-2 rounded-lg hover:bg-amber-200 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Question History
                </button>
                <button
                  onClick={() => setSelectedStudent(null)}
                  className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {selectedStudent.attempts.map((a) => (
              <div key={a.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-sm">{a.exam_code}</span>
                    <span className="ml-3 text-xs font-semibold px-2 py-0.5 rounded bg-slate-100">
                      {a.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold">
                      {a.score}/{a.total_questions} ({a.percentage}%)
                    </span>
                    <a
                      href={`/api/admin/reports/pdf?type=student_detail&attemptId=${a.id}`}
                      className="text-xs bg-blue-700 text-white px-3 py-1.5 rounded-lg flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PDF
                    </a>
                  </div>
                </div>

                <div className="max-h-60 overflow-y-auto space-y-2 text-xs">
                  {a.questions.map((q) => (
                    <div key={q.question_order} className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                      <p className="font-semibold text-slate-800">
                        Q{q.question_order}. {q.question_text}
                      </p>
                      <p className="text-slate-600 mt-1">
                        Selected: <strong>{q.selected_option ?? 'None'}</strong> | Correct:{' '}
                        <strong className="text-emerald-700">{q.correct_option}</strong>
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
