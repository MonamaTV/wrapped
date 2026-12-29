import type { CSSProperties, ReactNode } from 'react';
import { COLOURS, THEME, type CardModel, type Colour, type Tile } from '../lib/deck';
import { BigCount, DiamondSign, HoursChart, RingSign, RouteSign, StopSign, TollSign } from './Signs';
import { Icon } from './ui';

/** Border colour of each card: the white one is a speed-limit sign with a red rim. */
const BORDER: Record<Colour, string> = {
  blue: '#FFFFFF',
  green: '#FFFFFF',
  white: COLOURS.red,
  tar: '#FFFFFF',
  yellow: COLOURS.text,
  brown: '#FFFFFF',
  red: '#FFFFFF',
  sky: COLOURS.text,
};

export interface CardViewProps {
  card: CardModel;
  index: number;
  total: number;
  heading: string;
  sample: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onShare: () => void;
  shareBusy: boolean;
  prevLabel: string;
  nextLabel: string;
  isLast: boolean;
}

export function CardView(p: CardViewProps) {
  const { card } = p;
  const theme = THEME[card.colour];
  const fg = theme.fg;
  const style = { background: theme.bg, color: fg, ['--card-fg' as string]: fg } as CSSProperties;
  const outline = { borderColor: fg, color: fg } as CSSProperties;
  return (
    <section className="card" style={style} aria-roledescription="card" aria-label={`Card ${p.index + 1} of ${p.total}`}>
      <div className="card-frame" style={{ borderColor: BORDER[card.colour] }}>
        <div role="img" aria-label={`Card ${p.index + 1} of ${p.total}`} className="flex gap-[5px]">
          {Array.from({ length: p.total }, (_, i) => (
            <span key={i} className="h-[5px] flex-1 rounded-[3px]" style={{ background: fg, opacity: i <= p.index ? 1 : 0.32 }} />
          ))}
        </div>
        <div className="mt-1.5 flex h-11 shrink-0 items-center justify-between">
          <span className="flex items-center gap-2 pt-1 text-[18px] font-black">
            {p.heading}
            {p.sample && (
              <span className="rounded-md px-2 pt-[3px] pb-[1px] text-[13px] font-extrabold" style={{ background: fg, color: theme.bg }}>
                Sample
              </span>
            )}
          </span>
          <button type="button" aria-label="Close cards" onClick={p.onClose} className="-mr-1.5 flex h-11 w-11 cursor-pointer items-center justify-end border-0 bg-transparent p-0" style={{ color: fg }}>
            {Icon.close()}
          </button>
        </div>

        <div className="card-scroll">
          <CardContent card={card} fg={fg} />
        </div>

        <div className="card-foot flex shrink-0 gap-2.5">
          <button type="button" aria-label={p.prevLabel} onClick={p.onPrev} className="btn card-btn sq shrink-0 border-2 bg-transparent p-0" style={outline}>
            {Icon.back(24)}
          </button>
          <button
            type="button"
            onClick={p.onShare}
            aria-busy={p.shareBusy}
            className="btn card-btn min-w-0 flex-1 border-2 bg-transparent px-2 text-[17px] font-extrabold"
            style={outline}
          >
            {Icon.share()}
            {p.isLast ? 'Share my year' : 'Share this card'}
          </button>
          <button
            type="button"
            aria-label={p.nextLabel}
            onClick={p.onNext}
            className="btn card-btn sq shrink-0 border-0 p-0"
            style={{ background: fg, color: card.colour === 'white' ? '#FFFFFF' : theme.bg }}
          >
            {Icon.next(24)}
          </button>
        </div>
      </div>
    </section>
  );
}

function Rows({ rows, first = true }: { rows: Array<[string, string]>; first?: boolean }) {
  if (!rows.length) return null;
  return (
    <div className="card-row mt-3.5 shrink-0" style={{ borderTop: first ? '4px solid currentColor' : undefined, paddingTop: 12 }}>
      {rows.map(([l, v]) => (
        <div key={l} className="flex justify-between gap-3">
          <span>{l}</span>
          <span className="text-right whitespace-nowrap">{v}</span>
        </div>
      ))}
    </div>
  );
}

function Title({ children }: { children: ReactNode }) {
  return <h1 className="card-title shrink-0">{children}</h1>;
}

function Body({ children }: { children: ReactNode }) {
  return <p className="card-body mt-2 shrink-0">{children}</p>;
}

