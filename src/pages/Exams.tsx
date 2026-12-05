import React, { useState, useEffect, useMemo } from 'react';
import useSWR from 'swr';
import { motion, AnimatePresence } from 'motion/react';
import {
  ClipboardList,
  Plus,
  Search,
  RefreshCw,
  Pencil,
  Clock,
  HelpCircle,
  Award,
  CheckCircle2,
  XCircle,
  X,
  BookOpen,
  AlertCircle,
  Layers
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useUI } from '../contexts/UIContext';

export interface ExamTypeItem {
  id: number;
  parent_id?: number | null;
  exam_code: string;
  name: string;
  subjects: string[];
  duration_seconds: number;
  total_questions: number;
  total_marks: number;
  positive_marks: number;
  negative_marks: number;
  positive_marks_fraction?: string | null;
  negative_marks_fraction?: string | null;
  display_order?: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

interface ExamTypesResponse {
  status: string;
  data: ExamTypeItem[];
}

interface ExamFormState {
  exam_code: string;
  name: string;
  parent_exam_code: string;
  display_order: string;
  subjects: string[];
  subjectInput: string;
  duration_seconds: string;
  total_questions: string;
  total_marks: string;
  positive_marks: string;
  negative_marks: string;
  is_active: boolean;
}

const INITIAL_FORM_STATE: ExamFormState = {
  exam_code: '',
  name: '',
  parent_exam_code: '',
  display_order: '0',
  subjects: [],
  subjectInput: '',
  duration_seconds: '10800',
  total_questions: '',
  total_marks: '',
  positive_marks: '4',
  negative_marks: '1',
  is_active: true
};

const CODE_BADGE_STYLES: Record<string, string> = {
  JEE: 'bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800/70',
  NEET: 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/70',
  SSC: 'bg-purple-50 dark:bg-purple-950/70 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-800/70',
  CAT: 'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/70',
  GATE: 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800/70'
};

function gcdInt(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function parseMarkInput(raw: string): { value: number; fraction: string | null } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const fracMatch = trimmed.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fracMatch) {
    const num = parseInt(fracMatch[1], 10);
    const den = parseInt(fracMatch[2], 10);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return null;
    const div = gcdInt(num, den);
    const simpNum = num / div;
    const simpDen = den / div;
    return {
      value: num / den,
      fraction: simpDen > 1 ? `${simpNum}/${simpDen}` : null
    };
  }

  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const val = Number(trimmed);
  if (!Number.isFinite(val) || val < 0) return null;
  return { value: val, fraction: null };
}

function formatMarkBadge(value: number, fraction?: string | null): string {
  if (fraction && fraction.trim()) return fraction.trim();
  if (!Number.isFinite(value)) return '0';
  return String(Number(value.toFixed(4)));
}

