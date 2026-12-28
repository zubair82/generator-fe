import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowLeft, PlusCircle, Eye, Pencil, Check } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useUI } from '../contexts/UIContext';
import { LivePreview } from '../components/math/LivePreview';
import { MultilineMathField } from '../components/math/MultilineMathField';
import { MathToolbar } from '../components/common/MathToolbar';
import { smartFormatMath, normalizeQuestion } from '../utils/mathFormatters';
import { EXAM_CODES, getSubjectOptionsWithFallback } from '../constants/examConfig';

const API_URL = import.meta.env.VITE_API_URL;
const REVIEW_STATES = 'Reviewed,Sandbox-Verified,Sandbox-Skipped';

/** How many questions to keep loaded ahead of the one on screen. */
const PRELOAD_AHEAD = 3;
const SAVE_ATTEMPTS = 3;

const authHeader = () => ({ Authorization: `Bearer ${localStorage.getItem('auth_token')}` });

/** GET a variant endpoint. Resolves to the normalised question, or null when there is none (404). */
async function fetchVariantFrom(url: string): Promise<any | null> {
  const response = await fetch(url, { headers: authHeader() });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
  const data = await response.json();
  return data.question ? normalizeQuestion(data.question) : null;
}

interface SaveJob {
  questionId: number;
  questionNo: number;
  payload: Record<string, unknown>;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** PUT one variant, retrying network errors and server errors. Returns an error message, or null on success. */
async function saveVariant(job: SaveJob): Promise<string | null> {
  let lastError = 'Could not reach the server';
  for (let attempt = 1; attempt <= SAVE_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(`${API_URL}/api/production-questions/${job.questionId}`, {
        method: 'PUT',
        headers: { ...authHeader(), 'Content-Type': 'application/json' },
        body: JSON.stringify(job.payload),
      });
      if (res.ok) return null;
      const errorData = await res.json().catch(() => ({}));
      lastError =
        typeof errorData.detail === 'string'
          ? errorData.detail
          : errorData.detail
            ? JSON.stringify(errorData.detail)
            : `Server error ${res.status}`;
      // A rejected request (4xx) fails the same way every time.
      if (res.status < 500) return lastError;
    } catch {
      lastError = 'Could not reach the server';
    }
    if (attempt < SAVE_ATTEMPTS) await wait(1000 * 2 ** (attempt - 1));
  }
  return lastError;
}