function CardContent({ card, fg }: { card: CardModel; fg: string }) {
  switch (card.kind) {
    case 'trips':
      return (
        <>
          <Title>{card.title}</Title>
          <div className="flex min-h-[90px] flex-1 flex-col justify-center">
            <BigCount value={card.value} unit={card.unit} colour={fg} label={card.alt} className="card-sign max-h-[260px]" />
          </div>
          <Rows rows={card.rows} />
        </>
      );
    case 'distance':
      return (
        <>
          <Title>
            {card.title[0]}
            <br />
            {card.title[1]}
          </Title>
          <Body>{card.body}</Body>
          <RouteSign comparison={card.comparison} label={card.alt} className="card-sign mt-2 min-h-[150px]" />
        </>
      );
    case 'time':
      return (
        <>
          <Title>{card.title}</Title>
          <RingSign value={card.value} unit={card.unit} label={card.alt} className="card-sign my-auto min-h-[140px] max-h-[310px] py-3" />
          <Body>{card.body}</Body>
        </>
      );
    case 'hours':
      return (
        <>
          <Title>{card.title}</Title>
          <Body>{card.body}</Body>
          <HoursChart hours={card.hours} highlight={card.highlight} label={card.alt} className="card-sign my-3 min-h-[120px]" />
          <Rows rows={card.rows} />
        </>
      );
    case 'late':
      return (
        <>
          <Title>{card.title}</Title>
          <DiamondSign value={card.value} under={card.under} label={card.alt} className="card-sign my-2 min-h-[150px]" />
          <Body>{card.body}</Body>
        </>
      );
    case 'places':
      return (
        <>
          <Title>{card.title}</Title>
          <ul className="my-auto list-none p-0 py-[clamp(4px,1.6cqh,12px)]" aria-label="Your regular stops">
            {card.items.map((i) => (
              <li key={i.name} className="flex items-center gap-3.5 border-t-4 py-[clamp(5px,1.8cqh,15px)]" style={{ borderColor: fg }}>
                {Icon.up(30)}
                <span className="min-w-0 flex-1 pt-1 text-[clamp(19px,min(7.2cqw,4.4cqh),28px)] leading-[1.2] font-extrabold [overflow-wrap:anywhere]">{i.name}</span>
                <span className="pt-1 text-[clamp(26px,min(9.2cqw,5.6cqh),36px)] leading-[1.1] font-black">{i.count}</span>
              </li>
            ))}
          </ul>
          <Body>{card.body}</Body>
        </>
      );
    case 'waiting':
      return (
        <>
          <Title>{card.title}</Title>
          <StopSign value={card.value} unit={card.unit} label={card.alt} className="card-sign my-2 min-h-[140px]" />
          <Body>{card.body}</Body>
          <Rows rows={card.rows} />
        </>
      );
    case 'spending':
      return (
        <>
          <Title>{card.title}</Title>
          <TollSign eyebrow={card.eyebrow} value={card.value} label={card.alt} className="card-sign my-2 min-h-[140px]" />
          <Body>{card.body}</Body>
          <Rows rows={card.rows} />
        </>
      );
    case 'summary':
      return (
        <>
          <p className="card-body m-0 shrink-0">{card.eyebrow}</p>
          <h1 className="mt-[clamp(2px,1cqh,8px)] mb-0 shrink-0 text-[clamp(28px,min(11.8cqw,7.4cqh),46px)] leading-[1.09] font-extrabold tracking-[-0.7px]">{card.title}</h1>
          <Body>{card.body}</Body>
          <Tiles tiles={card.tiles} />
        </>
      );
  }
}

/** Summary tiles in rows of two, as small road signs. */
export function Tiles({ tiles }: { tiles: Tile[] }) {
  const rows: Tile[][] = [];
  for (let i = 0; i < tiles.length; i += 2) rows.push(tiles.slice(i, i + 2));
  return (
    <div className="my-auto flex flex-col gap-2 py-[clamp(6px,1.6cqh,12px)]">
      {rows.map((row, r) => (
        <div key={r} className="flex h-[clamp(58px,12.4cqh,104px)] gap-2">
          {row.map((t) => {
            const th = THEME[t.colour];
            return (
              <div key={t.label} className="box-border min-w-0 rounded-xl p-1" style={{ flex: `${t.wide ? 3 : 2} 1 0`, background: th.bg, color: th.fg }}>
                <div className="box-border flex h-full flex-col justify-between gap-1 rounded-[9px] border-2 px-3 pt-3 pb-2" style={{ borderColor: th.fg }}>
                  <span className="text-[clamp(22px,min(8.7cqw,5.4cqh),34px)] leading-[1.06] font-black tracking-[-1px] whitespace-nowrap">{t.value}</span>
                  <span className="text-[clamp(13px,4.1cqw,16px)] leading-[1.2] font-bold">{t.label}</span>
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
