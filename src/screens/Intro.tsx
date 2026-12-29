import { useMemo, useRef, useState, type DragEvent } from 'react';
import { reminderIcs } from '../lib/ics';
import { sampleSession, statsFor } from '../app/session';
import { BackButton, Icon } from '../components/ui';

export const UBER_DOWNLOAD_URL = 'https://myprivacy.uber.com/exploreyourdata/download';

/** Figures for the landing sign come from the invented sample, never from a real file. */
function useSampleTeaser() {
  return useMemo(() => {
    const s = sampleSession();
    const st = statsFor(s);
    const top = st.places[0];
    return { work: top?.count ?? 0, late: st.lateNights };
  }, []);
}

function Hero() {
  const t = useSampleTeaser();
  return (
    <div className="relative shrink-0 overflow-hidden bg-sky" style={{ height: 'min(508px, 58dvh)' }}>
      <svg aria-hidden="true" viewBox="0 0 390 508" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 block h-full w-full">
        <path d="M0 372 L58 350 L120 362 L180 340 L246 358 L318 338 L390 356 L390 400 L0 400 Z" fill="#9DB8C9" />
        <rect x="0" y="388" width="390" height="120" fill="#7E9A62" />
        <path d="M172 388 L218 388 L372 508 L18 508 Z" fill="#3A3E45" />
        <path d="M176 388 L178 388 L52 508 L36 508 Z" fill="#FFC425" />
        <path d="M212 388 L214 388 L354 508 L338 508 Z" fill="#FFC425" />
        <path d="M194 396 L196 396 L197 408 L193 408 Z M193 418 L197 418 L199 438 L191 438 Z M190 452 L200 452 L204 488 L186 488 Z" fill="#FFFFFF" />
        <rect x="20" y="64" width="9" height="370" fill="#6C757F" />
        <rect x="361" y="64" width="9" height="370" fill="#6C757F" />
        <rect x="12" y="84" width="366" height="8" fill="#6C757F" />
        <rect x="12" y="112" width="366" height="8" fill="#6C757F" />
      </svg>
      <div className="absolute top-[18px] left-6 text-[22px] leading-7 font-black tracking-[-0.4px]">Backseat</div>
      <div className="absolute top-[clamp(52px,8.3dvh,70px)] left-1/2 w-[min(314px,calc(100%-48px))] -translate-x-1/2 rounded-2xl bg-blue p-[5px]">
        <div className="flex flex-col gap-[clamp(8px,1.9dvh,16px)] rounded-xl border-[3px] border-white px-5 pt-[clamp(14px,2.6dvh,22px)] pb-[clamp(12px,2.1dvh,18px)] text-white">
          <h1 className="m-0 text-[clamp(34px,min(11.5vw,5.4dvh),45px)] leading-none font-extrabold tracking-[-1px]">Your year in the back seat</h1>
          <p className="sr-only">Example sign from the sample year:</p>
          <div className="flex items-center justify-between text-[clamp(17px,2.6dvh,20px)] leading-[1.3] font-bold">
            <span>Work, again</span>
            <span>{t.work}</span>
          </div>
          <div className="flex items-center justify-between text-[clamp(17px,2.6dvh,20px)] leading-[1.3] font-bold">
            <span>After 10 pm</span>
            <span>{t.late}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MainScreen({ go, onSample, notice }: { go: (s: 'getfile' | 'import') => void; onSample: () => void; notice?: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col bg-white">
      <Hero />
      <div className="flex grow flex-col gap-3 px-6 pt-[22px]" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}>
        {notice && (
          <p role="status" className="m-0 rounded-xl bg-mist px-4 py-3 text-[16px] leading-[23px] font-bold">
            {notice}
          </p>
        )}
        <p className="m-0 text-[18px] leading-[26px]">Turn your Uber trip history into a set of cards worth sending to the group chat.</p>
        <button type="button" className="btn btn-primary" onClick={() => go('getfile')}>
          Get my Uber file
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => go('import')}>
          I already have it
        </button>
        <button type="button" className="btn btn-link no-underline" onClick={onSample}>
          See a sample year
        </button>
        <p className="mt-auto mb-0 text-[13px] leading-[18px] text-grey">Your trips never leave your phone. Backseat is independent and not affiliated with Uber.</p>
        <p className="mt-1.5 mb-0 text-[13px] leading-[18px] text-grey">Built with love by Tadima.</p>
      </div>
    </main>
  );
}

