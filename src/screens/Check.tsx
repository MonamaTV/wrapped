import { useMemo } from 'react';
import { CONFIG } from '../lib/config';
import { num } from '../lib/format';
import { statsFor, type Session } from '../app/session';
import { BackButton, InfoRow } from '../components/ui';

export function CheckScreen({
  session,
  back,
  setYear,
  setName,
  start,
}: {
  session: Session;
  back: () => void;
  setYear: (y: number) => void;
  setName: (id: string, name: string) => void;
  start: () => void;
}) {
  const cur = session.checks.find((c) => c.year === session.year) ?? session.checks[0]!;
  const stats = useMemo(() => statsFor(session), [session]);
  const cancelled = cur.youCancelled + cur.driverCancelled + cur.cancelledOther;
  const w = session.data.warnings;
  const years = [...session.checks].sort((a, b) => a.year - b.year);
  return (
    <main className="screen">
      <BackButton onClick={back} />
      <h1 className="h1">Found your trips</h1>
      <div role="group" aria-label="Year" className="mt-5 flex flex-wrap gap-2">
        {years.map((c) => {
          const on = c.year === session.year;
          return (
            <button
              key={c.year}
              type="button"
              aria-pressed={on}
              onClick={() => setYear(c.year)}
              className="focus-ink h-12 min-w-[84px] flex-1 cursor-pointer rounded-[10px] border-2 border-blue font-[inherit] text-[18px] font-extrabold"
              style={{ background: on ? '#0B4DA2' : '#FFFFFF', color: on ? '#FFFFFF' : '#0B4DA2' }}
            >
              {c.year}
            </button>
          );
        })}
      </div>
      <div className="mt-5">
        <InfoRow label="Completed trips" value={num(cur.rides)} />
        <InfoRow label="You cancelled" value={num(cancelled)} />
        {cur.noDriver > 0 && <InfoRow label="No driver found" value={num(cur.noDriver)} />}
        {cur.deliveries > 0 && <InfoRow label="Parcels (Uber Connect)" value={`${num(cur.deliveries)}, left out`} />}
        {cur.eats > 0 && <InfoRow label="Uber Eats orders" value={`${num(cur.eats)}, left out`} />}
        <InfoRow label="Fares" value={session.data.hasFares ? `Found, in ${session.data.currencies.join(', ')}` : 'Not in this file'} />
      </div>
      {(w.badRows > 0 || w.timezoneAssumed || stats.excluded.duration + stats.excluded.speed > 0) && (
        <p className="mt-2 mb-0 text-[14px] leading-5 text-grey">
          {w.badRows > 0 && `${num(w.badRows)} ${w.badRows === 1 ? 'row' : 'rows'} couldn’t be read and were skipped. `}
          {stats.excluded.duration + stats.excluded.speed > 0 &&
            `${num(stats.excluded.duration + stats.excluded.speed)} trips with impossible times or speeds are left out of averages. `}
          {w.timezoneAssumed && 'The file has no time zone, so times use this phone’s.'}
        </p>
      )}

      {cur.rides > 0 && stats.places.length > 0 && (
        <>
          <h2 className="mt-3.5 mb-1 text-[21px] leading-[27px] font-extrabold">Name your regular stops</h2>
          <p className="mt-0 mb-3.5 text-[15px] leading-[21px] text-grey">Your cards show these names, never the address.</p>
          <div className="flex flex-col gap-2.5">
            {stats.places.map((p) => (
              <div key={p.id} className="flex items-center gap-3">
                <label htmlFor={`stop-${p.id}`} className="min-w-0 flex-1 text-[15px] leading-5 text-grey [overflow-wrap:anywhere]">
                  {p.label}
                  <span className="sr-only">, {p.count} drop-offs</span>
                </label>
                <input
                  id={`stop-${p.id}`}
                  value={session.names[p.id] ?? ''}
                  maxLength={24}
                  autoComplete="off"
                  placeholder="Name it"
                  onChange={(e) => setName(p.id, e.target.value)}
                  className="focus-ink box-border h-[46px] w-[min(150px,42vw)] shrink-0 rounded-[10px] border-2 border-[#7C8791] px-3 pt-[3px] font-[inherit] text-[17px] font-bold text-ink placeholder:font-semibold placeholder:text-grey"
                />
              </div>
            ))}
          </div>
        </>
      )}
      {cur.rides > 0 && stats.places.length === 0 && (
        <p className="mt-4 text-[15px] leading-[21px] text-grey">No regular stops this year. A place needs {CONFIG.minPlaceVisits} drop-offs to count.</p>
      )}

      <div className="mt-auto flex flex-col pt-6">
        {cur.rides === 0 && <p className="mt-0 mb-3 text-center text-[15px] text-grey">No completed rides in {cur.year}. Pick another year.</p>}
        <button type="button" className="btn btn-primary" disabled={cur.rides === 0} onClick={start}>
          <span>Make my {cur.year} cards</span>
        </button>
      </div>
    </main>
  );
}
