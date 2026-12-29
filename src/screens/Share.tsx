import { useEffect, useMemo, useState } from 'react';
import { deckFor, headingFor, statsFor, type Session } from '../app/session';
import { FORMATS, shareOrDownload, type Format } from '../share/render';
import { BackButton, Icon, LiveRegion, Switch } from '../components/ui';
import { usePreparedImage } from './Cards';

export function ShareScreen({
  session,
  back,
  showPlaces,
  setShowPlaces,
  toOverview,
}: {
  session: Session;
  back: () => void;
  showPlaces: boolean;
  setShowPlaces: (v: boolean) => void;
  toOverview: () => void;
}) {
  const [format, setFormat] = useState<Format>('Story');
  const stats = useMemo(() => statsFor(session), [session]);
  const summary = useMemo(() => deckFor(session, stats, showPlaces).find((c) => c.kind === 'summary')!, [session, stats, showPlaces]);
  const file = usePreparedImage(summary, format, headingFor(session), session.sample);
  const [url, setUrl] = useState<string>();
  const [status, setStatus] = useState('');
  useEffect(() => {
    if (!file) return;
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const { w, h } = FORMATS[format];

  const share = async () => {
    if (!file) return;
    const r = await shareOrDownload(file);
    setStatus(r === 'downloaded' ? 'Image saved to your downloads.' : r === 'shared' ? 'Shared.' : '');
  };

  return (
    <main className="screen">
      <BackButton onClick={back} label="Back to your cards" />
      <h1 className="h1">Share your year</h1>
      <div className="h-4" />
      <div role="group" aria-label="Format" className="flex gap-2">
        {(Object.keys(FORMATS) as Format[]).map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={f === format}
            onClick={() => setFormat(f)}
            className="focus-ink h-[46px] flex-1 cursor-pointer rounded-[10px] border-2 border-blue font-[inherit] text-[16px] font-bold"
            style={{ background: f === format ? '#0B4DA2' : '#FFFFFF', color: f === format ? '#FFFFFF' : '#0B4DA2' }}
          >
            {f}
          </button>
        ))}
      </div>
      <div className="mt-3.5 flex h-[clamp(220px,44dvh,372px)] items-center justify-center rounded-2xl bg-mist p-3">
        {url ? (
          <img src={url} alt={`Preview of your ${format} image. ${summary.alt}`} className="block max-h-full max-w-full rounded-[10px]" style={{ aspectRatio: `${w} / ${h}` }} />
        ) : (
          <span className="text-[16px] text-grey" role="status">
            Drawing your image…
          </span>
        )}
      </div>
      <div className="mt-4 flex items-center gap-4">
        <div className="flex-1">
          <label htmlFor="show-places" className="block text-[17px] leading-[23px] font-bold">
            Show my places
          </label>
          <span className="block text-[15px] leading-[21px] text-grey">Off by default. Addresses are never shown.</span>
        </div>
        <Switch id="show-places" checked={showPlaces} onChange={setShowPlaces} label="Show my places" />
      </div>
      <div className="mt-auto flex flex-col gap-2.5 pt-5">
        <button type="button" className="btn btn-primary" onClick={share} disabled={!file} aria-busy={!file}>
          {Icon.share()}
          Share image
        </button>
        <button type="button" className="btn btn-link" onClick={toOverview}>
          See all my trips
        </button>
      </div>
      <LiveRegion message={status} />
    </main>
  );
}
