import { memo, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import type { Dir, Move, Puzzle } from '../../shared/engine';

const C = 100; // user units per cell
const PAD = 16;

export type Trail = { route: string; cells: number[]; count: number; kind: 'other' | 'mine' | 'untrodden' };

type Props = {
  puzzle: Puzzle;
  width: number;
  rests?: number[] | undefined;
  moves?: Move[] | undefined;
  onMove?: (dir: Dir) => void | undefined;
  onBadTap?: (cell: number) => void | undefined;
  onCell?: (cell: number) => void | undefined;
  trails?: Trail[] | undefined;
  bloom?: boolean | undefined;
  muted?: boolean | undefined;
  showStone?: boolean | undefined;
  wiggleKey?: number | undefined;
  title?: string | undefined;
  children?: ReactNode | undefined;
};

const hash = (i: number) => {
  let x = (i + 1) * 2654435761;
  x ^= x >>> 15;
  return (x >>> 0) % 997;
};
const cx = (p: Puzzle, i: number) => PAD + (i % p.w) * C + C / 2;
const cy = (p: Puzzle, i: number) => PAD + Math.floor(i / p.w) * C + C / 2;
const DIR_NAME: Record<Dir, string> = { U: 'up', D: 'down', L: 'left', R: 'right' };
const DIR_ROT: Record<Dir, number> = { U: -90, D: 90, L: 180, R: 0 };

const CRACKS = ['M18 30 L40 42 L46 64 M40 42 L62 36', 'M70 20 L58 44 L74 70', 'M24 72 L48 60 L80 66 M48 60 L52 40'];
const ROCK = 'M16 72 C10 52 24 26 48 24 C70 22 88 38 86 60 C86 76 72 84 50 84 C32 85 19 82 16 72Z';
const CAP = 'M27 42 C34 28 58 22 74 34 C66 39 59 35 52 40 C45 45 36 39 27 42Z';
const DRIFT = 'M8 78 C18 54 38 46 50 54 C60 44 84 52 92 78 Z';

function Tiles({ p, muted }: { p: Puzzle; muted: boolean | undefined }) {
  const out: ReactNode[] = [];
  for (let i = 0; i < p.grid.length; i++) {
    const t = p.grid[i];
    const x = PAD + (i % p.w) * C;
    const y = PAD + Math.floor(i / p.w) * C;
    const h = hash(i);
    if (t === '#') {
      const flip = h % 2 ? -1 : 1;
      out.push(
        <g key={i} transform={`translate(${x + C / 2} ${y + C / 2}) scale(${flip * (0.92 + (h % 7) / 60)} 1) translate(-50 -50)`}>
          <ellipse cx="52" cy="82" rx="36" ry="9" fill="#0b1626" opacity="0.35" />
          <path d={ROCK} fill="url(#rock)" stroke="#2f3944" strokeWidth="2" />
          <path d={CAP} fill={muted ? '#c9d3da' : 'var(--rock-cap)'} />
          <path d="M30 66 C40 74 60 76 76 66" stroke="#46515c" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.6" />
        </g>
      );
    } else if (t === '*') {
      out.push(
        <g key={i} transform={`translate(${x} ${y})`}>
          <path d={DRIFT} fill="url(#drift)" />
          <path d="M22 70 C32 60 44 58 50 62" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.8" />
          <circle cx="36" cy="64" r="2.4" fill="#fff" />
          <circle cx="66" cy="60" r="1.8" fill="#fff" />
          <circle cx="58" cy="70" r="1.4" fill="#fff" opacity="0.8" />
        </g>
      );
    } else if (h % 3 === 0) {
      out.push(<path key={i} d={CRACKS[h % CRACKS.length]} transform={`translate(${x} ${y})`} stroke="#fff" strokeWidth="1.4" fill="none" opacity="0.32" />);
    }
  }
  return <>{out}</>;
}

function Lantern({ p, lit }: { p: Puzzle; lit: boolean }) {
  const x = cx(p, p.goal);
  const y = cy(p, p.goal);
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      {lit && <circle className="lantern-glow" r="62" fill="url(#glow)" />}
      <ellipse cx="0" cy="26" rx="30" ry="9" fill="none" stroke="var(--lantern)" strokeWidth="2.5" opacity="0.7" />
      <ellipse cx="0" cy="28" rx="14" ry="4" fill="#0b1626" opacity="0.35" />
      <path d="M-11 -20 C-11 -34 11 -34 11 -20" stroke="#3b2a12" strokeWidth="3.5" fill="none" />
      <rect x="-15" y="-20" width="30" height="6" rx="3" fill="#3b2a12" />
      <rect x="-12" y="-14" width="24" height="32" rx="5" fill={lit ? 'var(--lantern-2)' : '#a98b5a'} stroke="#3b2a12" strokeWidth="3" />
      <path d="M0 -6 C6 0 5 8 0 11 C-5 8 -6 0 0 -6Z" fill={lit ? '#fff4dc' : '#d7c19b'} />
      <rect x="-15" y="18" width="30" height="6" rx="3" fill="#3b2a12" />
    </g>
  );
}

