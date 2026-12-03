import { useMemo, useState } from 'react';
import { navigateTo, showLoginPrompt, showToast } from '@devvit/web/client';
import { enumerateSolutions, shortestPath, validShape, type Puzzle } from '../../shared/engine';
import { generateWith, WEEK } from '../../shared/generator';
import { LAKE_ADJ, LAKE_NOUN, type LakeResponse } from '../../shared/api';
import { call } from '../lib/api';
import { Board } from './Board';
import { Icon } from './Icon';

type Tool = 'ice' | 'rock' | 'snow' | 'start' | 'goal';
const SIZES = [
  { w: 6, h: 7, cfg: 2 },
  { w: 7, h: 8, cfg: 4 },
  { w: 7, h: 9, cfg: 5 },
] as const;
const TOOLS: { id: Tool; label: string }[] = [
  { id: 'rock', label: 'Rock' },
  { id: 'snow', label: 'Snow' },
  { id: 'ice', label: 'Ice' },
  { id: 'start', label: 'Stone' },
  { id: 'goal', label: 'Lantern' },
];
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]!;

function Swatch({ t }: { t: Tool }) {
  const f = { ice: 'var(--ice)', rock: 'var(--rock)', snow: '#fff', start: '#56626e', goal: 'var(--lantern)' }[t];
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      {t === 'start' || t === 'goal' ? <circle cx="9" cy="9" r="7" fill={f} stroke="#0f1b2d" strokeWidth="1.5" /> : <rect x="2" y="2" width="14" height="14" rx={t === 'snow' ? 7 : 4} fill={f} stroke="#0f1b2d" strokeWidth="1.5" />}
    </svg>
  );
}

function randomLake(si: number): Puzzle {
  const s = SIZES[si]!;
  return generateWith({ ...WEEK[s.cfg]!, w: s.w, h: s.h }, `forge:${Date.now()}:${Math.random()}`).puzzle;
}

