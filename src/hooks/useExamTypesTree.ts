import { useMemo } from 'react';
import useSWR from 'swr';
import { useAuth } from '../contexts/AuthContext';

export interface ExamTypeTreeItem {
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
  children?: ExamTypeTreeItem[];
}

interface ExamTypesTreeResponse {
  status: string;
  data: ExamTypeTreeItem[];
}

export function useExamTypesTree() {
  const { token } = useAuth();
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000';
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null);

  const fetcher = async (url: string): Promise<ExamTypesTreeResponse> => {
    const headers: Record<string, string> = {};
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }
    const res = await fetch(url, { headers });
    if (!res.ok) {
      throw new Error(`Failed to fetch exam types (${res.status})`);
    }
    return res.json();
  };

  const url = `${apiUrl}/api/v1/admin/exam-types?is_active=true&tree=true`;

  const { data, error, isLoading, mutate } = useSWR<ExamTypesTreeResponse>(url, fetcher, {
    revalidateOnMount: true,
    revalidateOnFocus: true,
    dedupingInterval: 2000
  });

  const examTree = useMemo(() => data?.data || [], [data]);

  const { examByCode, parentByChildCode } = useMemo(() => {
    const byCode = new Map<string, ExamTypeTreeItem>();
    const parentMap = new Map<string, ExamTypeTreeItem>();

    const walk = (items: ExamTypeTreeItem[], parent?: ExamTypeTreeItem) => {
      for (const item of items) {
        const key = (item.exam_code || '').trim().toUpperCase();
        if (key) {
          byCode.set(key, item);
          if (parent) {
            parentMap.set(key, parent);
          }
        }
        if (Array.isArray(item.children) && item.children.length > 0) {
          walk(item.children, item);
        }
      }
    };

    walk(examTree);
    return { examByCode: byCode, parentByChildCode: parentMap };
  }, [examTree]);

  const getSubjectsForCode = useMemo(() => {
    return (examCode: string): string[] => {
      const key = (examCode || '').trim().toUpperCase();
      if (!key || key === 'SELECT CODE' || key === 'SELECT SUBJECT') return [];
      const item = examByCode.get(key);
      if (!item) return [];
      if (Array.isArray(item.subjects) && item.subjects.length > 0) {
        return item.subjects;
      }
      const parent = parentByChildCode.get(key);
      if (parent && Array.isArray(parent.subjects)) {
        return parent.subjects;
      }
      return [];
    };
  }, [examByCode, parentByChildCode]);

  const hasExamCode = useMemo(() => {
    return (code: string): boolean => {
      const key = (code || '').trim().toUpperCase();
      return Boolean(key && examByCode.has(key));
    };
  }, [examByCode]);

  return {
    examTree,
    isLoading,
    error,
    mutate,
    getSubjectsForCode,
    hasExamCode
  };
}
