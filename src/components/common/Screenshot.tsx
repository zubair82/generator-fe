import React from 'react';

interface ScreenshotProps {
  src: string;
  alt: string;
  /** Marks screens with sample names, scores or earnings so they never read as real results. */
  demo?: boolean;
  eager?: boolean;
  aspect?: string;
}

export function Screenshot({ src, alt, demo = false, eager = false, aspect = 'aspect-[16/10]' }: ScreenshotProps) {
  return (
    <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white shadow-sm">
      <img
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        className={`block w-full ${aspect} object-cover object-left-top`}
      />
      {demo && (
        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-slate-900/80 text-white text-[10px] font-semibold">
          Demo account
        </span>
      )}
    </div>
  );
}
