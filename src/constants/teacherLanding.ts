/**
 * Copy for the public teacher landing page, taken from the
 * "ExamSimula 30-day teacher onboarding campaign" plan.
 *
 * Rule of thumb when editing: the 70% share applies to sales made through the
 * teacher's own link, so always say "through your link" next to the number.
 */

const SUPPORT_EMAIL = 'support@examsimula.com';

// Digits only, with country code (e.g. 91XXXXXXXXXX). Until it is set, the
// "send us a paper" buttons open an email instead.
const whatsappNumber = String(import.meta.env.VITE_TEACHER_WHATSAPP_NUMBER || '').replace(/\D/g, '');

const SAMPLE_PAPER_MESSAGE =
  "Hi ExamSimula, I'm a teacher and I'd like one of my question papers digitised as a free sample CBT test.";

export const hasWhatsApp = whatsappNumber.length > 0;

export const samplePaperUrl = hasWhatsApp
  ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(SAMPLE_PAPER_MESSAGE)}`
  : `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Free sample: digitise my question paper')}&body=${encodeURIComponent(
      `${SAMPLE_PAPER_MESSAGE}\n\nI have attached the PDF.\n\nName:\nExam:\nPhone / WhatsApp:`
    )}`;

export const LIVE_EXAMS = ['JEE', 'NEET', 'CUET', 'SSC', 'Railway'];

/** Short version of HOW_IT_WORKS, shown next to the login card. */
export const QUICK_STEPS = [
  { title: 'Upload your PDF', text: 'Any question paper in English.' },
  { title: 'We build the CBT test', text: 'Ready in minutes. You review it and set the price.' },
  { title: 'Share your link and earn', text: 'Keep 70% of every sale through your link.' },
];

export const HOW_IT_WORKS = [
  {
    title: 'Sign up free',
    text: 'Create your account on the teacher portal.',
  },
  {
    title: 'Upload your question paper PDF',
    text: 'Our AI turns it into a CBT test in minutes. You review and fix anything before it goes live.',
    image: { src: '/landing/review.jpg', alt: 'Review screen showing a digitised maths question with its options and answer' },
  },
  {
    title: 'Set your price and publish',
    text: 'Your test series goes live under your own name.',
    image: { src: '/landing/question-papers.jpg', alt: 'Question papers screen listing published tests with their prices', demo: true },
  },
  {
    title: 'Share your link',
    text: 'Post it on YouTube, Telegram or WhatsApp. Students buy and start instantly.',
    image: { src: '/landing/dashboard.jpg', alt: 'Teacher dashboard with a personal link to copy and share', demo: true },
  },
];

export const FAQS = [
  {
    q: 'Do I need technical knowledge?',
    a: 'No. Upload a PDF; we handle the rest.',
  },
  {
    q: 'How much do I earn?',
    a: '70% of every sale through your link, at a price you set.',
  },
  {
    q: 'Who owns my questions?',
    a: 'You do, 100%. ExamSimula only gets a non-exclusive right to host and deliver them.',
  },
  {
    q: 'When do I get paid?',
    a: 'Between the 1st and 5th of every month, to your bank or UPI.',
  },
  {
    q: 'Is there a fee?',
    a: 'No joining fee, no monthly fee, no hidden cost.',
  },
  {
    q: 'Which exams?',
    a: 'JEE, NEET, CUET, SSC and Railway today.',
  },
  {
    q: 'Which languages?',
    a: 'English papers today.',
  },
  {
    q: 'What if I have only a few students?',
    a: 'No minimum. 10 students or 1,000, you keep 70% of every sale through your link.',
  },
  {
    q: 'Can students find my test without my link?',
    a: "Yes. Your test can also appear in the ExamSimula marketplace, and you earn on those sales too, at a different share. We'll walk you through the details during onboarding.",
  },
];
