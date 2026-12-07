'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { GraduationCap, ShieldCheck, ArrowRight, AlertCircle, BookOpen, Eye, EyeOff } from 'lucide-react';

export default function StudentLoginPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [usn, setUsn] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/student/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, usn }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Login failed. Please check your details.');
        setLoading(false);
        return;
      }
      router.push('/dashboard');
    } catch {
      setError('Network error. Please try again.');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 flex flex-col justify-between p-4 sm:p-8">
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between py-2">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-amber-400 font-semibold">
              Brindavan College of Engineering
            </p>
            <h1 className="text-sm sm:text-base font-semibold text-slate-100">
              Module 4 – Software Project Management Examination
            </h1>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-300 bg-white/5 px-3 py-1.5 rounded-full border border-white/10">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Proctored Assessment Environment</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center my-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden"
        >
          <div className="bg-gradient-to-r from-slate-900 to-blue-900 px-8 py-7 text-white">
            <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold uppercase tracking-wider mb-2">
              <BookOpen className="w-4 h-4" />
              <span>Candidate Sign In</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight">Student Examination Login</h2>
            <p className="text-slate-300 text-sm mt-1.5">
              Your username is your name and your password is your USN.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-8 space-y-5">
            {error && (
              <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="student-name"
                className="block text-sm font-semibold text-slate-700 mb-1.5"
              >
                Student Name (Username)
              </label>
              <input
                id="student-name"
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition"
              />
            </div>

            <div>
              <label
                htmlFor="student-usn"
                className="block text-sm font-semibold text-slate-700 mb-1.5"
              >
                USN (Password)
              </label>
              <div className="relative">
                <input
                  id="student-usn"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={usn}
                  onChange={(e) => setUsn(e.target.value)}
                  placeholder="Enter your University Seat Number"
                  className="w-full px-4 py-3 pr-11 rounded-xl border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition uppercase"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide USN' : 'Show USN'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-gradient-to-r from-blue-700 to-blue-800 hover:from-blue-800 hover:to-slate-900 text-white font-semibold py-3.5 px-6 rounded-xl shadow-lg shadow-blue-900/20 flex items-center justify-center gap-2 transition-all duration-200 disabled:opacity-60 cursor-pointer"
            >
              <span>{loading ? 'Verifying Credentials...' : 'Sign In to Examination Portal'}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>

            <div className="pt-3 border-t border-slate-100 text-center text-xs text-slate-500">
              Ensure a stable internet connection before beginning your assessment.
            </div>
          </form>
        </motion.div>
      </main>

      <footer className="max-w-6xl w-full mx-auto text-center text-xs text-slate-400 py-2">
        Brindavan College of Engineering • Module 4 – Software Project Management Examination Portal
      </footer>
    </div>
  );
}