function Stone({ x, y, dur, wiggleKey }: { x: number; y: number; dur: number; wiggleKey: number | undefined }) {
  return (
    <g style={{ transform: `translate(${x}px, ${y}px)`, transition: `transform ${dur}ms cubic-bezier(0.25, 0.75, 0.35, 1)`, pointerEvents: "none" }} aria-hidden="true">
      <g key={wiggleKey} className={wiggleKey ? 'wiggle' : undefined}>
        <ellipse cx="4" cy="18" rx="30" ry="12" fill="#0b1626" opacity="0.4" />
        <circle r="29" fill="url(#granite)" stroke="#1d242c" strokeWidth="2.5" />
        <circle r="20" fill="none" stroke="#fff" strokeWidth="1.2" opacity="0.15" />
        <ellipse cx="-9" cy="-11" rx="10" ry="6" fill="#fff" opacity="0.45" transform="rotate(-30 -9 -11)" />
      </g>
    </g>
  );
}

export const Board = memo(function Board(props: Props) {
  const { puzzle: p, width, rests, moves, onMove, onBadTap, onCell, trails, bloom, muted, showStone = true, wiggleKey, title, children } = props;
  const uid = useId().replace(/:/g, '');
  const W = p.w * C + PAD * 2;
  const H = p.h * C + PAD * 2;
  const interactive = !!onMove || !!onCell;

  // Stone timing: proportional to the slide distance; undo snaps back quickly.
  const pos = rests?.[rests.length - 1] ?? p.start;
  const len = rests?.length ?? 1;
  const [track, setTrack] = useState({ pos, len, dur: 0 });
  let slideMs = track.dur;
  if (track.pos !== pos) {
    const d = Math.abs((pos % p.w) - (track.pos % p.w)) + Math.abs(Math.floor(pos / p.w) - Math.floor(track.pos / p.w));
    slideMs = len < track.len ? 180 : 90 + d * 70;
    setTrack({ pos, len, dur: slideMs });
  }

  const swipe = useRef<{ x: number; y: number; used: boolean } | null>(null);
  const onDown = (e: PointerEvent) => {
    swipe.current = { x: e.clientX, y: e.clientY, used: false };
  };
  const onUp = (e: PointerEvent) => {
    const s = swipe.current;
    if (!s || !onMove) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    s.used = true;
    const dir: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : dy > 0 ? 'D' : 'U';
    if (moves?.some((m) => m.dir === dir)) onMove(dir);
    else onBadTap?.(-1);
  };
  const tapCell = (i: number) => {
    if (onCell) return onCell(i);
    if (swipe.current?.used) return;
    const m = moves?.find((mv) => mv.path.includes(i));
    if (m) onMove?.(m.dir);
    else onBadTap?.(i);
  };

  const maxCount = Math.max(1, ...(trails ?? []).map((t) => t.count));
  const others = (trails ?? []).filter((t) => t.kind !== 'mine');
  const mine = trails?.find((t) => t.kind === 'mine');
  const stagger = others.length ? Math.min(0.12, 1.1 / others.length) : 0;
  const pts = (cells: number[], j: number) =>
    cells.map((c) => `${cx(p, c) + j},${cy(p, c) + j * 0.6}`).join(' ');

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width={width}
      height={(width * H) / W}
      role={interactive ? 'grid' : 'img'}
      aria-label={title ?? `Frozen lake, ${p.w} by ${p.h}`}
      style={{ display: 'block', touchAction: interactive ? 'none' : undefined, userSelect: 'none' }}
      onPointerDown={onMove ? onDown : undefined}
      onPointerUp={onMove ? onUp : undefined}
    >
      <defs>
        <linearGradient id={`ice${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={muted ? '#8fb0c0' : '#dcEEF5'} />
          <stop offset="0.55" stopColor={muted ? '#7fa2b4' : 'var(--ice)'} />
          <stop offset="1" stopColor={muted ? '#6a8ea2' : 'var(--ice-deep)'} />
        </linearGradient>
        <pattern id={`sheen${uid}`} width="160" height="160" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
          <rect width="160" height="22" fill="#fff" opacity="0.12" />
          <rect y="40" width="160" height="6" fill="#fff" opacity="0.1" />
        </pattern>
        <radialGradient id="granite" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#97a3ae" />
          <stop offset="0.6" stopColor="#56626e" />
          <stop offset="1" stopColor="#2c353e" />
        </radialGradient>
        <linearGradient id="rock" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#77838f" />
          <stop offset="1" stopColor="var(--rock)" />
        </linearGradient>
        <linearGradient id="drift" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d6e6ee" />
        </linearGradient>
        <radialGradient id="glow">
          <stop offset="0" stopColor="#ffcf7a" stopOpacity="0.85" />
          <stop offset="0.5" stopColor="#ffb648" stopOpacity="0.3" />
          <stop offset="1" stopColor="#ffb648" stopOpacity="0" />
        </radialGradient>
        <filter id={`amberGlow${uid}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Lake */}
      <rect x="4" y="4" width={W - 8} height={H - 8} rx="34" fill="#0b1626" opacity="0.5" />
      <rect x={PAD - 6} y={PAD - 6} width={p.w * C + 12} height={p.h * C + 12} rx="28" fill={`url(#ice${uid})`} stroke="#ffffff" strokeOpacity="0.5" strokeWidth="2" />
      <rect x={PAD - 6} y={PAD - 6} width={p.w * C + 12} height={p.h * C + 12} rx="28" fill={`url(#sheen${uid})`} />
      <g stroke="#0f1b2d" strokeOpacity="0.07" strokeWidth="2">
        {Array.from({ length: p.w - 1 }, (_, i) => (
          <line key={`v${i}`} x1={PAD + (i + 1) * C} y1={PAD + 8} x2={PAD + (i + 1) * C} y2={PAD + p.h * C - 8} />
        ))}
        {Array.from({ length: p.h - 1 }, (_, i) => (
          <line key={`h${i}`} x1={PAD + 8} y1={PAD + (i + 1) * C} x2={PAD + p.w * C - 8} y2={PAD + (i + 1) * C} />
        ))}
      </g>
      <Tiles p={p} muted={muted} />

      {/* Start mark */}
      <circle cx={cx(p, p.start)} cy={cy(p, p.start)} r="34" fill="none" stroke="#0f1b2d" strokeOpacity="0.28" strokeWidth="3" strokeDasharray="6 8" />

      {/* Community trails */}
      {others.map((t, i) => {
        const w = Math.min(30, 6 + 9 * Math.log2(t.count + 1));
        const j = ((hash(t.route.length * 31 + t.route.charCodeAt(0) * 7 + t.route.charCodeAt(t.route.length - 1)) % 13) - 6) * 1.2;
        const untrod = t.kind === 'untrodden';
        return (
          <polyline
            key={t.route}
            points={pts(t.cells, j)}
            pathLength={1}
            fill="none"
            stroke={untrod ? '#ffffff' : 'var(--trail)'}
            strokeOpacity={untrod ? 0.55 : 0.35 + 0.45 * (t.count / maxCount)}
            strokeWidth={untrod ? 4 : w}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={untrod ? '0.012 0.02' : undefined}
            className={bloom && !untrod ? 'draw' : undefined}
            style={bloom && !untrod ? ({ ['--delay' as string]: `${i * stagger}s`, ['--dur' as string]: '0.7s' }) : undefined}
          />
        );
      })}
      {mine && (
        <g filter={`url(#amberGlow${uid})`}>
          <polyline
            points={pts(mine.cells, 0)}
            pathLength={1}
            fill="none"
            stroke="var(--lantern)"
            strokeWidth={Math.min(30, 8 + 9 * Math.log2(mine.count + 1))}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={bloom ? 'draw' : undefined}
            style={bloom ? ({ ['--delay' as string]: `${others.length * stagger + 0.25}s`, ['--dur' as string]: '0.9s' }) : undefined}
          />
          <polyline points={pts(mine.cells, 0)} fill="none" stroke="#fff6e5" strokeWidth="2.5" strokeDasharray="10 12" strokeLinecap="round" opacity={bloom ? 0 : 0.9} className={bloom ? 'enter' : undefined} style={bloom ? ({ ['--delay' as string]: `${others.length * stagger + 1.1}s`, opacity: 0.9 }) : undefined} />
        </g>
      )}

      {/* Your current route: scratch marks on the ice */}
      {rests && rests.length > 1 && (
        <g stroke="var(--lantern)" strokeWidth="7" strokeLinecap="round" fill="none" opacity="0.85">
          {rests.slice(1).map((r, i) => {
            const a = rests[i]!;
            const last = i === rests.length - 2;
            return (
              <line
                key={`${i}-${a}-${r}`}
                x1={cx(p, a)}
                y1={cy(p, a)}
                x2={cx(p, r)}
                y2={cy(p, r)}
                pathLength={1}
                className={last && slideMs ? 'draw' : undefined}
                style={last && slideMs ? ({ ['--dur' as string]: `${slideMs}ms` }) : undefined}
              />
            );
          })}
          {rests.slice(1, -1).map((r) => (
            <circle key={`rest${r}`} cx={cx(p, r)} cy={cy(p, r)} r="9" fill="var(--lantern)" stroke="none" />
          ))}
        </g>
      )}

      <Lantern p={p} lit={!muted || !!mine} />

      {/* Tap targets for the whole ray, so a near-miss still slides */}
      {interactive &&
        Array.from({ length: p.grid.length }, (_, i) => (
          <rect key={`hit${i}`} x={PAD + (i % p.w) * C} y={PAD + Math.floor(i / p.w) * C} width={C} height={C} fill="transparent" onClick={() => tapCell(i)} aria-hidden="true" />
        ))}

      {/* Markers: where the stone can land */}
      {moves?.map((m) => {
        const x = cx(p, m.to);
        const y = cy(p, m.to);
        const col = (m.to % p.w) + 1;
        const row = Math.floor(m.to / p.w) + 1;
        return (
          <g
            key={`${m.dir}${m.to}`}
            className="marker"
            role="button"
            tabIndex={0}
            aria-label={`Slide ${DIR_NAME[m.dir]} to row ${row}, column ${col}`}
            onClick={(e) => {
              e.stopPropagation();
              if (!swipe.current?.used) onMove?.(m.dir);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onMove?.(m.dir);
              }
            }}
            style={{ cursor: 'pointer', outline: 'none' }}
          >
            <circle cx={x} cy={y} r="56" fill="transparent" />
            <circle className="marker-focus" cx={x} cy={y} r="42" fill="none" stroke="var(--lantern)" strokeWidth="5" />
            <circle className="marker-ring" cx={x} cy={y} r="30" fill="rgb(255 255 255 / 0.35)" stroke="#fff" strokeWidth="5" />
            <path d="M-8 -11 L5 0 L-8 11" transform={`translate(${x} ${y}) rotate(${DIR_ROT[m.dir]})`} stroke="#0f1b2d" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      })}

      {showStone && !mine && <Stone x={cx(p, pos)} y={cy(p, pos)} dur={slideMs} wiggleKey={wiggleKey} />}

      {/* Ice spray when the stone stops */}
      {rests && rests.length > 1 && slideMs > 0 && (
        <g key={`spray${rests.length}`} className="spray" transform={`translate(${cx(p, pos)} ${cy(p, pos)})`} style={{ pointerEvents: 'none' }}>
          {[0, 1, 2, 3, 4, 5].map((k) => {
            const a = (k / 6) * Math.PI * 2 + 0.4;
            return <circle key={k} r={4 - (k % 2)} fill="#fff" style={{ ['--dx' as string]: `${Math.cos(a) * 44}px`, ['--dy' as string]: `${Math.sin(a) * 30}px`, animationDelay: `${slideMs - 40}ms`, opacity: 0 }} />;
          })}
        </g>
      )}
      {children}
    </svg>
  );
});

export const boardAspect = (p: Puzzle) => (p.h * C + PAD * 2) / (p.w * C + PAD * 2);
