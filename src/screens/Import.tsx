import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import type { ImportError } from '../lib/types';
import { BackButton, Icon } from '../components/ui';

export function ImportScreen({
  back,
  onFiles,
  progress,
  onLost,
}: {
  back: () => void;
  onFiles: (files: File[]) => void;
  progress?: { fraction: number; stage: string };
  onLost: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const busy = progress !== undefined;
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (!busy && e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]);
  };
  const stageText: Record<string, string> = {
    opening: 'Opening your file',
    unzipping: 'Unzipping',
    reading: 'Looking for your trips',
    counting: 'Counting your trips',
  };
  return (
    <main className="screen" onDragOver={(e) => e.preventDefault()} onDrop={drop}>
      <BackButton onClick={back} />
      <h1 className="h1">Add your file</h1>
      <p className="lead">Choose the ZIP from Uber, just as it downloaded. A trips CSV works too.</p>
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragEnter={() => setOver(true)}
        onDragLeave={() => setOver(false)}
        className="focus-ink mt-[26px] box-border flex h-[clamp(180px,34dvh,290px)] w-full cursor-pointer flex-col items-center justify-center gap-3.5 rounded-2xl border-[3px] border-dashed border-blue font-[inherit] text-blue disabled:cursor-progress"
        style={{ background: over ? '#D5E3F5' : '#EAF1FA' }}
      >
        {busy ? (
          <span className="flex w-[80%] flex-col items-center gap-3">
            <span className="text-[22px] leading-7 font-extrabold">{stageText[progress.stage] ?? 'Reading'}</span>
            <span
              role="progressbar"
              aria-label="Reading your file"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress.fraction * 100)}
              className="block h-3 w-full overflow-hidden rounded-md bg-white"
            >
              <span className="block h-full rounded-md bg-blue transition-[width]" style={{ width: `${Math.max(4, progress.fraction * 100)}%` }} />
            </span>
            <span className="text-[16px] leading-[22px] text-ink">On this phone. Nothing is uploaded.</span>
          </span>
        ) : (
          <>
            {Icon.file(64)}
            <span className="text-[22px] leading-7 font-extrabold">Choose file</span>
            <span className="text-[16px] leading-[22px] text-ink">Usually in Downloads</span>
          </>
        )}
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept=".zip,.csv,application/zip,application/x-zip-compressed,text/csv"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="file-input"
        onChange={(e) => {
          const files = e.target.files ? [...e.target.files] : [];
          e.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
      <div className="mt-[26px] flex gap-3.5">
        {Icon.lock()}
        <p className="m-0 text-[16px] leading-[23px]">Your file is read on this phone and never uploaded. Close the tab and it’s gone, unless you choose to keep it.</p>
      </div>
      <div className="mt-auto flex flex-col pt-4">
        <button type="button" className="btn btn-link" onClick={onLost}>
          I can’t find my file
        </button>
      </div>
    </main>
  );
}

export type WrongFileReason = ImportError | { code: 'lost'; opened: string[] };

function Tip({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-t border-line py-4">
      <strong className="block text-[17px] leading-[23px] font-bold">{title}</strong>
      <span className="block text-[16px] leading-[23px] text-grey">{children}</span>
    </div>
  );
}

const B = ({ children }: { children: ReactNode }) => <strong className="font-bold text-ink [overflow-wrap:anywhere]">{children}</strong>;

/** The message changes with the actual error. */
export function WrongFileScreen({ reason, back, retry, steps }: { reason: WrongFileReason; back: () => void; retry: () => void; steps: () => void }) {
  const name = reason.opened[0] ?? 'your file';
  const many = reason.opened.length > 1;
  let title: string;
  let text: ReactNode;
  let tips: ReactNode;
  const fileTips = (
    <>
      <Tip title="Unzipped it already?">Pick the CSV with “trips” in its name, inside the Rider folder.</Tip>
      <Tip title="Still have the ZIP?">Choose that instead. We’ll find the right file.</Tip>
      <Tip title="Have a second Uber account?">Your rides may be on the other number.</Tip>
    </>
  );
  const downloadTips = (
    <>
      <Tip title="Download it again">Go back to Uber’s privacy page and tap Download. Wait until it finishes.</Tip>
      <Tip title="Don’t open or re-zip it">Choose the ZIP just as it arrived. Re-zipping can lock or break it.</Tip>
    </>
  );
  switch (reason.code) {
    case 'no-trips':
      title = 'No trips in that file';
      text = many ? (
        <>
          We opened {reason.opened.length} files, including <B>{name}</B>. None of them holds your rides.
        </>
      ) : (
        <>
          We opened <B>{name}</B>. {'looksLike' in reason && reason.looksLike ? reason.looksLike : 'It doesn’t hold any rides.'}
        </>
      );
      tips = fileTips;
      break;
    case 'empty':
      title = 'Your trips file is empty';
      text = (
        <>
          We found <B>{name}</B>, but there are no trips in it. If the account is new, there may be nothing to show yet.
        </>
      );
      tips = fileTips;
      break;
    case 'zip-encrypted':
      title = 'That ZIP is locked';
      text = (
        <>
          <B>{name}</B> needs a password, so Backseat can’t open it.
        </>
      );
      tips = downloadTips;
      break;
    case 'zip-damaged':
      title = 'That ZIP is damaged';
      text = (
        <>
          <B>{name}</B> didn’t open properly. It may not have finished downloading.
        </>
      );
      tips = downloadTips;
      break;
    case 'lost':
      title = 'Can’t find your file?';
      text = <>Uber’s file is a ZIP. It’s usually in Downloads, or in the Files app on an iPhone.</>;
      tips = (
        <>
          <Tip title="Search your email">Look for “Your Uber data is ready for download” and tap Download again.</Tip>
          {fileTips}
        </>
      );
      break;
    default:
      title = 'That isn’t a ZIP or CSV';
      text = (
        <>
          We couldn’t read <B>{name}</B>. Choose the ZIP from Uber, or a CSV from inside it.
        </>
      );
      tips = fileTips;
  }
  return (
    <main className="screen">
      <BackButton onClick={back} />
      <svg role="img" aria-label="No entry sign" width="96" height="96" viewBox="0 0 96 96" className="mt-5 block shrink-0">
        <circle cx="48" cy="48" r="46" fill="#C4261D" />
        <rect x="18" y="39" width="60" height="18" fill="#FFFFFF" />
      </svg>
      <div className="h-3.5" />
      <h1 className="h1">{title}</h1>
      <p className="lead">{text}</p>
      <div className="mt-[26px]">{tips}</div>
      <div className="mt-auto flex flex-col gap-3 pt-4">
        <button type="button" className="btn btn-primary" onClick={retry}>
          Choose another file
        </button>
        <button type="button" className="btn btn-secondary" onClick={steps}>
          Show me the steps again
        </button>
      </div>
    </main>
  );
}
