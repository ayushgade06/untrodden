import { useEffect, useState } from 'react';
import type { ArchiveDay, ArchiveResponse, LeaderboardResponse } from '../../shared/api';
import type { Puzzle } from '../../shared/engine';
import { prettyDate } from '../../shared/calendar';
import { call } from '../lib/api';
import { Board, type Trail } from './Board';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

function Retry({ msg, onRetry }: { msg: string; onRetry: () => void }) {
  return (
    <button className="chip mx-auto my-6" onClick={onRetry}>
      <Icon name="restart" size={16} /> {msg} Tap to retry.
    </button>
  );
}

function Avatar({ src, name }: { src?: string | undefined; name: string }) {
  const [bad, setBad] = useState(false);
  if (src && !bad) return <img src={src} alt="" width={36} height={36} onError={() => setBad(true)} className="rounded-full" style={{ background: 'var(--dusk-2)', objectFit: 'cover' }} />;
  return (
    <span className="inline-flex items-center justify-center rounded-full display font-semibold" style={{ width: 36, height: 36, background: 'var(--dusk-2)', color: 'var(--ice)' }} aria-hidden="true">
      {name[0]?.toUpperCase()}
    </span>
  );
}

export function LeaderboardSheet({ onClose }: { onClose: () => void }) {
  const [range, setRange] = useState<'week' | 'all'>('week');
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    void call<LeaderboardResponse>(`leaderboard?range=${range}`).then((r) => {
      if (!live) return;
      if (r.ok) setData(r.data);
      else setErr(r.error.message);
    });
    return () => {
      live = false;
    };
  }, [range, tick]);
  return (
    <Sheet
      title="Trail Points"
      onClose={onClose}
      footer={
        data?.me ? (
          <div className="panel flex items-center gap-3 px-4 py-3">
            <span className="num text-lg w-8">#{data.me.rank}</span>
            <span className="font-bold flex-1">You</span>
            <span className="num">{data.me.points}</span>
          </div>
        ) : undefined
      }
    >
      <div role="tablist" className="flex gap-1 mb-3">
        <button role="tab" className="tab" aria-selected={range === 'week'} onClick={() => { setRange('week'); setData(null); setErr(null); }}>
          This week
        </button>
        <button role="tab" className="tab" aria-selected={range === 'all'} onClick={() => { setRange('all'); setData(null); setErr(null); }}>
          All time
        </button>
      </div>
      <p className="dim text-[13px] mb-3">A unique route earns 100 points, a route shared by two earns 50, and so on. Points land when each lake closes at 00:00 UTC.</p>
      {err && <Retry msg={err} onRetry={() => { setErr(null); setTick((t) => t + 1); }} />}
      {!data && !err && (
        <ol className="flex flex-col gap-2" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="shimmer h-12 w-full" />
          ))}
        </ol>
      )}
      {data && data.rows.length === 0 && <p className="dim py-8 text-center">The first trails are still being cut. Points land when each lake closes at 00:00 UTC.</p>}
      {data && data.rows.length > 0 && (
        <ol className="flex flex-col">
          {data.rows.map((r) => (
            <li key={r.rank} className="flex items-center gap-3 py-2" style={{ borderBottom: '1px solid var(--line)' }}>
              <span className={`num w-7 text-right ${r.rank <= 3 ? 'amber' : 'dim'}`}>{r.rank}</span>
              <Avatar src={r.avatar} name={r.username} />
              <span className="flex-1 font-bold truncate">u/{r.username}</span>
              <span className="num">{r.points}</span>
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}

export function ArchiveSheet({ onClose, onPick }: { onClose: () => void; onPick: (d: ArchiveDay) => void }) {
  const [days, setDays] = useState<ArchiveDay[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    void call<ArchiveResponse>('archive').then((r) => (r.ok ? setDays(r.data.days) : setErr(r.error.message)));
  }, [tick]);
  return (
    <Sheet title="Past lakes" onClose={onClose}>
      <p className="dim text-[13px] mb-3">Replay any closed lake, unranked. Then see how many walked your route.</p>
      {err && <Retry msg={err} onRetry={() => { setErr(null); setTick((t) => t + 1); }} />}
      {!days && !err && <div className="shimmer h-24 w-full" />}
      {days && days.length === 0 && <p className="dim py-8 text-center">Lake #1 is today. Come back tomorrow for the archive.</p>}
      <ul className="flex flex-col gap-2">
        {days?.map((d) => (
          <li key={d.scope}>
            <button className="panel focusable w-full flex items-center gap-3 p-3 text-left cursor-pointer" onClick={() => onPick(d)}>
              <span style={{ width: 56, flex: 'none' }}>
                <Board puzzle={d.puzzle} width={56} showStone={false} />
              </span>
              <span className="flex-1 min-w-0">
                <span className="display font-semibold">
                  #{d.n} · {prettyDate(d.date)}
                </span>
                <span className="block dim text-[13px]">
                  {d.label} · {d.puzzle.k} slides · {d.travellers} travellers · {d.discovered}/{d.total} found
                </span>
                {d.mine && <span className="block text-[13px] amber">You: {d.mine.tier}, walked by {d.mine.footfall}</span>}
              </span>
              <Icon name="arrow" size={18} className="dim" />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

// Tiny hand-built lakes for the how-to cards.
const demo1: Puzzle = { v: 1, w: 5, h: 3, grid: '.....' + '....#' + '.....', start: 5, goal: 14, k: 2 };
const demo2: Puzzle = { v: 1, w: 5, h: 4, grid: '....#' + '.....' + '#....' + '.....', start: 0, goal: 15, k: 3 };
const demo3: Puzzle = { v: 1, w: 5, h: 4, grid: '.....' + '.#...' + '.....' + '...#.', start: 15, goal: 4, k: 3 };
const t3: Trail[] = [
  { route: 'a', cells: [15, 0, 4], count: 9, kind: 'other' },
  { route: 'b', cells: [15, 17, 2, 4], count: 3, kind: 'other' },
  { route: 'mine', cells: [15, 17, 2, 0, 4], count: 1, kind: 'mine' },
];

const CARDS = [
  { title: 'Stones glide', body: 'Tap a glowing ring (or swipe). Your stone slides until a rock, the edge or a snowdrift stops it.', board: <Board puzzle={demo1} width={220} rests={[5, 8]} /> },
  { title: 'Exactly K slides', body: 'Rest on the lantern in exactly the number of slides shown. You can never stop twice on the same spot.', board: <Board puzzle={demo2} width={220} rests={[0, 3, 18, 15]} /> },
  { title: 'Go where nobody goes', body: 'Lock in one route. The fewer travellers who share it, the higher you score. Together, find every route before midnight UTC.', board: <Board puzzle={demo3} width={220} trails={t3} showStone={false} /> },
];

export function HowToSheet({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const c = CARDS[i]!;
  const last = i === CARDS.length - 1;
  return (
    <Sheet
      title="How to play"
      onClose={onClose}
      footer={
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5 flex-1" aria-label={`Card ${i + 1} of ${CARDS.length}`}>
            {CARDS.map((_, k) => (
              <i key={k} style={{ width: k === i ? 18 : 6, height: 6, borderRadius: 6, background: k === i ? 'var(--lantern)' : 'var(--line-2)', transition: 'width .2s' }} />
            ))}
          </div>
          {i > 0 && (
            <button className="btn btn-ghost" onClick={() => setI(i - 1)}>
              Back
            </button>
          )}
          <button className="btn btn-primary" onClick={() => (last ? onClose() : setI(i + 1))}>
            {last ? 'Start sliding' : 'Next'}
          </button>
        </div>
      }
    >
      <div key={i} className="flex flex-col items-center text-center gap-3 enter py-2">
        <div className="panel p-3">{c.board}</div>
        <h3 className="display text-2xl font-semibold">{c.title}</h3>
        <p className="dim max-w-[34ch]">{c.body}</p>
      </div>
    </Sheet>
  );
}