export function Forge({ width, onBack, onTry, loggedIn }: { width: number; onBack: () => void; onTry: (p: Puzzle) => void; loggedIn: boolean }) {
  const [si, setSi] = useState(1);
  const [p, setP] = useState<Puzzle>(() => randomLake(1));
  const [tool, setTool] = useState<Tool>('rock');
  const [adj, setAdj] = useState<string>(() => pick(LAKE_ADJ));
  const [noun, setNoun] = useState<string>(() => pick(LAKE_NOUN));
  const [busy, setBusy] = useState(false);

  const check = useMemo(() => {
    if (!validShape(p)) return { ok: false, n: 0, msg: 'The stone and lantern need their own ice cells.' };
    const n = enumerateSolutions(p, 81).length;
    if (n === 0) return { ok: false, n, msg: `No route reaches the lantern in exactly ${p.k} slides.` };
    if (shortestPath(p) < 2) return { ok: false, n, msg: 'The lantern is one slide away. Hide it better.' };
    if (n < 3) return { ok: false, n, msg: `Only ${n} route${n === 1 ? '' : 's'}. A lake needs at least 3, so there's a choice to make.` };
    if (n > 80) return { ok: false, n, msg: 'Over 80 routes. Add rocks so the path matters.' };
    return { ok: true, n, msg: `${n} routes in exactly ${p.k} slides` };
  }, [p]);

  const paint = (i: number) => {
    const g = p.grid.split('');
    if (tool === 'start' || tool === 'goal') {
      if ((tool === 'start' ? p.goal : p.start) === i) return;
      g[i] = '.';
      setP({ ...p, grid: g.join(''), [tool]: i });
      return;
    }
    if (i === p.start || i === p.goal) return;
    const ch = tool === 'rock' ? '#' : tool === 'snow' ? '*' : '.';
    g[i] = g[i] === ch && tool !== 'ice' ? '.' : ch;
    setP({ ...p, grid: g.join('') });
  };

  const resize = (k: number) => {
    setSi(k);
    setP(randomLake(k));
  };

  const publish = async () => {
    if (!loggedIn) return showLoginPrompt();
    setBusy(true);
    const r = await call<LakeResponse>('lakes', { puzzle: p, adj, noun });
    setBusy(false);
    if (!r.ok) return showToast(r.error.message);
    showToast(`${adj} ${noun} is live`);
    navigateTo(r.data.url);
  };

  return (
    <div className="flex flex-col gap-4 w-full max-w-[560px] mx-auto">
      <div className="flex items-center gap-2">
        <button className="btn btn-icon btn-ghost" onClick={onBack} aria-label="Back">
          <Icon name="back" />
        </button>
        <div>
          <h2 className="display text-2xl font-semibold leading-none">Lake Forge</h2>
          <p className="dim text-[13px] mt-1">Build a lake. The solver checks it's fair before it goes live.</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Lake size" className="flex gap-1">
          {SIZES.map((s, k) => (
            <button key={k} role="tab" className="tab" aria-selected={si === k} onClick={() => resize(k)}>
              {s.w}×{s.h}
            </button>
          ))}
        </div>
        <button className="btn-link ml-auto" onClick={() => setP(randomLake(si))}>
          <Icon name="shuffle" size={18} /> New random lake
        </button>
      </div>

      <div className="flex justify-center">
        <Board puzzle={p} width={width} onCell={paint} title="Lake editor. Tap a cell to paint with the selected tool." />
      </div>

      <div role="radiogroup" aria-label="Paint tool" className="grid grid-cols-5 gap-1.5">
        {TOOLS.map((t) => (
          <button key={t.id} role="radio" aria-checked={tool === t.id} className="btn btn-ghost !px-0 !gap-1 !rounded-xl flex-col !min-h-[52px] text-[12px] min-w-0" style={tool === t.id ? { borderColor: 'var(--lantern)', background: 'rgb(255 182 72 / 0.12)' } : undefined} onClick={() => setTool(t.id)}>
            <Swatch t={t.id} /> {t.label}
          </button>
        ))}
      </div>

      <div className="panel p-3 flex items-center gap-3">
        <span className="font-bold">Slides</span>
        <button className="btn btn-icon btn-ghost" aria-label="Fewer slides" disabled={p.k <= 3} onClick={() => setP({ ...p, k: p.k - 1 })}>
          −
        </button>
        <span className="num text-2xl w-6 text-center" aria-live="polite">
          {p.k}
        </span>
        <button className="btn btn-icon btn-ghost" aria-label="More slides" disabled={p.k >= 8} onClick={() => setP({ ...p, k: p.k + 1 })}>
          +
        </button>
        <span className={`ml-auto text-[14px] text-right font-bold ${check.ok ? '' : 'dim'}`} style={{ color: check.ok ? 'var(--trail)' : undefined }} aria-live="polite">
          {check.ok && <Icon name="check" size={16} className="inline -mt-0.5 mr-1" />}
          {check.msg}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <select className="field flex-1" aria-label="Name, first word" value={adj} onChange={(e) => setAdj(e.target.value)}>
          {LAKE_ADJ.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select className="field flex-1" aria-label="Name, second word" value={noun} onChange={(e) => setNoun(e.target.value)}>
          {LAKE_NOUN.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <button className="btn btn-icon btn-ghost" aria-label="Shuffle name" onClick={() => { setAdj(pick(LAKE_ADJ)); setNoun(pick(LAKE_NOUN)); }}>
          <Icon name="shuffle" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 pb-4">
        <button className="btn btn-ghost" disabled={!check.ok} onClick={() => onTry(p)}>
          Test walk
        </button>
        <button className="btn btn-primary" disabled={!check.ok || busy} onClick={() => void publish()}>
          {busy ? <span className="spinner" /> : <Icon name="plus" />} Publish lake
        </button>
      </div>
    </div>
  );
}