export function Review() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const paper = searchParams.get('paper') || '';
  const { addToast } = useUI();

  // Local state
  const [currentQNo, setCurrentQNo] = useState<number | null>(null);
  const [totalQuestions, setTotalQuestions] = useState<number>(0);
  const [questionId, setQuestionId] = useState<number | null>(null);
  const [subject, setSubject] = useState('Mathematics');
  const [tag, setTag] = useState('');
  const [status, setStatus] = useState('Sandbox-Verified');
  const [examCode, setExamCode] = useState('');
  const [estimatedTime, setEstimatedTime] = useState('');
  const [questionType, setQuestionType] = useState('mcq');
  const [questionText, setQuestionText] = useState('');
  const [optionA, setOptionA] = useState('');
  const [optionB, setOptionB] = useState('');
  const [optionC, setOptionC] = useState('');
  const [optionD, setOptionD] = useState('');
  const [correctOption, setCorrectOption] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const [answer, setAnswer] = useState('');
  const [explanation, setExplanation] = useState('');
  const [diagrams, setDiagrams] = useState('');

  const [loading, setLoading] = useState(true);
  const [previewMode, setPreviewMode] = useState(true);
  const [metadataTab, setMetadataTab] = useState<'question' | 'paper'>('question');

  // Paper Metadata state
  const [paperMetaName, setPaperMetaName] = useState('');
  const [paperExamCode, setPaperExamCode] = useState('Select Code');
  const [paperType, setPaperType] = useState('Select One');
  const [paperYearAndShift, setPaperYearAndShift] = useState('');
  const [paperDuration, setPaperDuration] = useState('180');
  const [paperPrice, setPaperPrice] = useState('0');
  const [paperTotalQuestions, setPaperTotalQuestions] = useState('');
  const [isUpdatingPaper, setIsUpdatingPaper] = useState(false);

  const [activeFieldId, setActiveFieldId] = useState<string | null>(null);
  const [activeLineIndex, setActiveLineIndex] = useState<number>(0);

  const mfRefs = useRef<{ [key: string]: (HTMLElement | null)[] }>({});

  const handleFocus = (fieldId: string, lineIndex: number) => {
    setActiveFieldId(fieldId);
    setActiveLineIndex(lineIndex);
  };

  const handleInsertSymbol = (symbol: string) => {
    if (activeFieldId && mfRefs.current[activeFieldId] && mfRefs.current[activeFieldId][activeLineIndex]) {
      const mf = mfRefs.current[activeFieldId][activeLineIndex] as any;
      if (mf && typeof mf.insert === 'function') {
        mf.insert(symbol);
        mf.focus();
      }
    }
  };

  /** Shows one question in the editor. `pQ` is already normalised. */
  const showQuestion = (pQ: any) => {
    setCurrentQNo(pQ.question_no);
    setQuestionId(pQ.question_id);
    setSubject(pQ.subject || 'Mathematics');
    setTag(pQ.tag || '');
    setStatus(pQ.state || 'Sandbox-Verified');
    setExamCode(pQ.exam_code || '');
    setEstimatedTime(pQ.estimated_time_seconds !== undefined && pQ.estimated_time_seconds !== null ? String(pQ.estimated_time_seconds) : '');
    setQuestionType(pQ.question_type || 'mcq');

    setQuestionText(pQ.question_latex || '');
    setExplanation(pQ.explanation || '');
    const resolvedCorrect =
      pQ._correctOption ||
      (['A', 'B', 'C', 'D'].includes(String(pQ.answer || '').trim().toUpperCase())
        ? String(pQ.answer).trim().toUpperCase()
        : null);
    setAnswer(pQ.answer || resolvedCorrect || '');
    setCorrectOption((resolvedCorrect as 'A' | 'B' | 'C' | 'D' | null) || null);

    setDiagrams(pQ.diagrams || '');

    const opts = pQ.options || {};
    setOptionA(opts['A'] ?? '');
    setOptionB(opts['B'] ?? '');
    setOptionC(opts['C'] ?? '');
    setOptionD(opts['D'] ?? '');
  };

  // Questions loaded ahead of time, held in memory for this page, so moving on never
  // waits for the server. Keyed by what was asked for ("no:5", "to-review-after:5").
  const cacheRef = useRef(new Map<string, Promise<any | null>>());
  // Questions approved on this page, whether or not their save has finished.
  const approvedNosRef = useRef(new Set<number>());

  const remember = useCallback((q: any) => {
    if (q?.question_no) cacheRef.current.set(`no:${q.question_no}`, Promise.resolve(q));
  }, []);

  const loadVariant = useCallback((key: string, url: string) => {
    const cache = cacheRef.current;
    let pending = cache.get(key);
    if (!pending) {
      const request: Promise<any | null> = fetchVariantFrom(url);
      pending = request;
      request.then(
        (q) => {
          // Also file it under its number, so Next and Previous find it too.
          if (q?.question_no && !cache.has(`no:${q.question_no}`)) remember(q);
        },
        () => {
          // Failed loads are tried again next time instead of being cached.
          if (cache.get(key) === request) cache.delete(key);
        }
      );
      cache.set(key, request);
    }
    return pending;
  }, [remember]);

  const variantByNo = useCallback(
    (no: number) =>
      loadVariant(
        `no:${no}`,
        `${API_URL}/api/production-question?paper_name=${encodeURIComponent(paper)}&question_no=${no}&include_meta=false`
      ),
    [loadVariant, paper]
  );

  const nextToReviewAfter = useCallback(
    (no: number) =>
      loadVariant(
        `to-review-after:${no}`,
        `${API_URL}/api/production-questions/by-state?paper_name=${encodeURIComponent(paper)}&state=${REVIEW_STATES}&after_question_no=${no}&include_meta=false`
      ),
    [loadVariant, paper]
  );

  /** The next question after `no` that still needs review, skipping ones approved on this page. */
  const resolveNextToReview = useCallback(
    async (no: number) => {
      let candidate = await nextToReviewAfter(no);
      // The server may not know yet about approvals still saving in the background.
      for (let hops = 0; candidate && approvedNosRef.current.has(candidate.question_no) && hops < 50; hops++) {
        candidate = await nextToReviewAfter(candidate.question_no);
      }
      return candidate;
    },
    [nextToReviewAfter]
  );

  // ---- Background saves ------------------------------------------------------------
  // Saves go one at a time, in the order they were approved: the database takes one
  // write at a time anyway, and parallel saves only collide.
  const saveTailRef = useRef<Promise<void>>(Promise.resolve());
  // Whether each question's latest save succeeded.
  const saveOkRef = useRef(new Map<number, boolean>());
  const [pendingSaves, setPendingSaves] = useState(0);
  const [failedSaves, setFailedSaves] = useState<SaveJob[]>([]);
  const [savedCount, setSavedCount] = useState(0);

  const enqueueSave = useCallback(
    (job: SaveJob) => {
      setPendingSaves((count) => count + 1);
      setFailedSaves((failed) => failed.filter((f) => f.questionId !== job.questionId));
      saveTailRef.current = saveTailRef.current
        .then(() => saveVariant(job))
        .then((error) => {
          saveOkRef.current.set(job.questionId, !error);
          if (error) {
            setFailedSaves((failed) => [...failed.filter((f) => f.questionId !== job.questionId), job]);
            addToast(`Question ${job.questionNo} was not saved: ${error}`, 'error');
          } else {
            setSavedCount((count) => count + 1);
          }
        })
        .catch(() => {
          saveOkRef.current.set(job.questionId, false);
        })
        .finally(() => setPendingSaves((count) => count - 1));
    },
    [addToast]
  );

  /** Waits for every background save, including ones queued meanwhile. True if all are saved. */
  const waitForSaves = useCallback(async () => {
    for (;;) {
      const tail = saveTailRef.current;
      await tail;
      if (tail === saveTailRef.current) return [...saveOkRef.current.values()].every(Boolean);
    }
  }, []);

  const retryFailedSaves = () => failedSaves.forEach(enqueueSave);

  // Closing the tab would lose approvals that are not saved yet.
  const hasUnsavedWork = pendingSaves > 0 || failedSaves.length > 0;
  useEffect(() => {
    if (!hasUnsavedWork) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsavedWork]);

  // ---- Loading ---------------------------------------------------------------------
  const fetchingRef = useRef(false);

  /** First question still to review, with the paper's total. Leaves the page when none is left. */
  const loadFirstToReview = async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    setLoading(true);
    try {
      const prodRes = await fetch(`${API_URL}/api/production-questions/by-state?paper_name=${encodeURIComponent(paper)}&state=${REVIEW_STATES}`, { headers: authHeader() });

      if (prodRes.status === 404) {
        addToast('No more questions to review for this paper.', 'success');
        navigate('/papers');
        return;
      }
      if (!prodRes.ok) throw new Error('Failed to fetch next production question');

      const prodData = await prodRes.json();
      const q = normalizeQuestion(prodData.question);
      remember(q);
      setTotalQuestions(prodData.total_questions || 0);
      showQuestion(q);
    } catch (err) {
      console.error(err);
      addToast('Error loading review data', 'error');
    } finally {
      setLoading(false);
      fetchingRef.current = false;
    }
  };

  // While the teacher reviews this question, load the next few by number and the
  // next few that still need review.
  useEffect(() => {
    if (!currentQNo) return;
    let cancelled = false;
    const ignoreFailure = () => {};
    for (let no = currentQNo + 1; no <= currentQNo + PRELOAD_AHEAD; no++) {
      if (totalQuestions && no > totalQuestions) break;
      variantByNo(no).catch(ignoreFailure);
    }
    (async () => {
      let from = currentQNo;
      for (let i = 0; i < PRELOAD_AHEAD && !cancelled; i++) {
        const next = await nextToReviewAfter(from).catch(() => null);
        if (!next) break;
        from = next.question_no;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentQNo, totalQuestions, variantByNo, nextToReviewAfter]);

  // The paper's total comes from the first load; navigation only swaps the question.
  const loadQuestionByNo = async (qNo: number) => {
    setLoading(true);
    try {
      const q = await variantByNo(qNo);
      if (q) {
        showQuestion(q);
      } else {
        addToast(`Could not load question ${qNo}`, 'error');
      }
    } catch (err) {
      console.error(err);
      addToast('Error loading review data', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchPaperMetadata = async () => {
    if (!paper) return;
    try {
      const token = localStorage.getItem('auth_token');
      const basePaperName = paper.replace('_varient', '').replace('_variant', '');
      let res = await fetch(`${import.meta.env.VITE_API_URL}/api/exam-paper/${encodeURIComponent(paper)}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok && basePaperName !== paper) {
        res = await fetch(`${import.meta.env.VITE_API_URL}/api/exam-paper/${encodeURIComponent(basePaperName)}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
      }
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.exam_paper) {
          const ep = data.exam_paper;
          setPaperMetaName(ep.paper_name || paper);
          setPaperExamCode(ep.exam_code || 'Select Code');
          setPaperType(ep.paper_type || 'Select One');
          setPaperYearAndShift(ep.year_and_shift || '');
          setPaperDuration(ep.duration !== undefined && ep.duration !== null ? String(ep.duration) : '180');
          setPaperPrice(ep.price !== undefined && ep.price !== null ? String(ep.price) : '0');
          setPaperTotalQuestions(ep.total_questions !== undefined && ep.total_questions !== null ? String(ep.total_questions) : '');
        }
      }
    } catch (err) {
      console.warn('Failed to fetch paper metadata:', err);
    }
  };

  const handleUpdatePaperMetadata = async () => {
    if (!paper) return;
    setIsUpdatingPaper(true);
    try {
      const token = localStorage.getItem('auth_token');
      const parsedDuration = Math.max(1, parseInt(paperDuration, 10) || 180);
      const parsedPrice = Math.max(0, parseFloat(paperPrice) || 0);
      const parsedTotalQ = paperTotalQuestions && !isNaN(Number(paperTotalQuestions)) ? parseInt(paperTotalQuestions, 10) : undefined;

      const payload: any = {
        duration: parsedDuration,
        price: parsedPrice,
        paper_type: paperType !== 'Select One' ? paperType : 'Full Mock',
        exam_code: paperExamCode !== 'Select Code' ? paperExamCode : undefined,
        year_and_shift: paperYearAndShift || undefined,
        ...(parsedTotalQ !== undefined ? { total_questions: parsedTotalQ } : {})
      };
      if (paperMetaName && paperMetaName.trim() !== paper) {
        payload.paper_name = paperMetaName.trim();
      }

      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/update-exam-paper/${encodeURIComponent(paper)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || 'Failed to update paper metadata');
      }

      addToast('Paper metadata updated successfully!', 'success');
      fetchPaperMetadata();
    } catch (err: any) {
      console.error(err);
      addToast(err.message || 'Error updating paper metadata', 'error');
    } finally {
      setIsUpdatingPaper(false);
    }
  };

  useEffect(() => {
    cacheRef.current.clear();
    approvedNosRef.current.clear();
    if (paper) {
      loadFirstToReview();
      fetchPaperMetadata();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paper]);

  const handleImagePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        e.preventDefault();
        const blob = items[i].getAsFile();
        if (!blob) continue;

        const reader = new FileReader();
        reader.onload = (event) => {
          const base64String = event.target?.result as string;
          const currentValue = diagrams || '';

          // Count existing tags to generate a new index
          const matches = currentValue.match(/\[DIAGRAM_(\d+)\]/g);
          let nextIndex = 1;
          if (matches) {
            const indices = matches.map((m: string) => parseInt(m.replace(/[^\d]/g, ''), 10));
            nextIndex = Math.max(...indices) + 1;
          }
          const tag = `[DIAGRAM_${nextIndex}]`;
          const markdownImage = `\n${tag}: ![DIAGRAM_${nextIndex}](${base64String})\n`;

          const target = e.target as HTMLTextAreaElement;
          const start = target.selectionStart || 0;
          const end = target.selectionEnd || 0;

          const newValue = currentValue.substring(0, start) + markdownImage + currentValue.substring(end);
          setDiagrams(newValue);
        };
        reader.readAsDataURL(blob);
        break;
      }
    }
  };



  const handleFinalize = async () => {
    if (questionId === null || currentQNo === null) return;

    const parsedEstimatedTime = estimatedTime.trim() !== '' && !isNaN(Number(estimatedTime)) ? parseInt(estimatedTime, 10) : null;
    const options = { "A": optionA, "B": optionB, "C": optionC, "D": optionD };
    const approvedNo = currentQNo;

    // Save in the background; the teacher moves on straight away.
    enqueueSave({
      questionId,
      questionNo: approvedNo,
      payload: {
        state: 'Completed',
        question_latex: questionText,
        options,
        answer: answer,
        explanation: explanation,
        diagrams: diagrams,
        subject: subject,
        tag: tag,
        estimated_time_seconds: parsedEstimatedTime
      }
    });
    approvedNosRef.current.add(approvedNo);
    // Going back to it shows the edited version, not the one loaded before.
    remember({
      question_id: questionId,
      question_no: approvedNo,
      state: 'Completed',
      exam_code: examCode,
      question_type: questionType,
      question_latex: questionText,
      options,
      answer,
      _correctOption: correctOption,
      explanation,
      diagrams,
      subject,
      tag,
      estimated_time_seconds: parsedEstimatedTime,
    });

    setLoading(true);
    try {
      const next = await resolveNextToReview(approvedNo).catch(() => null);
      if (next) {
        showQuestion(next);
        return;
      }
      // Nothing left after this one: once every approval is saved, ask the server for
      // the first question still to review. It leaves the page when there is none.
      const allSaved = await waitForSaves();
      if (!allSaved) {
        addToast('Some questions are not saved. Retry them before leaving this page.', 'error');
        return;
      }
      await loadFirstToReview();
    } finally {
      setLoading(false);
    }
  };

  if (loading && currentQNo === null) {
    return <div className="p-8 text-center text-slate-500">Loading question data...</div>;
  }

  return (
    <div className="space-y-6 flex-1 w-full h-full flex flex-col">
      {/* Header Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 dark:border-slate-700/60 pb-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/papers')}
            className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-600 dark:text-slate-300 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="font-sans font-bold text-2xl text-slate-900 dark:text-white tracking-tight">Review</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Review Sandbox-verified variants before completing the process.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="status" aria-live="polite" className="text-xs font-semibold whitespace-nowrap mr-2">
            {failedSaves.length > 0 ? (
              <span className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                {failedSaves.length} not saved
                <button
                  onClick={retryFailedSaves}
                  className="px-2.5 py-1 rounded-md border border-rose-200 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  Retry
                </button>
              </span>
            ) : pendingSaves > 0 ? (
              <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                <span className="w-3.5 h-3.5 border-2 border-[#003fb1] dark:border-blue-500 border-t-transparent rounded-full animate-spin"></span>
                Saving {pendingSaves}…
              </span>
            ) : savedCount > 0 ? (
              <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                <Check className="w-3.5 h-3.5" />
                All changes saved
              </span>
            ) : null}
          </div>
          <button
            className="flex items-center justify-center bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all shadow-sm disabled:opacity-50"
            onClick={() => {
              if (currentQNo && currentQNo > 1) loadQuestionByNo(currentQNo - 1);
            }}
            disabled={loading || !currentQNo || currentQNo === 1}
          >
            Previous
          </button>

          <button
            className="flex items-center justify-center bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all shadow-sm disabled:opacity-50"
            onClick={() => {
              if (currentQNo && currentQNo < totalQuestions) loadQuestionByNo(currentQNo + 1);
            }}
            disabled={loading || !currentQNo || currentQNo === totalQuestions}
          >
            Next
          </button>

          <button
            className="flex items-center gap-2 bg-[#003fb1] dark:bg-blue-600 hover:bg-[#002f8a] dark:hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-all shadow-sm disabled:opacity-50 ml-2"
            onClick={handleFinalize}
            disabled={loading}
          >
            Approve
          </button>
        </div>
      </div>

      <div className="relative grid grid-cols-1 lg:grid-cols-3 gap-6">
        {loading && currentQNo !== null && (
          <div
            role="status"
            className="absolute inset-0 z-10 flex justify-center pt-24 rounded-xl bg-[#faf8ff]/60 dark:bg-[#1a1e29]/60"
          >
            <div className="w-7 h-7 border-4 border-[#003fb1] dark:border-blue-500 border-t-transparent rounded-full animate-spin"></div>
            <span className="sr-only">Loading question</span>
          </div>
        )}
        <div className="lg:col-span-2 space-y-4 lg:h-[calc(100vh-160px)] overflow-y-auto pr-1">
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-2.5">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">Review Content</h3>
              {currentQNo !== null && (
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/70 text-[#003fb1] dark:text-blue-400 border border-blue-200/70 dark:border-blue-800/70">
                  Question {currentQNo}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
              <button
                onClick={() => setPreviewMode(false)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${!previewMode ? 'bg-white dark:bg-[#252b3b] text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Mode
              </button>
              <button
                onClick={() => setPreviewMode(true)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${previewMode ? 'bg-white dark:bg-[#252b3b] text-emerald-600 dark:text-emerald-400 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
              >
                <Eye className="w-3.5 h-3.5" />
                Preview
              </button>
            </div>
          </div>

          {!previewMode && <MathToolbar activeField={activeFieldId} onInsertSymbol={handleInsertSymbol} />}

          <div className="bg-white dark:bg-[#252b3b] border border-[#c3c5d7] dark:border-slate-700/70 rounded-xl p-6 shadow-sm transition-colors">
            <label className="block font-semibold text-sm text-slate-800 dark:text-slate-100 mb-2">1. Question Content <span className="text-red-500">*</span></label>
            {previewMode ? (
              <LivePreview content={questionText} diagramsText={diagrams} />
            ) : (
              <MultilineMathField
                ref={(el: any) => mfRefs.current['Question'] = el}
                fieldId="Question"
                onFocus={handleFocus}
                value={questionText || ''}
                onChange={(val: string) => setQuestionText(val)}
              />
            )}
          </div>

          {questionType !== 'numerical' && (
            <div className="bg-white dark:bg-[#252b3b] border border-[#c3c5d7] dark:border-slate-700/70 rounded-xl p-6 shadow-sm transition-colors">
              <div className="flex justify-between items-center mb-4">
                <label className="font-semibold text-sm text-slate-800 dark:text-slate-100">2. Options & Correct Indicator <span className="text-red-500">*</span></label>
                <span className="text-xs font-semibold px-3 py-1 bg-blue-50 dark:bg-blue-950/70 text-[#003fb1] dark:text-blue-400 rounded-full">
                  Select radio of correct answer
                </span>
              </div>

              <div className="space-y-3">
                {['A', 'B', 'C', 'D'].map((opt) => (
                  <div
                    key={opt}
                    className="flex items-center gap-3 p-2 border border-slate-100 dark:border-slate-700 rounded-xl hover:border-[#003fb1] dark:hover:border-blue-500 transition-all bg-slate-50/20 dark:bg-[#1e2330]"
                  >
                    <input
                      type="radio"
                      name="correct"
                      checked={correctOption === opt}
                      onChange={() => {
                        setCorrectOption(opt as 'A' | 'B' | 'C' | 'D');
                        if (!answer || ['A', 'B', 'C', 'D', '1', '2', '3', '4'].includes(answer.trim().toUpperCase())) {
                          setAnswer(opt);
                        }
                      }}
                      className="w-4 h-4 text-[#003fb1] dark:text-blue-500 bg-white dark:bg-[#1a1e29] border-slate-300 dark:border-slate-600 accent-[#003fb1] dark:accent-blue-500 focus:ring-[#003fb1] dark:focus:ring-blue-500 cursor-pointer"
                    />
                    <span className="font-bold text-xs bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-3 py-1 rounded">{opt}</span>
                    {previewMode ? (
                      <div className="flex-1 min-w-0">
                        <LivePreview content={opt === 'A' ? optionA : opt === 'B' ? optionB : opt === 'C' ? optionC : optionD} diagramsText={diagrams} />
                      </div>
                    ) : (
                      <div className="flex-1 min-w-0">
                        <MultilineMathField
                          ref={(el: any) => mfRefs.current[`Option ${opt}`] = el}
                          fieldId={`Option ${opt}`}
                          onFocus={handleFocus}
                          value={opt === 'A' ? optionA : opt === 'B' ? optionB : opt === 'C' ? optionC : optionD}
                          onChange={(val: string) => {
                            if (opt === 'A') setOptionA(val);
                            if (opt === 'B') setOptionB(val);
                            if (opt === 'C') setOptionC(val);
                            if (opt === 'D') setOptionD(val);
                          }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-[#252b3b] border border-[#c3c5d7] dark:border-slate-700/70 rounded-xl p-6 shadow-sm transition-colors">
            <label className="block font-semibold text-sm text-slate-800 dark:text-slate-100 mb-2">3. Answer <span className="text-red-500">*</span></label>
            {previewMode ? (
              <LivePreview content={answer} diagramsText={diagrams} />
            ) : (
              <MultilineMathField
                ref={(el: any) => mfRefs.current['Answer'] = el}
                fieldId="Answer"
                onFocus={handleFocus}
                value={answer || ''}
                onChange={(val: string) => setAnswer(val)}
              />
            )}
          </div>

          <div className="bg-white dark:bg-[#252b3b] border border-[#c3c5d7] dark:border-slate-700/70 rounded-xl p-6 shadow-sm transition-colors">
            <label className="block font-semibold text-sm text-slate-800 dark:text-slate-100 mb-2">4. Explanation <span className="text-red-500">*</span></label>
            {previewMode ? (
              <LivePreview content={explanation} diagramsText={diagrams} />
            ) : (
              <MultilineMathField
                ref={(el: any) => mfRefs.current['Explanation'] = el}
                fieldId="Explanation"
                onFocus={handleFocus}
                value={explanation || ''}
                onChange={(val: string) => setExplanation(val)}
              />
            )}
          </div>

          <div className="bg-white dark:bg-[#252b3b] border border-[#c3c5d7] dark:border-slate-700/70 rounded-xl p-6 shadow-sm transition-colors">
            <div className="flex justify-between items-center mb-2">
              <label className="block font-semibold text-sm text-slate-800 dark:text-slate-100">5. Diagrams</label>
              <span className="text-[10px] text-slate-400 dark:text-slate-400 font-medium bg-slate-100 dark:bg-slate-700 px-2 py-0.5 rounded uppercase tracking-wider">Paste Image Here</span>
            </div>
            {previewMode ? (
              <LivePreview content={diagrams} />
            ) : (
              <textarea
                className="w-full min-h-[100px] bg-slate-50 dark:bg-[#1a1e29] border border-slate-200 dark:border-slate-700 rounded-lg p-3 text-sm text-slate-700 dark:text-slate-100 outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all font-mono resize-y"
                placeholder="Paste cropped image here (Cmd+V / Ctrl+V)"
                value={diagrams || ''}
                onChange={(e) => setDiagrams(e.target.value)}
                onPaste={handleImagePaste}
              />
            )}
          </div>
        </div>

        <div className="space-y-4 lg:h-[calc(100vh-160px)] overflow-y-auto pr-1">
          {/* Metadata Tab Switcher */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700/60">
            <button
              type="button"
              onClick={() => setMetadataTab('question')}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${metadataTab === 'question'
                ? 'bg-white dark:bg-[#252b3b] text-[#003fb1] dark:text-blue-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
            >
              Question Metadata
            </button>
            <button
              type="button"
              onClick={() => setMetadataTab('paper')}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${metadataTab === 'paper'
                ? 'bg-white dark:bg-[#252b3b] text-[#003fb1] dark:text-blue-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
            >
              Paper Metadata
            </button>
          </div>

          {metadataTab === 'question' ? (
            <div className="bg-white dark:bg-[#252b3b] border border-[#c3c5d7] dark:border-slate-700/70 rounded-xl p-6 shadow-sm space-y-6 transition-colors">
              <h3 className="font-semibold text-sm text-slate-800 dark:text-slate-100 border-b border-slate-100 dark:border-slate-700/60 pb-3 mb-4">Question Metadata (Q{currentQNo})</h3>

              <div>
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2 block uppercase tracking-wide">Status</label>
                <div className="p-2 bg-slate-100 dark:bg-[#1a1e29] border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-500 dark:text-slate-400 font-medium">
                  {status || 'Unknown'}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2 block uppercase tracking-wide">Exam Code</label>
                <div className="p-2 bg-slate-100 dark:bg-[#1a1e29] border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-500 dark:text-slate-400 font-medium">
                  {examCode || 'Unknown'}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2 block uppercase tracking-wide">Subject <span className="text-red-500">*</span></label>
                <select
                  className="w-full bg-white dark:bg-[#1a1e29] border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 text-sm outline-none focus:border-purple-500 dark:focus:border-purple-400 focus:ring-2 focus:ring-purple-500/20 transition-all text-slate-700 dark:text-slate-200"
                  value={subject ? subject.toLowerCase() : ''}
                  onChange={(e) => setSubject(e.target.value)}
                >
                  <option value="" disabled className="dark:bg-[#1a1e29]">Select one</option>
                  {getSubjectOptionsWithFallback(examCode || (paperExamCode !== 'Select Code' ? paperExamCode : ''), subject).map((subj) => (
                    <option key={subj.value} value={subj.value} className="dark:bg-[#1a1e29]">
                      {subj.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2 block uppercase tracking-wide">Tag/Topic <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  className="w-full bg-white dark:bg-[#1a1e29] border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 text-sm outline-none focus:border-purple-500 dark:focus:border-purple-400 focus:ring-2 focus:ring-purple-500/20 transition-all text-slate-700 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-400"
                  value={tag || ''}
                  onChange={(e) => setTag(e.target.value)}
                  placeholder="e.g. Thermodynamics"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2 block uppercase tracking-wide">Estimated Time (Seconds)</label>
                <input
                  type="number"
                  min="0"
                  className="w-full bg-white dark:bg-[#1a1e29] border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 text-sm outline-none focus:border-purple-500 dark:focus:border-purple-400 focus:ring-2 focus:ring-purple-500/20 transition-all text-slate-700 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-400"
                  value={estimatedTime}
                  onChange={(e) => setEstimatedTime(e.target.value)}
                  placeholder="e.g. 120"
                />
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-[#252b3b] border border-[#c3c5d7] dark:border-slate-700/70 rounded-xl p-6 shadow-sm space-y-4 transition-colors">
              <h3 className="font-semibold text-sm text-slate-800 dark:text-slate-100 border-b border-slate-100 dark:border-slate-700/60 pb-3 mb-4">Paper Metadata</h3>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Paper Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g., JEE Advanced 2024 Paper 1"
                  value={paperMetaName}
                  onChange={(e) => setPaperMetaName(e.target.value)}
                  className="w-full bg-white dark:bg-[#1a1e29] border border-[#c3c5d7] dark:border-slate-700 rounded-lg p-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1] dark:focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Exam Code <span className="text-red-500">*</span>
                </label>
                <select
                  value={paperExamCode}
                  onChange={(e) => setPaperExamCode(e.target.value)}
                  className="w-full bg-white dark:bg-[#1a1e29] border border-[#c3c5d7] dark:border-slate-700 rounded-lg p-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1] dark:focus:ring-blue-500"
                >
                  <option value="Select Code" className="dark:bg-[#1a1e29]">Select Code</option>
                  {EXAM_CODES.map((code) => (
                    <option key={code} value={code} className="dark:bg-[#1a1e29]">{code}</option>
                  ))}
                  {paperExamCode && paperExamCode !== 'Select Code' && !(EXAM_CODES as readonly string[]).includes(paperExamCode) && (
                    <option value={paperExamCode} className="dark:bg-[#1a1e29]">{paperExamCode}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Paper Type <span className="text-red-500">*</span>
                </label>
                <select
                  value={paperType}
                  onChange={(e) => setPaperType(e.target.value)}
                  className="w-full bg-white dark:bg-[#1a1e29] border border-[#c3c5d7] dark:border-slate-700 rounded-lg p-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1] dark:focus:ring-blue-500"
                >
                  <option value="Select One" className="dark:bg-[#1a1e29]">Select One</option>
                  <option value="Full Mock" className="dark:bg-[#1a1e29]">Full Mock</option>
                  <option value="Subject Test" className="dark:bg-[#1a1e29]">Subject Test</option>
                  <option value="Previous Year Paper" className="dark:bg-[#1a1e29]">Previous Year Paper</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Year And Shift / Institute <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g., 22 Jan 2025 shift-2 / ExamSimula"
                  value={paperYearAndShift}
                  onChange={(e) => setPaperYearAndShift(e.target.value)}
                  className="w-full bg-white dark:bg-[#1a1e29] border border-[#c3c5d7] dark:border-slate-700 rounded-lg p-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1] dark:focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Time Duration (Mins) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  placeholder="e.g., 180"
                  value={paperDuration}
                  onChange={(e) => setPaperDuration(e.target.value)}
                  className="w-full bg-white dark:bg-[#1a1e29] border border-[#c3c5d7] dark:border-slate-700 rounded-lg p-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1] dark:focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Price (₹ INR) <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                    ₹
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    placeholder="e.g., 0"
                    value={paperPrice}
                    onChange={(e) => setPaperPrice(e.target.value)}
                    className="w-full pl-7 bg-white dark:bg-[#1a1e29] border border-[#c3c5d7] dark:border-slate-700 rounded-lg p-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1] dark:focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Total Expected Questions
                </label>
                <input
                  type="number"
                  placeholder="e.g., 40"
                  value={paperTotalQuestions}
                  onChange={(e) => setPaperTotalQuestions(e.target.value)}
                  className="w-full bg-white dark:bg-[#1a1e29] border border-[#c3c5d7] dark:border-slate-700 rounded-lg p-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1] dark:focus:ring-blue-500"
                />
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  disabled={isUpdatingPaper}
                  onClick={handleUpdatePaperMetadata}
                  className="w-full flex items-center justify-center gap-2 bg-[#003fb1] dark:bg-blue-600 hover:bg-[#002f8a] dark:hover:bg-blue-700 text-white font-semibold py-2.5 px-4 rounded-lg text-sm shadow-sm transition-all disabled:opacity-50"
                >
                  {isUpdatingPaper ? 'Updating...' : 'Update'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