/** Wide screens: drag and drop the ZIP, or choose it. */
export function DesktopScreen({ go, onSample, onFiles, notice }: { go: (s: 'getfile') => void; onSample: () => void; onFiles: (f: File[]) => void; notice?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const files = [...e.dataTransfer.files];
    if (files.length) onFiles(files);
  };
  return (
    <main className="flex min-h-dvh flex-col bg-sky" onDragOver={(e) => e.preventDefault()} onDrop={drop}>
      <div className="px-14 pt-7 text-[26px] leading-8 font-black">Backseat</div>
      <div className="flex flex-1 flex-wrap items-center gap-14 px-14 pt-10 pb-14">
        <div className="box-border min-w-0 flex-[1_1_520px] rounded-3xl bg-blue p-2 text-white">
          <div className="rounded-[18px] border-4 border-white px-9 pt-10 pb-8">
            <h1 className="m-0 text-[clamp(44px,6.4vw,84px)] leading-none font-extrabold tracking-[-0.03em]">Your year in the back seat</h1>
            <p className="mt-7 mb-0 text-[22px] leading-8 font-semibold">Turn your Uber trip history into a set of cards worth sending to the group chat.</p>
          </div>
        </div>
        <div className="box-border min-w-0 flex-[1_1_360px] rounded-2xl bg-white p-7">
          {notice && (
            <p role="status" className="mt-0 mb-4 rounded-xl bg-mist px-4 py-3 text-[16px] font-bold">
              {notice}
            </p>
          )}
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragEnter={() => setOver(true)}
            onDragLeave={() => setOver(false)}
            className="focus-ink box-border flex h-[250px] w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-[3px] border-dashed border-blue text-center font-[inherit]"
            style={{ background: over ? '#D5E3F5' : '#EAF1FA' }}
          >
            {Icon.file(56)}
            <span className="text-[22px] leading-7 font-extrabold text-blue">Drop your Uber ZIP here</span>
            <span className="text-[16px] leading-[22px] text-ink">or choose a file</span>
          </button>
          <input ref={input} type="file" multiple accept=".zip,.csv,application/zip,text/csv" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => e.target.files?.length && onFiles([...e.target.files])} />
          <div className="h-3.5" />
          <button type="button" className="btn btn-primary w-full" onClick={() => go('getfile')}>
            Get my Uber file
          </button>
          <div className="mt-2" />
          <button type="button" className="btn btn-link w-full" onClick={onSample}>
            See a sample year
          </button>
          <p className="mt-3.5 mb-0 text-[14px] leading-5 text-grey">Your trips never leave this computer. Backseat is independent and not affiliated with Uber.</p>
          <p className="mt-1.5 mb-0 text-[14px] leading-5 text-grey">Built with love by Tadima.</p>
        </div>
      </div>
    </main>
  );
}

const STEPS: Array<[string, string]> = [
  ['Open Uber’s privacy page', 'Sign in. Uber will text you a code.'],
  ['Tap Request data', 'Keep trips ticked if it asks what to include.'],
  ['Wait for Uber’s email', 'It can take minutes or up to three days.'],
  ['Go back and tap Download', 'Save the ZIP. No need to open it.'],
];

export function GetFileScreen({ back, go }: { back: () => void; go: (s: 'waiting' | 'import') => void }) {
  return (
    <main className="screen">
      <BackButton onClick={back} />
      <h1 className="h1">Ask Uber for your trips</h1>
      <p className="lead">Uber makes the file. You only do this once.</p>
      <ol className="mt-7 mb-0 list-none p-0">
        {STEPS.map(([t, d], i) => (
          <li key={t} className="flex gap-4 pb-5">
            <span aria-hidden="true" className="box-border flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg bg-yellow pt-[3px] text-[20px] font-black">
              {i + 1}
            </span>
            <span className="flex flex-col gap-px">
              <strong className="text-[18px] leading-6 font-bold">
                <span className="sr-only">Step {i + 1}: </span>
                {t}
              </strong>
              <span className="text-[16px] leading-[23px] text-grey">{d}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-auto flex flex-col gap-3">
        <a className="btn btn-primary" href={UBER_DOWNLOAD_URL} target="_blank" rel="noopener noreferrer">
          Open Uber’s privacy page
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
        <button type="button" className="btn btn-secondary" onClick={() => go('waiting')}>
          I’ve requested it
        </button>
        <button type="button" className="btn btn-link" onClick={() => go('import')}>
          My file is ready
        </button>
      </div>
    </main>
  );
}

export function WaitingScreen({ back, go }: { back: () => void; go: (s: 'import') => void }) {
  const [saved, setSaved] = useState(false);
  const remind = () => {
    const url = location.href.split('#')[0]!.split('?')[0]!;
    const file = new Blob([reminderIcs(url)], { type: 'text/calendar' });
    const href = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = href;
    a.download = 'backseat-reminder.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 30_000);
    setSaved(true);
  };
  return (
    <main className="screen">
      <BackButton onClick={back} />
      <svg role="img" aria-label="A red traffic light" viewBox="0 0 342 250" className="mt-2 block h-auto w-full max-h-[30dvh]">
        <rect width="342" height="250" rx="16" fill="#CFE0EC" />
        <path d="M0 206 H342 V234 A16 16 0 0 1 326 250 H16 A16 16 0 0 1 0 234 Z" fill="#3A3E45" />
        <path d="M20 226 H70 V231 H20 Z M100 226 H150 V231 H100 Z M190 226 H240 V231 H190 Z M270 226 H320 V231 H270 Z" fill="#FFFFFF" />
        <rect x="166" y="150" width="10" height="58" fill="#FFC425" />
        <rect x="134" y="18" width="74" height="146" rx="10" fill="#FFFFFF" />
        <rect x="139" y="23" width="64" height="136" rx="7" fill="#25282D" />
        <circle cx="171" cy="48" r="17" fill="#E0342A" />
        <circle cx="171" cy="91" r="17" fill="#5A4A1C" />
        <circle cx="171" cy="134" r="17" fill="#1D4A35" />
      </svg>
      <div className="h-4" />
      <h1 className="h1">Waiting on Uber</h1>
      <p className="lead">Uber will email you when the file is ready. Come back here with it.</p>
      <div className="mt-[22px] rounded-xl bg-mist px-[18px] py-4 text-[16px] leading-[23px]">
        <strong className="font-bold">Search your inbox for</strong>
        <br />
        “Your Uber data is ready for download”
      </div>
      <div className="mt-auto flex flex-col gap-3 pt-6">
        <button type="button" className="btn btn-primary" onClick={remind}>
          Remind me tomorrow
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => go('import')}>
          My file is ready
        </button>
        <p className="mt-1 mb-0 text-center text-[14px] leading-5 text-grey" role="status">
          {saved ? 'Open the downloaded file to add the reminder to your calendar.' : 'The reminder goes into your own calendar.'}
        </p>
      </div>
    </main>
  );
}

