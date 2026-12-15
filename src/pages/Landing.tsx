import ExamSimulaLogo from '../components/common/Logo';
import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  ChevronDown,
  FileUp,
  Mail,
  MessageCircle,
  MonitorCheck,
  ShieldCheck,
  Tag,
  Trophy,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Screenshot } from '../components/common/Screenshot';
import { Footer } from '../components/layout/Footer';
import { FAQS, HOW_IT_WORKS, hasWhatsApp, samplePaperUrl } from '../constants/teacherLanding';

const STUDENT_BENEFITS = [
  {
    icon: MonitorCheck,
    text: 'A real exam-like CBT interface with a timer, proctored with cheating alerts so results stay fair',
  },
  { icon: Trophy, text: 'Instant results and rank percentile' },
  { icon: BarChart3, text: 'Chapter-level analysis of strengths and gaps' },
  { icon: BookOpenCheck, text: 'Detailed solutions for every question' },
];

const TEACHER_BENEFITS = [
  {
    icon: ShieldCheck,
    title: 'Your questions stay yours',
    text: 'You keep 100% ownership and can unpublish any time.',
  },
  { icon: Tag, title: 'Your brand', text: 'Students see your name and your test series.' },
  { icon: Wrench, title: 'No tech work', text: 'No website, no app, no payment gateway.' },
  {
    icon: Users,
    title: 'For YouTube educators and coaching institutes',
    text: 'Move from paper or OMR tests to CBT without building software.',
  },
];

const cardClass =
  'bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700/70 rounded-2xl shadow-sm';
const headingClass = 'text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white';
const bodyClass = 'text-slate-600 dark:text-slate-300 leading-relaxed';

function LaunchButton({ children, onBlue = false }: { children: React.ReactNode; onBlue?: boolean }) {
  return (
    <Link
      to="/registration"
      className={`inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl font-semibold text-center transition-colors shadow-md shadow-blue-900/20 ${
        onBlue
          ? 'bg-white text-[#003fb1] hover:bg-blue-50'
          : 'bg-[#003fb1] dark:bg-blue-600 text-white hover:bg-blue-800 dark:hover:bg-blue-700'
      }`}
    >
      {children}
      <ArrowRight className="w-4 h-4 shrink-0" />
    </Link>
  );
}

