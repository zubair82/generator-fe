import React from 'react';
import { ExamTypeTreeItem } from '../../hooks/useExamTypesTree';

interface ExamCodeOptionsProps {
  examTree: ExamTypeTreeItem[];
  isLoading: boolean;
  currentValue?: string;
  emptyOptionValue?: string;
  emptyOptionLabel?: string;
  hasExamCode: (code: string) => boolean;
}

export function ExamCodeOptions({
  examTree,
  isLoading,
  currentValue = '',
  emptyOptionValue = '',
  emptyOptionLabel = 'Select Code',
  hasExamCode
}: ExamCodeOptionsProps) {
  const showFallbackCurrent =
    Boolean(currentValue) &&
    currentValue !== emptyOptionValue &&
    currentValue !== 'Select Subject' &&
    !isLoading &&
    !hasExamCode(currentValue);

  return (
    <>
      <option value={emptyOptionValue} className="dark:bg-[#1a1e29]">
        {isLoading && examTree.length === 0 ? 'Loading exam codes...' : emptyOptionLabel}
      </option>

      {examTree.map((root) => {
        const hasChildren = Array.isArray(root.children) && root.children.length > 0;
        const rootLabel = root.name || root.exam_code;

        if (hasChildren) {
          return (
            <optgroup key={root.id} label={rootLabel} className="dark:bg-[#1a1e29]">
              <option value={root.exam_code} className="dark:bg-[#1a1e29]">
                {rootLabel}
              </option>
              {root.children!.map((child) => (
                <option key={child.id} value={child.exam_code} className="dark:bg-[#1a1e29]">
                  {child.name || child.exam_code}
                </option>
              ))}
            </optgroup>
          );
        }

        return (
          <option key={root.id} value={root.exam_code} className="dark:bg-[#1a1e29]">
            {rootLabel}
          </option>
        );
      })}

      {showFallbackCurrent && (
        <option value={currentValue} className="dark:bg-[#1a1e29]">
          {currentValue}
        </option>
      )}
    </>
  );
}
