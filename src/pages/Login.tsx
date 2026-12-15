import ExamSimulaLogo from "../components/common/Logo";
import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { ShieldCheck } from 'lucide-react';
import { Screenshot } from '../components/common/Screenshot';
import { Footer, getStudentAppUrl } from '../components/layout/Footer';
import { LIVE_EXAMS, QUICK_STEPS } from '../constants/teacherLanding';

function TeacherIntro() {
  return (
    <section aria-label="How ExamSimula works" className="w-full max-w-md lg:max-w-none">
      <ol className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-5">
        {QUICK_STEPS.map((step, index) => (
          <li key={step.title} className="flex lg:flex-col items-start gap-3">
            <span className="w-8 h-8 shrink-0 rounded-lg bg-[#003fb1] dark:bg-blue-600 text-white font-bold text-sm flex items-center justify-center">
              {index + 1}
            </span>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white">{step.title}</h3>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-6">
        <Screenshot
          src="/landing/dashboard.jpg"
          alt="Teacher dashboard with a shareable link, sample earnings and test attempts"
          demo
          eager
          aspect="aspect-[16/10] sm:aspect-[14/5]"
        />
      </div>

      <div className="mt-5 flex flex-col sm:flex-row sm:flex-wrap gap-x-6 gap-y-2 text-sm">
        <p className="text-slate-600 dark:text-slate-300">
          Live now: <strong className="text-slate-900 dark:text-white">{LIVE_EXAMS.join(' · ')}</strong>
        </p>
        <p className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <ShieldCheck className="w-4 h-4 shrink-0 text-[#003fb1] dark:text-blue-400" />
          Proctored tests with cheating alerts
        </p>
      </div>
    </section>
  );
}

export function Login() {
  const { isLoggedIn, isLoadingAuth, user } = useAuth();
  const navigate = useNavigate();

  const hostname = window.location.hostname;
  const isTeacherDomain = hostname.startsWith('teacher');
  const isAdminDomain = hostname.startsWith('admin');
  const isGeneralDomain = !isTeacherDomain && !isAdminDomain;

  useEffect(() => {
    if (isLoggedIn && user) {
      const role = (user.role || '').toUpperCase();
      if (isAdminDomain || role === 'ADMIN' || role === 'TEACHER') {
        navigate('/dashboard', { replace: true });
      } else {
        // Students and unverified applicants land strictly on /registration
        navigate('/registration', { replace: true });
      }
    }
  }, [isLoggedIn, user, navigate, isAdminDomain]);

  if (isLoadingAuth || isLoggedIn) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#faf8ff] dark:bg-[#1a1e29]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-4 border-[#003fb1] dark:border-blue-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-500 dark:text-slate-400 font-medium">Verifying Session...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf8ff] dark:bg-[#1a1e29] flex flex-col justify-between items-center transition-colors">
      <div
        className={`w-full flex-grow flex items-center justify-center p-4 ${
          isAdminDomain ? '' : 'flex-col lg:flex-row gap-10 lg:gap-14 max-w-6xl py-8 lg:px-6'
        }`}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white dark:bg-[#252b3b] max-w-md w-full lg:shrink-0 rounded-2xl shadow-xl shadow-slate-900/10 border border-slate-200 dark:border-slate-700/70 p-8 flex flex-col transition-colors"
        >
          <div className="flex flex-col items-center gap-3 mb-8 justify-center">
            <ExamSimulaLogo
              size={48}
              cutoutStrokeClass="stroke-white dark:stroke-[#252b3b]"
              cutoutFillClass="fill-white dark:fill-[#252b3b]"
            />
            <span className="font-sans font-bold text-2xl text-slate-800 dark:text-white tracking-tight">ExamSimula</span>
          </div>

          <h2 className="text-2xl font-bold text-center text-slate-900 dark:text-white mb-2">
            {isAdminDomain ? 'Welcome Back' : 'Welcome to ExamSimula for Teachers'}
          </h2>
          <p className="text-center text-slate-500 dark:text-slate-400 mb-8 text-sm">
            {isAdminDomain
              ? "Please log in to your Admin account."
              : "Upload a question paper PDF, get a CBT test series under your own name, and keep 70% of every sale through your link."}
          </p>

          <div className="flex flex-col gap-4">
            {(isTeacherDomain || isGeneralDomain) && (
              <>
                <Link
                  to="/registration"
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-[#003fb1] dark:bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-800 dark:hover:bg-blue-700 transition-colors shadow-md shadow-blue-900/20"
                >
                  Create free teacher account
                </Link>
                <a
                  href={`${import.meta.env.VITE_AUTH_URL}/api/v1/auth/google/login?role=TEACHER&redirect_url=${encodeURIComponent(window.location.origin)}`}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-white dark:bg-transparent border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-100 rounded-xl font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Log in
                </a>
              </>
            )}

            {isAdminDomain && (
              <a
                href={`${import.meta.env.VITE_AUTH_URL}/api/v1/auth/google/login?role=ADMIN&redirect_url=${encodeURIComponent(window.location.origin)}`}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-[#003fb1] dark:bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-800 dark:hover:bg-blue-700 transition-colors shadow-md shadow-blue-900/20"
              >
                Admin Login
              </a>
            )}
          </div>

          <p className="text-center text-xs text-slate-400 dark:text-slate-500 mt-8">
            {isAdminDomain ? 'By logging in' : 'By continuing'}, you agree to the ExamSimula{' '}
            <a href={getStudentAppUrl('/terms')} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline font-medium">
              Terms of Use
            </a>{' '}
            and{' '}
            <a href={getStudentAppUrl('/privacy')} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline font-medium">
              Privacy Policy
            </a>.
          </p>
        </motion.div>
        {!isAdminDomain && <TeacherIntro />}
      </div>
      <Footer compact />
    </div>
  );
}
