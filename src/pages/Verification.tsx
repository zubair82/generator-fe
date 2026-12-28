import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowLeft, ZoomIn, ZoomOut, Check, X, Eye, Type, SplitSquareHorizontal, Plus, ArrowDown, ArrowUp, Trash2, Pencil } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useUI } from '../contexts/UIContext';
import { MathToolbar } from '../components/common/MathToolbar';

import { smartFormatMath, normalizeQuestion } from '../utils/mathFormatters';
import { getSubjectOptionsWithFallback } from '../constants/examConfig';
import { MultilineMathField } from '../components/math/MultilineMathField';
import { LivePreview } from '../components/math/LivePreview';

const API_URL = import.meta.env.VITE_API_URL;

/** How many questions to keep loaded ahead of the one on screen. */
const PRELOAD_AHEAD = 3;
const SAVE_ATTEMPTS = 3;

const authHeader = () => ({ Authorization: `Bearer ${localStorage.getItem('auth_token')}` });

/** GET a question endpoint. Resolves to the normalised question, or null when there is none (404). */
async function fetchQuestionFrom(url: string): Promise<any | null> {
  const response = await fetch(url, { headers: authHeader() });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
  const data = await response.json();
  return data.success && data.question ? normalizeQuestion(data.question) : null;
}

interface SaveJob {
  questionId: number;
  questionNo: number;
  payload: Record<string, unknown>;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** PUT one question, retrying network errors and server errors. Returns an error message, or null on success. */
async function saveQuestion(job: SaveJob): Promise<string | null> {
  let lastError = 'Could not reach the server';
  for (let attempt = 1; attempt <= SAVE_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(`${API_URL}/api/update-question/${job.questionId}`, {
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

export function Verification() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { addToast } = useUI();

  const [question, setQuestion] = useState<any>(null);
  const [totalQuestions, setTotalQuestions] = useState<number | null>(null);
  const [pdfFilename, setPdfFilename] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [zoomLevel, setZoomLevel] = useState(100);

  const [previewMode, setPreviewMode] = useState(false);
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

  const paperName = searchParams.get('paper') || 'Unknown Paper';
  const paperState = searchParams.get('state') || 'AI_PROCESSED';

  const fetchingRef = useRef(false);

  // Questions loaded ahead of time, held in memory for this page, so moving on never
  // waits for the server. Keyed by what was asked for ("no:5", "unverified-after:5").
  const cacheRef = useRef(new Map<string, Promise<any | null>>());
  // Questions approved on this page, whether or not their save has finished.
  const approvedNosRef = useRef(new Set<number>());

  const remember = useCallback((q: any) => {
    if (q?.question_no) cacheRef.current.set(`no:${q.question_no}`, Promise.resolve(q));
  }, []);

  const loadQuestion = useCallback((key: string, url: string) => {
    const cache = cacheRef.current;
    let pending = cache.get(key);
    if (!pending) {
      const request: Promise<any | null> = fetchQuestionFrom(url);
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

  const questionByNo = useCallback(
    (no: number) =>
      loadQuestion(
        `no:${no}`,
        `${API_URL}/api/question-by-no?paper_name=${encodeURIComponent(paperName)}&question_no=${no}&include_meta=false`
      ),
    [loadQuestion, paperName]
  );

  const nextUnverifiedAfter = useCallback(
    (no: number) =>
      loadQuestion(
        `unverified-after:${no}`,
        `${API_URL}/api/questions?paper_name=${encodeURIComponent(paperName)}&state=${encodeURIComponent(paperState)}&after_question_no=${no}&include_meta=false`
      ),
    [loadQuestion, paperName, paperState]
  );

  /** The next question after `no` that still needs review, skipping ones approved on this page. */
  const resolveNextToReview = useCallback(
    async (no: number) => {
      let candidate = await nextUnverifiedAfter(no);
      // The server may not know yet about approvals still saving in the background.
      for (let hops = 0; candidate && approvedNosRef.current.has(candidate.question_no) && hops < 50; hops++) {
        candidate = await nextUnverifiedAfter(candidate.question_no);
      }
      return candidate;
    },
    [nextUnverifiedAfter]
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
        .then(() => saveQuestion(job))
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
  const fetchQuestion = useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    try {
      setLoading(true);
      const response = await fetch(`${API_URL}/api/questions?paper_name=${encodeURIComponent(paperName)}&state=${encodeURIComponent(paperState)}`, {
        headers: authHeader()
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.question) {
          const q = normalizeQuestion(data.question);
          remember(q);
          setQuestion(q);
          setPdfFilename(data.pdf_filename || null);
          if (data.total_questions !== undefined) {
            setTotalQuestions(data.total_questions);
          }
        } else {
          setQuestion(null);
          addToast('No questions found or all verified', 'info');
          navigate('/dashboard');
        }
      } else if (response.status === 404) {
        setQuestion(null);
        addToast('No questions found for review.', 'success');
        navigate('/dashboard');
      } else {
        addToast('Failed to fetch question', 'error');
      }
    } catch (err) {
      console.error('Failed to fetch question:', err);
      addToast('Error connecting to server', 'error');
    } finally {
      setLoading(false);
      fetchingRef.current = false;
    }
  }, [paperName, paperState, addToast, navigate, remember]);

  useEffect(() => {
    cacheRef.current.clear();
    approvedNosRef.current.clear();
    if (paperName) fetchQuestion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paperName]);

  // While the teacher reviews this question, load the next few by number and the
  // next few that still need review.
  const currentNo: number | undefined = question?.question_no;
  useEffect(() => {
    if (!currentNo) return;
    let cancelled = false;
    const ignoreFailure = () => {};
    for (let no = currentNo + 1; no <= currentNo + PRELOAD_AHEAD; no++) {
      if (totalQuestions !== null && no > totalQuestions) break;
      questionByNo(no).catch(ignoreFailure);
    }
    (async () => {
      let from = currentNo;
      for (let i = 0; i < PRELOAD_AHEAD && !cancelled; i++) {
        const next = await nextUnverifiedAfter(from).catch(() => null);
        if (!next) break;
        from = next.question_no;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentNo, totalQuestions, questionByNo, nextUnverifiedAfter]);

  // Paper metadata (total, PDF) comes from the first load; navigation only swaps the question.
  const goToQuestion = async (no: number) => {
    if (no < 1 || (totalQuestions !== null && no > totalQuestions)) return;
    setLoading(true);
    try {
      const q = await questionByNo(no);
      if (q) {
        setQuestion(q);
      } else {
        addToast(`Could not load question ${no}`, 'error');
      }
    } catch (err) {
      console.error(`Failed to fetch question ${no}:`, err);
      addToast('Error connecting to server', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handlePrevious = () => {
    if (question?.question_no) goToQuestion(question.question_no - 1);
  };

  const handleNext = () => {
    if (question?.question_no) goToQuestion(question.question_no + 1);
  };

  const moveToProduction = async (qType: string) => {
    try {
      const moveRes = await fetch(`${API_URL}/api/move-to-production/${encodeURIComponent(paperName)}?type=${encodeURIComponent(qType)}`, {
        method: 'POST',
        headers: authHeader()
      });
      if (moveRes.ok) {
        addToast('Paper moved to production!', 'success');
      } else {
        addToast('Failed to move paper to production', 'error');
      }
    } catch (e) {
      console.error(e);
      addToast('Failed to move paper to production', 'error');
    }
  };

  const handleApproveAndNext = async () => {
    if (!question || !question.question_id) {
      addToast('No active question to approve', 'error');
      return;
    }

    if (!question.subject || question.subject.trim() === '') {
      addToast('Please select a subject before approving', 'error');
      return;
    }

    const approved = question;
    const payloadOptions = approved.options ? Object.keys(approved.options).map(k => ({
      option_id: k,
      text: approved.options[k],
      latex: approved.options[k]
    })) : [];

    // Save in the background; the teacher moves on straight away.
    enqueueSave({
      questionId: approved.question_id,
      questionNo: approved.question_no,
      payload: {
        question_latex: approved.question_latex,
        options: payloadOptions,
        answer: approved.answer,
        explanation: approved.explanation,
        diagrams: approved.diagrams ? [approved.diagrams] : [],
        subject: approved.subject,
        tag: approved.tag || '',
        state: 'Manual-Verified'
      }
    });
    approvedNosRef.current.add(approved.question_no);
    // Going back to it shows the edited version, not the one loaded before.
    remember({ ...approved, state: 'Manual-Verified' });

    const isLastQuestion = Boolean(totalQuestions && approved.question_no === totalQuestions);
    setLoading(true);
    try {
      if (isLastQuestion) {
        // Production copies the saved questions, so every save has to finish first.
        const allSaved = await waitForSaves();
        if (!allSaved) {
          addToast('Some questions are not saved. Retry them, then approve this question again.', 'error');
          return;
        }
        await moveToProduction(approved.type || 'Manually-Uploaded');
        navigate('/dashboard');
        return;
      }

      const next = await resolveNextToReview(approved.question_no).catch(() => null);
      if (next) {
        setQuestion(next);
      } else {
        // Nothing left after this one: ask the server for the first question still
        // unverified, once it knows about every approval.
        await waitForSaves();
        await fetchQuestion();
      }
    } finally {
      setLoading(false);
    }
  };

  const updateField = (field: string, value: string, optionId?: string) => {
    setQuestion((prev: any) => {
      const next = { ...prev };
      if (optionId) {
        next.options = { ...next.options, [optionId]: value };
      } else {
        next[field] = value;
      }
      return next;
    });
  };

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
          const currentValue = question.diagrams || '';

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
          updateField('diagrams', newValue);
        };
        reader.readAsDataURL(blob);
        break;
      }
    }
  };

  return (
    <div className="flex-1 w-full h-[calc(100vh-100px)] flex flex-col -m-6 -mb-8">
      <style>{`
        math-field::part(container) {
          font-family: ui-sans-serif, system-ui, sans-serif !important;
        }
        .quill-preview-only .ql-editor {
          padding: 0;
        }
        .quill-preview-only .ql-container.ql-snow {
          border: none;
        }
      `}</style>
      <div className="bg-white dark:bg-[#222736] border-b border-[#c3c5d7] dark:border-slate-700/60 px-6 py-3 flex items-center justify-between shrink-0 transition-colors">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/papers')} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-600 dark:text-slate-300 transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="font-sans font-bold text-lg text-slate-900 dark:text-white leading-none">{paperName}</h2>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-widest mt-1">Side-by-side Verification</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1 bg-slate-50 dark:bg-[#1a1e29] border border-slate-200 dark:border-slate-700 rounded-lg p-1">
            <button onClick={() => setZoomLevel(Math.max(50, zoomLevel - 10))} className="p-1.5 hover:bg-white dark:hover:bg-[#252b3b] hover:shadow-sm rounded text-slate-600 dark:text-slate-300">
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold w-12 text-center text-slate-700 dark:text-slate-200">{zoomLevel}%</span>
            <button onClick={() => setZoomLevel(Math.min(200, zoomLevel + 10))} className="p-1.5 hover:bg-white dark:hover:bg-[#252b3b] hover:shadow-sm rounded text-slate-600 dark:text-slate-300">
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
          <div role="status" aria-live="polite" className="text-xs font-semibold whitespace-nowrap">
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
          <div className="h-6 w-px bg-slate-200 dark:bg-slate-700"></div>
          <button className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold text-xs rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800">Pause Review</button>
        </div>
      </div>

      <div className="flex-1 w-full flex border-t border-[#c3c5d7] dark:border-slate-700/60 overflow-hidden">
        <div className="w-1/2 h-full bg-[#525659] overflow-auto relative border-r border-[#c3c5d7] dark:border-slate-700/60">
          <div className="sticky top-4 left-4 right-4 flex justify-between z-10 pointer-events-none">
            <span className="bg-slate-900/80 text-white text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 rounded-md pointer-events-auto shadow-sm backdrop-blur-sm">Source PDF Document</span>
          </div>
          <div className="w-full h-full pt-16 pb-4 px-4 flex justify-center items-center">
            <iframe
              src={`${import.meta.env.VITE_API_URL}/api/pdf/${encodeURIComponent(pdfFilename || `${paperName}.pdf`)}#zoom=${zoomLevel}&navpanes=0&toolbar=0`}
              className="w-full h-full bg-white rounded-xl shadow-sm border border-slate-300"
              title="Source PDF"
              onError={() => addToast(`PDF not found: ${pdfFilename || `${paperName}.pdf`}`, 'error')}
            />
          </div>
        </div>

        <div className="w-1/2 h-full bg-[#faf8ff] dark:bg-[#1a1e29] flex flex-col overflow-hidden relative transition-colors">

          <div className="bg-white dark:bg-[#222736] border-b border-[#c3c5d7] dark:border-slate-700/60 px-4 py-2.5 flex justify-between items-center shrink-0 transition-colors">
            <span className="text-[10px] font-bold text-[#003fb1] dark:text-blue-400 uppercase tracking-widest flex items-center gap-2">
              <SplitSquareHorizontal className="w-4 h-4" />
              AI Extraction Review: {question ? `Q${question.question_no}` : '-'}
            </span>
            <div className="flex items-center gap-3">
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
          </div>

          {loading && question && (
            <div
              role="status"
              className="absolute inset-x-0 top-[49px] bottom-[81px] z-10 flex justify-center pt-24 bg-[#faf8ff]/60 dark:bg-[#1a1e29]/60"
            >
              <div className="w-7 h-7 border-4 border-[#003fb1] dark:border-blue-500 border-t-transparent rounded-full animate-spin"></div>
              <span className="sr-only">Loading question</span>
            </div>
          )}

          <div className="flex-1 overflow-y-auto min-h-0 p-6">
            <div className="max-w-xl mx-auto space-y-4">
              {!previewMode && <MathToolbar activeField={activeFieldId} onInsertSymbol={handleInsertSymbol} />}
              {loading && !question ? (
                <div className="text-center p-8 text-slate-500 dark:text-slate-400">Loading question data...</div>
              ) : !question ? (
                <div className="text-center p-8 text-slate-500 dark:text-slate-400">No questions found.</div>
              ) : (
                <>
                  <div className="bg-white dark:bg-[#252b3b] border border-[#c3c5d7] dark:border-slate-700/70 rounded-xl p-4 shadow-sm transition-colors">
                    <label className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-3 block">Extracted Question</label>
                    {previewMode ? (
                      <LivePreview content={question.question_latex} diagramsText={question.diagrams} />
                    ) : (
                      <MultilineMathField
                        ref={(el: any) => mfRefs.current['Question'] = el}
                        fieldId="Question"
                        onFocus={handleFocus}
                        value={question.question_latex || ''}
                        onChange={(val: string) => updateField('question_latex', val)}
                      />
                    )}
                  </div>

                  {question.question_type !== 'numerical' && question.options && (
                    <div className="bg-white dark:bg-[#252b3b] border border-[#c3c5d7] dark:border-slate-700/70 rounded-xl p-4 shadow-sm transition-colors">
                      <label className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-3 block">Extracted Options</label>
                      <div className="space-y-3">
                        {Object.entries(question.options).map(([k, v]: [string, any], idx: number) => (
                          <div key={idx} className="flex gap-3 group">
                            <div className="w-9 h-9 mt-1 flex shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 font-bold text-sm shadow-sm border border-slate-200 dark:border-slate-600 group-focus-within:bg-[#003fb1] dark:group-focus-within:bg-blue-600 group-focus-within:text-white transition-colors">{k}</div>
                            <div className="flex-1 min-w-0">
                              {previewMode ? (
                                <LivePreview content={v} diagramsText={question.diagrams} />
                              ) : (
                                <MultilineMathField
                                  ref={(el: any) => mfRefs.current[`Option ${k}`] = el}
                                  fieldId={`Option ${k}`}
                                  onFocus={handleFocus}
                                  value={v || ''}
                                  onChange={(val: string) => updateField('options', val, k)}
                                />
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="bg-white dark:bg-[#252b3b] border border-[#c3c5d7] dark:border-slate-700/70 rounded-xl p-4 shadow-sm transition-colors">
                    <label className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-3 block">Answer</label>
                    {previewMode ? (
                      <LivePreview content={question.answer} diagramsText={question.diagrams} />
                    ) : (
                      <MultilineMathField
                        ref={(el: any) => mfRefs.current['Answer'] = el}
                        fieldId="Answer"
                        onFocus={handleFocus}
                        value={question.answer || ''}
                        onChange={(val: string) => updateField('answer', val)}
                      />
                    )}
                  </div>

                  {question.explanation && (
                    <div className="bg-white dark:bg-[#252b3b] border border-[#c3c5d7] dark:border-slate-700/70 rounded-xl p-4 shadow-sm transition-colors">
                      <label className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-3 block">Explanation</label>
                      {previewMode ? (
                        <LivePreview content={question.explanation} diagramsText={question.diagrams} />
                      ) : (
                        <MultilineMathField
                          ref={(el: any) => mfRefs.current['Explanation'] = el}
                          fieldId="Explanation"
                          onFocus={handleFocus}
                          value={question.explanation || ''}
                          onChange={(val: string) => updateField('explanation', val)}
                        />
                      )}
                    </div>
                  )}

                  <div className="bg-white dark:bg-[#252b3b] border border-[#c3c5d7] dark:border-slate-700/70 rounded-xl p-4 shadow-sm transition-colors">
                    <div className="flex items-center justify-between mb-3">
                      <label className="text-sm font-bold text-slate-800 dark:text-slate-100">Diagrams</label>
                      <span className="text-[10px] text-slate-400 dark:text-slate-400 font-medium bg-slate-100 dark:bg-slate-700 px-2 py-0.5 rounded uppercase tracking-wider">Paste Image Here</span>
                    </div>
                    {previewMode ? (
                      <LivePreview content={question.diagrams} />
                    ) : (
                      <textarea
                        className="w-full min-h-[100px] bg-slate-50 dark:bg-[#1a1e29] border border-slate-200 dark:border-slate-700 rounded-lg p-3 text-sm text-slate-700 dark:text-slate-100 outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all font-mono resize-y"
                        placeholder="Paste cropped image here (Cmd+V / Ctrl+V)"
                        value={question.diagrams || ''}
                        onChange={(e) => updateField('diagrams', e.target.value)}
                        onPaste={handleImagePaste}
                      />
                    )}
                  </div>

                  <div className="bg-white dark:bg-[#252b3b] border border-[#c3c5d7] dark:border-slate-700/70 rounded-xl p-4 shadow-sm grid grid-cols-2 gap-4 transition-colors">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider block mb-1">
                        Subject <span className="text-red-500 ml-0.5">*</span>
                      </label>
                      <select
                        value={question.subject ? question.subject.toLowerCase() : ''}
                        onChange={(e) => updateField('subject', e.target.value)}
                        className={`w-full text-sm border-slate-200 dark:border-slate-700 rounded p-1.5 focus:border-[#003fb1] dark:focus:border-blue-500 outline-none bg-slate-50 dark:bg-[#1a1e29] ${!question.subject ? 'text-slate-400' : 'text-slate-800 dark:text-slate-100'}`}
                      >
                        <option value="" disabled className="dark:bg-[#1a1e29]">Select one</option>
                        {getSubjectOptionsWithFallback(question?.exam_code || '', question.subject).map((subj) => (
                          <option key={subj.value} value={subj.value} className="dark:bg-[#1a1e29]">
                            {subj.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider block mb-1">Tag / Topic</label>
                      <input
                        type="text"
                        value={question.tag || ''}
                        onChange={(e) => updateField('tag', e.target.value)}
                        className="w-full text-sm border-slate-200 dark:border-slate-700 rounded p-1.5 focus:border-[#003fb1] dark:focus:border-blue-500 outline-none bg-slate-50 dark:bg-[#1a1e29] text-slate-800 dark:text-slate-100 border"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-[#222736] border-t border-[#c3c5d7] dark:border-slate-700/60 px-6 py-5 flex justify-between items-center shrink-0 transition-colors">
            <button className="px-4 py-2 flex items-center gap-2 text-rose-600 dark:text-rose-400 font-semibold text-xs hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors">
              <X className="w-4 h-4" /> Flag as Error
            </button>
            <div className="flex gap-3">
              <button
                onClick={handlePrevious}
                disabled={loading || !question || question.question_no === 1}
                className="px-8 py-2.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50 text-slate-800 dark:text-slate-100 font-bold text-sm rounded-lg shadow-sm transition-colors flex items-center gap-2"
              >
                Previous
              </button>
              <button
                onClick={handleNext}
                disabled={loading || !question || (totalQuestions !== null && question.question_no === totalQuestions)}
                className="px-8 py-2.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50 text-slate-800 dark:text-slate-100 font-bold text-sm rounded-lg shadow-sm transition-colors flex items-center gap-2"
              >
                Next
              </button>
              <button
                onClick={handleApproveAndNext}
                disabled={loading || !question}
                className="px-8 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm rounded-lg shadow-sm transition-colors flex items-center gap-2"
              >
                <Check className="w-5 h-5" /> Approve
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
