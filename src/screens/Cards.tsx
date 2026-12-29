import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { CardView } from '../components/CardView';
import { LiveRegion } from '../components/ui';
import { deckFor, headingFor, statsFor, type Session } from '../app/session';
import type { CardModel } from '../lib/deck';
import { renderCardFile, shareOrDownload, type Format } from '../share/render';

function titleOf(c: CardModel): string {
  if (c.kind === 'distance') return c.title.join(' ');
  return c.title;
}

/** Keeps a PNG of the given card ready, so a tap can share it straight away (iOS needs that). */
export function usePreparedImage(card: CardModel | undefined, format: Format, heading: string, sample: boolean) {
  const [file, setFile] = useState<File>();
  const cache = useRef(new Map<string, File>());
  const key = card ? `${JSON.stringify(card)}|${format}|${heading}|${sample}` : '';
  useEffect(() => {
    if (!card) return;
    const hit = cache.current.get(key);
    if (hit) {
      setFile(hit);
      return;
    }
    setFile(undefined);
    let live = true;
    const name = `backseat-${heading.replace(/\D/g, '') || 'year'}-${card.id}-${format.toLowerCase()}.png`;
    renderCardFile(card, format, { heading, sample }, name)
      .then((f) => {
        cache.current.set(key, f);
        if (live) setFile(f);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key, card, format, heading, sample]);
  return file;
}

export function CardsScreen({
  session,
  index,
  setIndex,
  showPlaces,
  onClose,
  onBeforeFirst,
  onAfterLast,
}: {
  session: Session;
  index: number;
  setIndex: (i: number) => void;
  showPlaces: boolean;
  onClose: () => void;
  onBeforeFirst: () => void;
  onAfterLast: () => void;
}) {
  const stats = useMemo(() => statsFor(session), [session]);
  const deck = useMemo(() => deckFor(session, stats, true), [session, stats]);
  const imageDeck = useMemo(() => deckFor(session, stats, showPlaces), [session, stats, showPlaces]);
  const i = Math.min(index, deck.length - 1);
  const card = deck[i]!;
  const heading = headingFor(session);
  const file = usePreparedImage(imageDeck[i], 'Story', heading, session.sample);
  const [dir, setDir] = useState(1);
  const [status, setStatus] = useState('');

  const prev = useCallback(() => {
    setDir(-1);
    if (i === 0) onBeforeFirst();
    else setIndex(i - 1);
  }, [i, onBeforeFirst, setIndex]);
  const next = useCallback(() => {
    setDir(1);
    if (i === deck.length - 1) onAfterLast();
    else setIndex(i + 1);
  }, [i, deck.length, onAfterLast, setIndex]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, onClose]);

  useEffect(() => setStatus(`Card ${i + 1} of ${deck.length}: ${titleOf(card)}`), [i, deck.length, card]);

  const start = useRef<{ x: number; y: number } | null>(null);
  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY };
  };
  const up = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) (dx < 0 ? next : prev)();
  };

  const share = async () => {
    if (!file) {
      setStatus('Getting the image ready. Tap again in a moment.');
      return;
    }
    const r = await shareOrDownload(file);
    if (r === 'downloaded') setStatus('Image saved to your downloads.');
  };

  return (
    <div className="overflow-x-clip" onPointerDown={down} onPointerUp={up} onPointerCancel={() => (start.current = null)}>
      <div key={card.id} className="slide-in" style={{ ['--from' as string]: `${dir * 24}px` }}>
        <CardView
          card={card}
          index={i}
          total={deck.length}
          heading={heading}
          sample={session.sample}
          onPrev={prev}
          onNext={next}
          onClose={onClose}
          onShare={share}
          shareBusy={!file}
          prevLabel={i === 0 ? 'Back to your trips' : 'Previous card'}
          nextLabel={i === deck.length - 1 ? 'Continue to sharing' : 'Next card'}
          isLast={i === deck.length - 1}
        />
      </div>
      <LiveRegion message={status} />
    </div>
  );
}
