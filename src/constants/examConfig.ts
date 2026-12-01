export interface SubjectOption {
  value: string;
  label: string;
}

export const EXAM_CODES = ['JEE', 'NEET', 'SSC'] as const;

export const EXAM_SUBJECTS: Record<string, SubjectOption[]> = {
  JEE: [
    { value: 'mathematics', label: 'Mathematics' },
    { value: 'physics', label: 'Physics' },
    { value: 'chemistry', label: 'Chemistry' },
  ],
  NEET: [
    { value: 'physics', label: 'Physics' },
    { value: 'chemistry', label: 'Chemistry' },
    { value: 'biology', label: 'Biology' },
  ],
  SSC: [
    { value: 'general intelligence & reasoning', label: 'General Intelligence & Reasoning' },
    { value: 'general awareness', label: 'General Awareness' },
    { value: 'quantitative aptitude', label: 'Quantitative Aptitude' },
    { value: 'english comprehension', label: 'English Comprehension' },
  ],
};

export const ALL_SUBJECTS: SubjectOption[] = [
  { value: 'mathematics', label: 'Mathematics' },
  { value: 'physics', label: 'Physics' },
  { value: 'chemistry', label: 'Chemistry' },
  { value: 'biology', label: 'Biology' },
  { value: 'computer science', label: 'Computer Science' },
  { value: 'general intelligence & reasoning', label: 'General Intelligence & Reasoning' },
  { value: 'general awareness', label: 'General Awareness' },
  { value: 'quantitative aptitude', label: 'Quantitative Aptitude' },
  { value: 'english comprehension', label: 'English Comprehension' },
];

export function getSubjectsForExamCode(code: string): SubjectOption[] {
  const normalized = (code || '').trim().toUpperCase();
  if (normalized.startsWith('JEE')) return EXAM_SUBJECTS.JEE;
  if (normalized.startsWith('NEET')) return EXAM_SUBJECTS.NEET;
  if (normalized.startsWith('SSC')) return EXAM_SUBJECTS.SSC;
  return ALL_SUBJECTS;
}

export function getSubjectOptionsWithFallback(examCode: string, currentSubject?: string): SubjectOption[] {
  const subjects = getSubjectsForExamCode(examCode);
  const currentVal = (currentSubject || '').trim().toLowerCase();
  if (!currentVal || subjects.some((s) => s.value === currentVal)) {
    return subjects;
  }
  return [...subjects, { value: currentVal, label: currentSubject!.trim() }];
}