function SamplePaperButton({ children, onBlue = false }: { children: React.ReactNode; onBlue?: boolean }) {
  const Icon = hasWhatsApp ? MessageCircle : Mail;
  return (
    <a
      href={samplePaperUrl}
      {...(hasWhatsApp ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className={`inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl font-semibold text-center border transition-colors ${
        onBlue
          ? 'border-white/40 text-white hover:bg-white/10'
          : 'bg-white dark:bg-[#252b3b] border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
      }`}
    >
      <Icon className="w-4 h-4 shrink-0" />
      {children}
    </a>
  );
}

export function Landing() {
  const { isLoggedIn, isLoadingAuth, token, user } = useAuth();

  // Google sign-in for admins returns to "/", and signed-in users should never be pitched to.
  if (window.location.hostname.startsWith('admin')) {
    return <Navigate to="/dashboard" replace />;
  }
  if (isLoggedIn) {
    const isApplicant = (user?.role || '').toUpperCase() === 'STUDENT';
    return <Navigate to={isApplicant ? '/registration' : '/dashboard'} replace />;
  }
  // Only returning users with a stored session wait here; new visitors see the page at once.
  if (isLoadingAuth && token) {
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
    <div className="min-h-screen bg-[#faf8ff] dark:bg-[#1a1e29] text-[#191b23] dark:text-slate-100 font-sans antialiased transition-colors">
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#1f2430]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2 min-w-0">
            <ExamSimulaLogo
              size={32}
              cutoutStrokeClass="stroke-white dark:stroke-[#1f2430]"
              cutoutFillClass="fill-white dark:fill-[#1f2430]"
            />
            <span className="font-bold text-lg tracking-tight text-slate-800 dark:text-white">ExamSimula</span>
          </Link>
          <nav className="flex items-center gap-4 sm:gap-6 text-sm font-semibold text-slate-600 dark:text-slate-300">
            <a href="#how-it-works" className="hidden md:block hover:text-[#003fb1] dark:hover:text-blue-400">How it works</a>
            <a href="#earnings" className="hidden md:block hover:text-[#003fb1] dark:hover:text-blue-400">Earnings</a>
            <a href="#faq" className="hidden md:block hover:text-[#003fb1] dark:hover:text-blue-400">FAQ</a>
            <Link to="/login" className="py-2 whitespace-nowrap hover:text-[#003fb1] dark:hover:text-blue-400">Log in</Link>
            <Link
              to="/registration"
              className="py-2 px-3.5 rounded-lg bg-[#003fb1] dark:bg-blue-600 text-white whitespace-nowrap hover:bg-blue-800 dark:hover:bg-blue-700 transition-colors"
            >
              Sign up free
            </Link>
          </nav>
        </div>
      </header>

      <main>
        {/* 1. Hero */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-14 sm:pt-16 sm:pb-20 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12 items-center">
          <div>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.1] text-slate-900 dark:text-white">
              Your test series. Your brand. <span className="text-[#003fb1] dark:text-blue-400">Your price.</span>
            </h1>
            <p className={`mt-5 text-base sm:text-lg ${bodyClass}`}>
              Upload a question paper PDF and get a real CBT mock-test series for your JEE, NEET, CUET, SSC or Railway
              students. You set the price and keep 70% of every sale through your link. We handle hosting, payments and
              instant student access.
            </p>
            <div className="mt-7 flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-3">
              <LaunchButton>Launch your test series (free)</LaunchButton>
              <SamplePaperButton>Send us one paper, we&apos;ll digitise it free</SamplePaperButton>
            </div>
            <p className="mt-4 text-sm font-medium text-slate-500 dark:text-slate-400">
              Free to join · No monthly fee · Paid monthly to your bank or UPI
            </p>
          </div>

          <div className="space-y-4">
            <figure>
              <figcaption className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                <FileUp className="w-4 h-4 text-[#003fb1] dark:text-blue-400" />
                You upload a PDF
              </figcaption>
              <Screenshot src="/landing/upload-pdf.jpg" alt="Upload screen where a teacher adds a question paper PDF and sets a price" eager aspect="aspect-[2/1]" />
            </figure>
            <figure>
              <figcaption className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                <MonitorCheck className="w-4 h-4 text-[#003fb1] dark:text-blue-400" />
                Your students get a CBT test
              </figcaption>
              <Screenshot src="/landing/cbt-interface.jpg" alt="Student CBT screen with a timer, a physics question and the question palette" eager demo aspect="aspect-[15/8]" />
            </figure>
          </div>
        </section>

        {/* 2. Problem */}
        <section className="bg-white dark:bg-[#1f2430] border-y border-slate-200 dark:border-slate-800">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
            <h2 className={headingClass}>The problem you already know</h2>
            <p className={`mt-4 text-base sm:text-lg ${bodyClass}`}>
              Your students keep asking, <strong className="text-slate-900 dark:text-white">&ldquo;Sir, test series kab aayegi?&rdquo;</strong>{' '}
              You already write the questions. What&apos;s missing is a test platform, a payment gateway and someone to
              run it. That&apos;s us.
            </p>
          </div>
        </section>

        {/* 3. How it works */}
        <section id="how-it-works" className="scroll-mt-16 max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className={headingClass}>How it works</h2>
          <ol className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-5">
            {HOW_IT_WORKS.map((step, index) => (
              <li key={step.title} className={`${cardClass} p-5 sm:p-6 flex flex-col gap-5`}>
                <div className="flex items-start gap-4">
                  <span className="w-8 h-8 shrink-0 rounded-lg bg-[#003fb1] dark:bg-blue-600 text-white font-bold text-sm flex items-center justify-center">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="font-bold text-lg text-slate-900 dark:text-white">{step.title}</h3>
                    <p className={`mt-1 text-sm ${bodyClass}`}>{step.text}</p>
                  </div>
                </div>
                {step.image ? (
                  <Screenshot {...step.image} />
                ) : (
                  <div className="flex-1 flex flex-col items-start justify-center gap-4 rounded-xl bg-blue-50 dark:bg-[#1a1e29] border border-blue-100 dark:border-slate-700 p-5 sm:p-6">
                    <p className="font-semibold text-slate-800 dark:text-slate-100">
                      No joining fee and no monthly fee. Sign in with your Google account to start.
                    </p>
                    <Link to="/registration" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#003fb1] dark:text-blue-400 hover:underline">
                      Create your free account <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </section>

        {/* 4. Earnings */}
        <section id="earnings" className="scroll-mt-16 bg-[#003fb1] text-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
            <div>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">You keep 70%</h2>
              <p className="mt-4 text-base sm:text-lg text-blue-100 leading-relaxed">
                Every time a student buys through your link, 70% is yours. No joining fee, no monthly fee, no minimum
                number of students.
              </p>
              <p className="mt-4 text-base sm:text-lg text-blue-100 leading-relaxed">
                Payouts go to your bank account or UPI between the 1st and 5th of every month, with a full sales
                breakdown in your dashboard.
              </p>
            </div>
            <Screenshot src="/landing/dashboard.jpg" alt="Teacher dashboard showing sample earnings, pending payout and test attempts" demo aspect="aspect-[14/5]" />
          </div>
        </section>

        {/* 5. Students */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className={headingClass}>What your students get</h2>
          <ul className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
            {STUDENT_BENEFITS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3">
                <Icon className="w-5 h-5 mt-0.5 shrink-0 text-[#003fb1] dark:text-blue-400" />
                <span className="text-slate-700 dark:text-slate-200 leading-relaxed">{text}</span>
              </li>
            ))}
          </ul>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-5">
            <Screenshot src="/landing/analytics.jpg" alt="Sample student result with score, percentile and chapter-level strengths and gaps" demo aspect="aspect-[10/9]" />
            <Screenshot src="/landing/explanations.jpg" alt="Sample step-by-step solution shown to a student after the test" demo aspect="aspect-[10/9]" />
          </div>
        </section>

        {/* 6. Built for teachers + 7. Proof */}
        <section className="bg-white dark:bg-[#1f2430] border-y border-slate-200 dark:border-slate-800">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
            <h2 className={headingClass}>Built for teachers, not tech teams</h2>
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-7">
              {TEACHER_BENEFITS.map(({ icon: Icon, title, text }) => (
                <div key={title} className="flex items-start gap-4">
                  <span className="p-2.5 rounded-xl shrink-0 bg-blue-50 dark:bg-slate-800 text-[#003fb1] dark:text-blue-400">
                    <Icon className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white">{title}</h3>
                    <p className={`mt-1 text-sm ${bodyClass}`}>{text}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-12 pt-8 border-t border-slate-200 dark:border-slate-700 text-lg font-semibold text-slate-800 dark:text-slate-100">
              Pankaj Gupta, SSC and Railway educator, runs his CBT test series on ExamSimula.
            </p>
          </div>
        </section>

        {/* 8. FAQ */}
        <section id="faq" className="scroll-mt-16 max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className={headingClass}>Questions teachers ask</h2>
          <div className={`mt-8 ${cardClass} divide-y divide-slate-200 dark:divide-slate-700/70`}>
            {FAQS.map(({ q, a }) => (
              <details key={q} className="group">
                <summary className="flex items-center justify-between gap-4 p-5 cursor-pointer list-none [&::-webkit-details-marker]:hidden font-semibold text-slate-900 dark:text-white">
                  {q}
                  <ChevronDown className="w-4 h-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
                </summary>
                <p className={`px-5 pb-5 text-sm sm:text-base ${bodyClass}`}>{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* 9. Final call to action */}
        <section className="bg-[#003fb1] text-white">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20 text-center">
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Turn your next question paper into income.</h2>
            <div className="mt-8 flex flex-col sm:flex-row justify-center gap-3">
              <LaunchButton onBlue>Launch your test series</LaunchButton>
              <SamplePaperButton onBlue>{hasWhatsApp ? 'WhatsApp us your paper' : 'Email us your paper'}</SamplePaperButton>
            </div>
          </div>
        </section>
      </main>

      <Footer compact />
    </div>
  );
}
