import { useMemo, useState } from 'react';
import { statsFor, type Session } from '../app/session';
import { km, MONTHS, num, plural } from '../lib/format';
import type { TripRecord } from '../lib/stats';
import { BackButton, Switch } from '../components/ui';

export function OverviewScreen({
  session,
  back,
  replay,
  setKeep,
  onDelete,
  keepStatus,
}: {
  session: Session;
  back: () => void;
  replay: () => void;
  setKeep: (v: boolean) => void;
  onDelete: () => void;
  keepStatus: string;
}) {
  const s = useMemo(() => statsFor(session), [session]);
  const busiest = s.months.indexOf(Math.max(...s.months));
  const [month, setMonth] = useState(busiest < 0 ? 0 : busiest);
  const max = Math.max(1, ...s.months);
  const name = (id?: string) => (id ? session.names[id]?.trim() || undefined : undefined);
  const when = (r: TripRecord) => `${r.local.day} ${MONTHS[r.local.month - 1]}`;
  const route = (r: TripRecord) => {
    const a = name(r.from);
    const b = name(r.to);
    if (a && b && a !== b) return `${a} to ${b}, ${when(r)}`;
    if (b) return `To ${b}, ${when(r)}`;
    if (a) return `From ${a}, ${when(r)}`;
    return when(r);
  };
  const records: Array<[string, string, string]> = [];
  if (s.records.longest) records.push(['Longest ride', route(s.records.longest), `${km(s.records.longest.value)} km`]);
  if (s.records.shortest && s.trips > 1) records.push(['Shortest ride', route(s.records.shortest), `${km(s.records.shortest.value)} km`]);
  if (s.records.slowest && s.trips > 1) records.push(['Slowest ride', route(s.records.slowest), `${num(Math.round(s.records.slowest.value))} km/h`]);
  if (s.records.longestWait) {
    const at = name(s.records.longestWait.from);
    records.push(['Longest wait', `${at ? at + ', ' : ''}${when(s.records.longestWait)}`, `${num(Math.round(s.records.longestWait.value / 60))} min`]);
  }
  const ratings = session.data.ratings;

  return (
    <main className="screen">
      <BackButton onClick={back} label="Back to your cards" />
      <div className="flex items-end justify-between gap-3">
        <h1 className="h1">{session.year} in rides</h1>
        <span className="pb-0.5 text-[16px] leading-6 whitespace-nowrap text-grey">
          {num(s.trips)} {plural(s.trips, 'trip')}
        </span>
      </div>
      {session.sample && <p className="mt-2 mb-0 text-[15px] font-bold text-grey">Sample year with invented trips.</p>}

      <div className="mt-[18px] rounded-[14px] bg-mist px-3.5 pt-4 pb-3">
        <div className="text-[17px] leading-[23px] font-bold" aria-live="polite">
          {MONTHS[month]}, {s.months[month]} {plural(s.months[month]!, 'trip')}
        </div>
        <div role="group" aria-label="Trips per month" className="mt-2 flex h-[clamp(110px,20dvh,150px)] items-end gap-[3px]">
          {s.months.map((n, m) => (
            <button
              key={m}
              type="button"
              aria-label={`${MONTHS[m]}, ${n} ${plural(n, 'trip')}`}
              aria-pressed={m === month}
              onClick={() => setMonth(m)}
              className="focus-ink flex h-full min-w-0 flex-1 cursor-pointer flex-col items-center justify-end gap-[5px] border-0 bg-transparent p-0 font-[inherit]"
            >
              <span className="block w-[min(18px,100%)] rounded-t-[3px]" style={{ height: `calc((100% - 23px) * ${n / max})`, minHeight: n ? 3 : 0, background: m === month ? '#0B4DA2' : '#8FA3B3' }} />
              <span aria-hidden="true" className="text-[14px] leading-[18px] font-bold text-ink">
                {MONTHS[m]![0]}
              </span>
            </button>
          ))}
        </div>
      </div>

      <h2 className="mt-6 mb-2 text-[21px] leading-[27px] font-extrabold">Records</h2>
      {records.map(([t, sub, v]) => (
        <div key={t} className="flex items-center justify-between gap-3 border-t border-line py-3">
          <div className="min-w-0">
            <strong className="block text-[17px] leading-[23px] font-bold">{t}</strong>
            <span className="block text-[15px] leading-[21px] text-grey [overflow-wrap:anywhere]">{sub}</span>
          </div>
          <strong className="text-[20px] leading-[26px] font-extrabold whitespace-nowrap">{v}</strong>
        </div>
      ))}
      {ratings && (
        <div className="flex items-center justify-between gap-3 border-t border-line py-3">
          <div className="min-w-0">
            <strong className="block text-[17px] leading-[23px] font-bold">Rating from drivers</strong>
            <span className="block text-[15px] leading-[21px] text-grey">
              All years, {num(ratings.count)} {plural(ratings.count, 'rating')}
            </span>
          </div>
          <strong className="text-[20px] leading-[26px] font-extrabold whitespace-nowrap">{ratings.average.toFixed(2)}</strong>
        </div>
      )}

      {!session.sample && (
        <div className="mt-2 flex items-center gap-4 border-t border-line pt-3">
          <div className="flex-1">
            <label htmlFor="keep" className="block text-[17px] leading-[23px] font-bold">
              Keep my trips on this phone
            </label>
            <span className="block text-[15px] leading-[21px] text-grey" role="status">
              {keepStatus || 'Off: they’re gone when you close this tab.'}
            </span>
          </div>
          <Switch id="keep" checked={session.kept} onChange={setKeep} label="Keep my trips on this phone" />
        </div>
      )}

      <div className="mt-auto flex flex-col gap-1.5 pt-5">
        <button type="button" className="btn btn-primary" onClick={replay}>
          Watch my cards again
        </button>
        <button type="button" className="btn btn-link" onClick={onDelete}>
          {session.sample ? 'Leave the sample' : 'Delete my data from this phone'}
        </button>
      </div>
    </main>
  );
}