export function Exams() {
  const { token } = useAuth();
  const { addToast } = useUI();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [togglingId, setTogglingId] = useState<number | null>(null);

  // Add / Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<ExamTypeItem | null>(null);
  const [formState, setFormState] = useState<ExamFormState>(INITIAL_FORM_STATE);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000';
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null);

  const authHeaders = (includeJson = true): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (includeJson) headers['Content-Type'] = 'application/json';
    if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
    return headers;
  };

  const authFetcher = async (url: string) => {
    const res = await fetch(url, { headers: authHeaders() });
    if (!res.ok) {
      let errMsg = `Request failed with status ${res.status}`;
      try {
        const errData = await res.json();
        errMsg = errData.detail || errData.message || errMsg;
      } catch {
        // ignore JSON parse errors
      }
      throw new Error(errMsg);
    }
    return res.json();
  };

  const queryParams = new URLSearchParams();
  if (statusFilter === 'ACTIVE') queryParams.set('is_active', 'true');
  if (statusFilter === 'INACTIVE') queryParams.set('is_active', 'false');
  if (debouncedSearch) queryParams.set('search', debouncedSearch);

  const queryString = queryParams.toString();
  const examsUrl = `${apiUrl}/api/v1/admin/exam-types${queryString ? `?${queryString}` : ''}`;

  const allExamsUrl = `${apiUrl}/api/v1/admin/exam-types`;

  const {
    data: examsResponse,
    error: examsError,
    isLoading,
    isValidating,
    mutate
  } = useSWR<ExamTypesResponse>(examsUrl, authFetcher, {
    revalidateOnFocus: true,
    dedupingInterval: 5000
  });

  const { data: allExamsResponse, mutate: mutateAllExams } = useSWR<ExamTypesResponse>(
    queryString ? allExamsUrl : null,
    authFetcher,
    {
      revalidateOnFocus: false,
      dedupingInterval: 10000
    }
  );

  const exams = useMemo(() => examsResponse?.data || [], [examsResponse]);
  const allExams = useMemo(
    () => (queryString ? allExamsResponse?.data || exams : exams),
    [queryString, allExamsResponse, exams]
  );

  const examByIdMap = useMemo(() => {
    const map = new Map<number, ExamTypeItem>();
    allExams.forEach((item) => map.set(item.id, item));
    return map;
  }, [allExams]);

  const availableParentExams = useMemo(() => {
    return allExams.filter((item) => {
      if (item.parent_id != null) return false;
      if (editingExam && item.id === editingExam.id) return false;
      return true;
    });
  }, [allExams, editingExam]);

  const editingHasChildren = useMemo(() => {
    if (!editingExam) return false;
    return allExams.some((item) => item.parent_id === editingExam.id);
  }, [allExams, editingExam]);

  const stats = useMemo(() => {
    const total = exams.length;
    const active = exams.filter((e) => e.is_active).length;
    const inactive = total - active;
    return { total, active, inactive };
  }, [exams]);

  const formatDuration = (seconds: number) => {
    if (!seconds || seconds <= 0) return '0 mins';
    const totalMins = Math.round(seconds / 60);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (hrs > 0 && mins > 0) return `${totalMins} mins (${hrs}h ${mins}m)`;
    if (hrs > 0) return `${totalMins} mins (${hrs}h)`;
    return `${totalMins} mins`;
  };

  const formatDate = (iso?: string) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return iso;
    }
  };

  const openAddModal = () => {
    setEditingExam(null);
    setFormState(INITIAL_FORM_STATE);
    setIsModalOpen(true);
  };

  const openEditModal = (exam: ExamTypeItem) => {
    setEditingExam(exam);
    const parentRecord = exam.parent_id != null ? examByIdMap.get(exam.parent_id) : undefined;
    setFormState({
      exam_code: exam.exam_code || '',
      name: exam.name || '',
      parent_exam_code: parentRecord?.exam_code || '',
      display_order: String(exam.display_order ?? 0),
      subjects: Array.isArray(exam.subjects) ? [...exam.subjects] : [],
      subjectInput: '',
      duration_seconds: String(exam.duration_seconds ?? 10800),
      total_questions: String(exam.total_questions ?? ''),
      total_marks: String(exam.total_marks ?? ''),
      positive_marks: exam.positive_marks_fraction || String(exam.positive_marks ?? 4),
      negative_marks: exam.negative_marks_fraction || String(exam.negative_marks ?? 1),
      is_active: Boolean(exam.is_active)
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (isSubmitting) return;
    setIsModalOpen(false);
    setEditingExam(null);
  };

  const addSubjectsFromInput = (raw: string) => {
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    setFormState((prev) => {
      const existingLower = new Set(prev.subjects.map((s) => s.toLowerCase()));
      const additions = parts.filter((p) => !existingLower.has(p.toLowerCase()));
      return {
        ...prev,
        subjects: [...prev.subjects, ...additions],
        subjectInput: ''
      };
    });
  };

  const removeSubject = (subjectToRemove: string) => {
    setFormState((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s !== subjectToRemove)
    }));
  };

  const handleToggleActive = async (exam: ExamTypeItem) => {
    setTogglingId(exam.id);
    try {
      const res = await fetch(`${apiUrl}/api/v1/admin/exam-types/${exam.id}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ is_active: !exam.is_active })
      });

      if (!res.ok) {
        let errMsg = `Failed to update status (${res.status})`;
        try {
          const errData = await res.json();
          errMsg = errData.detail || errData.message || errMsg;
        } catch {
          // ignore
        }
        throw new Error(errMsg);
      }

      addToast(`${exam.exam_code} marked as ${!exam.is_active ? 'Active' : 'Inactive'}`, 'success');
      await mutate();
    } catch (err: any) {
      addToast(err.message || 'Failed to update exam status', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();

    const examCodeClean = formState.exam_code.trim().toUpperCase();
    const nameClean = formState.name.trim();

    // Also include any pending text typed into subjectInput
    const pendingSubjects = formState.subjectInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const existingLower = new Set(formState.subjects.map((s) => s.toLowerCase()));
    const finalSubjects = [
      ...formState.subjects,
      ...pendingSubjects.filter((s) => !existingLower.has(s.toLowerCase()))
    ];

    const durationSec = parseInt(formState.duration_seconds, 10);
    const totalQuestions = parseInt(formState.total_questions, 10);
    const parsedTotalMarks = parseMarkInput(formState.total_marks);
    const parsedPositiveMarks = parseMarkInput(formState.positive_marks);
    const parsedNegativeMarks = parseMarkInput(formState.negative_marks);
    const rawDisplayOrder = formState.display_order.trim();
    const displayOrder = rawDisplayOrder === '' ? 0 : parseInt(rawDisplayOrder, 10);

    let mappedParentId: number | null = null;
    const cleanParentCode = formState.parent_exam_code.trim().toUpperCase();
    if (cleanParentCode) {
      const parentMatch = allExams.find(
        (item) => item.exam_code.toUpperCase() === cleanParentCode
      );
      if (!parentMatch) {
        addToast(`Parent exam code "${cleanParentCode}" not found`, 'warning');
        return;
      }
      mappedParentId = parentMatch.id;
    }

    if (!examCodeClean) {
      addToast('Exam Code is required', 'warning');
      return;
    }
    if (!nameClean) {
      addToast('Exam Name is required', 'warning');
      return;
    }
    if (finalSubjects.length === 0) {
      addToast('Please add at least one subject', 'warning');
      return;
    }
    if (isNaN(durationSec) || durationSec <= 0) {
      addToast('Please enter a valid duration in seconds', 'warning');
      return;
    }
    if (isNaN(totalQuestions) || totalQuestions <= 0) {
      addToast('Please enter a valid total questions count', 'warning');
      return;
    }
    if (!parsedTotalMarks || parsedTotalMarks.value <= 0) {
      addToast('Please enter a valid positive total marks value (e.g. 100 or 22.5)', 'warning');
      return;
    }
    if (!parsedPositiveMarks || parsedPositiveMarks.value < 0) {
      addToast('Please enter valid positive marks (e.g. 4, 2.5, or 1/2)', 'warning');
      return;
    }
    if (!parsedNegativeMarks || parsedNegativeMarks.value < 0) {
      addToast('Please enter valid negative marks (e.g. 0.25, 0.33, or 1/3)', 'warning');
      return;
    }
    if (isNaN(displayOrder) || displayOrder < 0) {
      addToast('Please enter a valid non-negative display order', 'warning');
      return;
    }

    const payload = {
      parent_id: mappedParentId,
      exam_code: examCodeClean,
      name: nameClean,
      subjects: finalSubjects,
      duration_seconds: durationSec,
      total_questions: totalQuestions,
      total_marks: parsedTotalMarks.value,
      positive_marks: parsedPositiveMarks.fraction ?? parsedPositiveMarks.value,
      negative_marks: parsedNegativeMarks.fraction ?? parsedNegativeMarks.value,
      positive_marks_fraction: parsedPositiveMarks.fraction,
      negative_marks_fraction: parsedNegativeMarks.fraction,
      display_order: displayOrder,
      is_active: formState.is_active
    };

    setIsSubmitting(true);
    try {
      const endpoint = editingExam
        ? `${apiUrl}/api/v1/admin/exam-types/${editingExam.id}`
        : `${apiUrl}/api/v1/admin/exam-types`;
      const method = editingExam ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: authHeaders(),
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        let errMsg = `Failed to ${editingExam ? 'update' : 'create'} exam (${res.status})`;
        try {
          const errData = await res.json();
          errMsg = errData.detail || errData.message || errMsg;
        } catch {
          // ignore
        }
        throw new Error(errMsg);
      }

      addToast(
        editingExam
          ? `Updated exam "${examCodeClean}" successfully`
          : `Created exam "${examCodeClean}" successfully`,
        'success'
      );
      setIsModalOpen(false);
      setEditingExam(null);
      await Promise.all([mutate(), queryString ? mutateAllExams() : Promise.resolve()]);
    } catch (err: any) {
      addToast(err.message || 'Failed to save exam type', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const durationMinutesDisplay = useMemo(() => {
    const secs = parseInt(formState.duration_seconds, 10);
    if (isNaN(secs) || secs <= 0) return '';
    const mins = secs / 60;
    return Number.isInteger(mins) ? String(mins) : mins.toFixed(1);
  }, [formState.duration_seconds]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <ClipboardList className="w-7 h-7 text-blue-600 dark:text-blue-400" />
            Exam Types Configuration
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage competitive exam blueprints, subjects, marking schemes, and active availability across the platform.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            onClick={() => mutate()}
            disabled={isValidating}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700/70 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-all shadow-sm cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isValidating ? 'animate-spin text-blue-600' : 'text-slate-400'}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#003fb1] dark:bg-blue-600 hover:bg-blue-800 dark:hover:bg-blue-700 text-white transition-all shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Exam</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700/70 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Listed Exam Types</p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-1">{stats.total}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700/70 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Active Exams</p>
            <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{stats.active}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700/70 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Inactive Exams</p>
            <p className="text-2xl font-extrabold text-slate-600 dark:text-slate-300 mt-1">{stats.inactive}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center">
            <XCircle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700/70 rounded-2xl shadow-sm overflow-hidden">
        {/* Search & Filter Bar */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by exam code or exam name..."
              className="w-full bg-slate-50 dark:bg-[#1a1e29] border border-slate-200 dark:border-slate-700 rounded-xl py-2 pl-10 pr-9 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-[#1a1e29] transition-all"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                &times;
              </button>
            )}
          </div>

          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-[#1a1e29] border border-slate-200/80 dark:border-slate-700/80 self-start sm:self-auto">
            {(['ALL', 'ACTIVE', 'INACTIVE'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white dark:bg-[#252b3b] text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/70 dark:bg-[#1e2330]/80 border-b border-slate-200 dark:border-slate-700/60 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-6">Exam</th>
                <th className="py-3.5 px-6">Subjects</th>
                <th className="py-3.5 px-6">Duration</th>
                <th className="py-3.5 px-6 text-right">Questions / Marks</th>
                <th className="py-3.5 px-6">Marking (+ / -)</th>
                <th className="py-3.5 px-6">Status</th>
                <th className="py-3.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-4 px-6">
                      <div className="space-y-1.5">
                        <div className="h-4 w-24 bg-slate-200 dark:bg-slate-700 rounded"></div>
                        <div className="h-3 w-40 bg-slate-100 dark:bg-slate-700/60 rounded"></div>
                      </div>
                    </td>
                    <td className="py-4 px-6"><div className="h-5 w-48 bg-slate-200 dark:bg-slate-700 rounded"></div></td>
                    <td className="py-4 px-6"><div className="h-4 w-24 bg-slate-200 dark:bg-slate-700 rounded"></div></td>
                    <td className="py-4 px-6 text-right"><div className="h-4 w-20 bg-slate-200 dark:bg-slate-700 rounded ml-auto"></div></td>
                    <td className="py-4 px-6"><div className="h-5 w-24 bg-slate-200 dark:bg-slate-700 rounded"></div></td>
                    <td className="py-4 px-6"><div className="h-5 w-16 bg-slate-200 dark:bg-slate-700 rounded-full"></div></td>
                    <td className="py-4 px-6 text-right"><div className="h-7 w-20 bg-slate-200 dark:bg-slate-700 rounded ml-auto"></div></td>
                  </tr>
                ))
              ) : examsError ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center">
                    <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-3">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                    <p className="text-base font-bold text-slate-800 dark:text-slate-200">Failed to load exam types</p>
                    <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                      {examsError.message || 'Check your admin permissions or backend connection.'}
                    </p>
                    <button
                      onClick={() => mutate()}
                      className="mt-4 px-4 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : exams.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center">
                    <div className="w-12 h-12 rounded-full bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
                      <ClipboardList className="w-6 h-6" />
                    </div>
                    <p className="text-base font-bold text-slate-800 dark:text-slate-200">No exam types found</p>
                    <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                      {search
                        ? `No exam types matching "${search}". Try clearing your search filter.`
                        : 'Click "Add Exam" to create your first exam blueprint.'}
                    </p>
                    {search ? (
                      <button
                        onClick={() => setSearch('')}
                        className="mt-4 px-4 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
                      >
                        Clear Search
                      </button>
                    ) : (
                      <button
                        onClick={openAddModal}
                        className="mt-4 px-4 py-1.5 rounded-lg text-xs font-bold bg-[#003fb1] text-white hover:bg-blue-800 transition-colors cursor-pointer"
                      >
                        + Add Exam
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                exams.map((exam) => {
                  const codeUpper = (exam.exam_code || '').toUpperCase();
                  const badgeStyle =
                    CODE_BADGE_STYLES[codeUpper] ||
                    'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';

                  return (
                    <tr
                      key={exam.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-[#1e2330]/50 transition-colors group"
                    >
                      {/* Exam Code & Name */}
                      <td className="py-4 px-6">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center flex-wrap gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-md font-mono font-bold text-xs border ${badgeStyle}`}
                            >
                              {exam.exam_code}
                            </span>
                            <span className="text-[11px] font-mono text-slate-400">#{exam.id}</span>
                            {exam.parent_id != null && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/60">
                                Parent: {examByIdMap.get(exam.parent_id)?.exam_code || `#${exam.parent_id}`}
                              </span>
                            )}
                            <span className="text-[10px] font-mono text-slate-400">
                              Order: {exam.display_order ?? 0}
                            </span>
                          </div>
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {exam.name}
                          </span>
                          {exam.updated_at && (
                            <span className="text-[11px] text-slate-400">
                              Updated {formatDate(exam.updated_at)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Subjects */}
                      <td className="py-4 px-6 max-w-xs">
                        <div className="flex flex-wrap gap-1.5">
                          {(exam.subjects || []).map((subj, idx) => (
                            <span
                              key={`${subj}-${idx}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-[#1a1e29] text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/70"
                            >
                              <BookOpen className="w-2.5 h-2.5 text-slate-400" />
                              {subj}
                            </span>
                          ))}
                        </div>
                      </td>

                      {/* Duration */}
                      <td className="py-4 px-6 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium text-xs">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <div>
                            <div className="font-semibold">{formatDuration(exam.duration_seconds)}</div>
                            <div className="text-[11px] text-slate-400 font-mono">{exam.duration_seconds}s</div>
                          </div>
                        </div>
                      </td>

                      {/* Questions & Total Marks */}
                      <td className="py-4 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end">
                          <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1 text-xs">
                            <HelpCircle className="w-3.5 h-3.5 text-blue-500" />
                            {exam.total_questions} Qs
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                            <Award className="w-3 h-3 text-amber-500" />
                            {exam.total_marks} Marks
                          </span>
                        </div>
                      </td>

                      {/* Marking Scheme */}
                      <td className="py-4 px-6 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
                            +{formatMarkBadge(exam.positive_marks, exam.positive_marks_fraction)}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60">
                            -{formatMarkBadge(exam.negative_marks, exam.negative_marks_fraction)}
                          </span>
                        </div>
                      </td>

                      {/* Active Status with quick toggle */}
                      <td className="py-4 px-6 whitespace-nowrap">
                        <button
                          onClick={() => handleToggleActive(exam)}
                          disabled={togglingId === exam.id}
                          title={`Click to mark ${exam.is_active ? 'Inactive' : 'Active'}`}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer disabled:opacity-50 ${
                            exam.is_active
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              exam.is_active ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                            }`}
                          />
                          {togglingId === exam.id ? 'Updating...' : exam.is_active ? 'Active' : 'Inactive'}
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-6 text-right whitespace-nowrap">
                        <button
                          onClick={() => openEditModal(exam)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[#003fb1] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200/80 dark:border-blue-800/60 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Update
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Update Exam Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.18 }}
              className="w-full max-w-2xl bg-white dark:bg-[#252b3b] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden my-8"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700/70 flex items-center justify-between bg-slate-50/70 dark:bg-[#1e2330]/70">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-[#003fb1] dark:text-blue-400 flex items-center justify-center">
                    <ClipboardList className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {editingExam ? `Update Exam: ${editingExam.exam_code}` : 'Add New Exam Type'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {editingExam
                        ? `Editing configuration for record #${editingExam.id}`
                        : 'Define exam code, subjects, duration, and marking rules.'}
                    </p>
                  </div>
                </div>

                <button
                  onClick={closeModal}
                  disabled={isSubmitting}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body / Form */}
              <form onSubmit={handleSaveExam} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Exam Code */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Exam Code <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formState.exam_code}
                      onChange={(e) => setFormState((prev) => ({ ...prev, exam_code: e.target.value.toUpperCase() }))}
                      placeholder="e.g. GATE"
                      required
                      className="w-full bg-white dark:bg-[#1a1e29] border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1]"
                    />
                  </div>

                  {/* Exam Name */}
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Exam Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formState.name}
                      onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
                      placeholder="e.g. GATE Computer Science"
                      required
                      className="w-full bg-white dark:bg-[#1a1e29] border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1]"
                    />
                  </div>
                </div>

                {/* Optional Hierarchy Fields: Parent Exam Code & Display Order */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Parent Exam Code <span className="text-slate-400 font-normal normal-case">(optional)</span>
                    </label>
                    <select
                      value={formState.parent_exam_code}
                      onChange={(e) => setFormState((prev) => ({ ...prev, parent_exam_code: e.target.value }))}
                      disabled={editingHasChildren}
                      className="w-full bg-white dark:bg-[#1a1e29] border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1] disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <option value="">None (Top-level Exam Category)</option>
                      {availableParentExams.map((parent) => (
                        <option key={parent.id} value={parent.exam_code}>
                          {parent.exam_code} — {parent.name}
                        </option>
                      ))}
                    </select>
                    {editingHasChildren && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
                        This is a parent category with sub-exams and cannot be nested under another parent.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Display Order <span className="text-slate-400 font-normal normal-case">(optional)</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={formState.display_order}
                      onChange={(e) => setFormState((prev) => ({ ...prev, display_order: e.target.value }))}
                      placeholder="0"
                      className="w-full bg-white dark:bg-[#1a1e29] border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1]"
                    />
                  </div>
                </div>

                {/* Subjects Tag Input */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                    Subjects <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={formState.subjectInput}
                      onChange={(e) => setFormState((prev) => ({ ...prev, subjectInput: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          addSubjectsFromInput(formState.subjectInput);
                        }
                      }}
                      placeholder="Type subject (e.g. Physics) and press Enter or comma..."
                      className="flex-1 bg-white dark:bg-[#1a1e29] border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1]"
                    />
                    <button
                      type="button"
                      onClick={() => addSubjectsFromInput(formState.subjectInput)}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                    >
                      + Add
                    </button>
                  </div>

                  {formState.subjects.length > 0 ? (
                    <div className="flex flex-wrap gap-2 mt-2.5">
                      {formState.subjects.map((subj) => (
                        <span
                          key={subj}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/70"
                        >
                          {subj}
                          <button
                            type="button"
                            onClick={() => removeSubject(subj)}
                            className="hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                            title={`Remove ${subj}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 mt-1.5">
                      No subjects added yet. You can also paste comma-separated subjects.
                    </p>
                  )}
                </div>

                {/* Duration, Total Questions & Total Marks */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Duration (Seconds) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="60"
                      step="60"
                      value={formState.duration_seconds}
                      onChange={(e) => setFormState((prev) => ({ ...prev, duration_seconds: e.target.value }))}
                      placeholder="e.g. 10800"
                      required
                      className="w-full bg-white dark:bg-[#1a1e29] border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1]"
                    />
                    {durationMinutesDisplay && (
                      <p className="text-[11px] text-slate-400 mt-1">= {durationMinutesDisplay} mins</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Total Questions <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={formState.total_questions}
                      onChange={(e) => setFormState((prev) => ({ ...prev, total_questions: e.target.value }))}
                      placeholder="e.g. 75"
                      required
                      className="w-full bg-white dark:bg-[#1a1e29] border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Total Marks <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={formState.total_marks}
                      onChange={(e) => setFormState((prev) => ({ ...prev, total_marks: e.target.value }))}
                      placeholder="e.g. 100 or 22.5"
                      required
                      className="w-full bg-white dark:bg-[#1a1e29] border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1]"
                    />
                  </div>
                </div>

                {/* Positive Marks, Negative Marks, Active Status */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Positive Marks <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={formState.positive_marks}
                      onChange={(e) => setFormState((prev) => ({ ...prev, positive_marks: e.target.value }))}
                      placeholder="e.g. 1, 2.5 or 1/2"
                      required
                      className="w-full bg-white dark:bg-[#1a1e29] border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1]"
                    />
                    {formState.positive_marks.includes('/') && (() => {
                      const p = parseMarkInput(formState.positive_marks);
                      return p ? (
                        <span className="text-[11px] text-slate-400 mt-1 block">= {Number(p.value.toFixed(4))} marks</span>
                      ) : null;
                    })()}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Negative Marks <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={formState.negative_marks}
                      onChange={(e) => setFormState((prev) => ({ ...prev, negative_marks: e.target.value }))}
                      placeholder="e.g. 0.25 or 1/3"
                      required
                      className="w-full bg-white dark:bg-[#1a1e29] border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#003fb1] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#003fb1]"
                    />
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      {formState.negative_marks.includes('/') && (() => {
                        const p = parseMarkInput(formState.negative_marks);
                        return p ? `= ${Number(p.value.toFixed(4))} per wrong answer` : 'Invalid fraction (use e.g. 1/3)';
                      })() || 'Decimals (0.25) or fractions (1/3)'}
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Visibility Status
                    </label>
                    <button
                      type="button"
                      onClick={() => setFormState((prev) => ({ ...prev, is_active: !prev.is_active }))}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-sm font-semibold transition-all cursor-pointer ${
                        formState.is_active
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-50 dark:bg-[#1a1e29] border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <span>{formState.is_active ? 'Active' : 'Inactive'}</span>
                      <span
                        className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                          formState.is_active ? 'bg-emerald-500 justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                        }`}
                      >
                        <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                      </span>
                    </button>
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-700/70 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={isSubmitting}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold bg-[#003fb1] dark:bg-blue-600 hover:bg-blue-800 dark:hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting
                      ? editingExam
                        ? 'Updating...'
                        : 'Creating...'
                      : editingExam
                        ? 'Save Changes'
                        : 'Create Exam'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
