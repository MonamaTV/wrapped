import { useEffect, useRef, type ReactNode } from 'react';

const STROKE = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const Icon = {
  back: (size = 26) => (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" {...STROKE} style={{ flexShrink: 0 }}>
      <path d="M15 5 L8 12 L15 19" />
    </svg>
  ),
  next: (size = 24) => (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" {...STROKE} style={{ flexShrink: 0 }}>
      <path d="M9 5 L16 12 L9 19" />
    </svg>
  ),
  close: (size = 26) => (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" {...STROKE} style={{ flexShrink: 0 }}>
      <path d="M6 6 L18 18 M18 6 L6 18" />
    </svg>
  ),
  share: (size = 22) => (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" {...STROKE} style={{ flexShrink: 0 }}>
      <path d="M12 15 V4 M7.5 8 L12 3.5 L16.5 8 M5 13 V20 H19 V13" />
    </svg>
  ),
  file: (size = 64) => (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#0B4DA2" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d="M6 3 H14 L19 8 V21 H6 Z M14 3 V8 H19" />
    </svg>
  ),
  lock: (size = 26) => (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#25282D" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d="M6 11 H18 V20 H6 Z M8.5 11 V8 A3.5 3.5 0 0 1 15.5 8 V11" />
    </svg>
  ),
  up: (size = 34) => (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d="M12 20 V5 M5.5 11 L12 4.5 L18.5 11" />
    </svg>
  ),
};

export function BackButton({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="focus-ink -ml-1.5 flex h-11 w-11 items-center border-0 bg-transparent p-0 text-ink">
      {Icon.back()}
    </button>
  );
}

/** A labelled row: label on the left, value on the right, hairline on top. */
export function InfoRow({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-line py-[13px] text-[17px] leading-6">
      <span>{label}</span>
      <strong className="text-right font-extrabold">{value}</strong>
    </div>
  );
}

export function Switch({ checked, onChange, label, id }: { checked: boolean; onChange: (v: boolean) => void; label: string; id?: string }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="focus-ink h-11 w-[60px] shrink-0 cursor-pointer border-0 bg-transparent p-0 py-[5px]"
    >
      <span className="box-border flex h-[34px] w-[60px] rounded-[17px] p-1" style={{ background: checked ? '#0B4DA2' : '#6C757F', justifyContent: checked ? 'flex-end' : 'flex-start' }}>
        <span className="h-[26px] w-[26px] rounded-full bg-white" />
      </span>
    </button>
  );
}

/** A modal question. Focus moves into it and Escape cancels. */
export function Dialog({
  title,
  children,
  actions,
  onCancel,
}: {
  title: string;
  children?: ReactNode;
  actions: ReactNode;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(37,40,45,0.6)] p-4 sm:items-center">
      <div ref={ref} role="alertdialog" aria-modal="true" aria-labelledby="dialog-title" className="w-full max-w-[420px] rounded-2xl bg-white p-6 text-ink">
        <h2 id="dialog-title" className="m-0 text-[22px] leading-7 font-extrabold">
          {title}
        </h2>
        {children && <div className="mt-2 text-[16px] leading-[23px] text-grey">{children}</div>}
        <div className="mt-5 flex flex-col gap-2.5">{actions}</div>
      </div>
    </div>
  );
}

/** Announces short status messages to screen readers. */
export function LiveRegion({ message }: { message: string }) {
  return (
    <div className="sr-only" role="status" aria-live="polite">
      {message}
    </div>
  );
}
