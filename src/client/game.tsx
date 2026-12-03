import '@fontsource-variable/fraunces';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import './theme.css';

import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { connectRealtime, context, navigateTo, navigateToPost, showLoginPrompt, showToast } from '@devvit/web/client';
import { legalMoves, routeCells, type Dir, type Puzzle } from '../shared/engine';
import { prettyDate } from '../shared/calendar';
import { tierFor } from '../shared/scoring';
import type { ArchiveDay, FlairResponse, LiveMsg, LockResponse, Me, PeekResponse, Results, ShareResponse, StateResponse } from '../shared/api';
import { call, store } from './lib/api';
import { Board, boardAspect, type Trail } from './components/Board';
import { Icon } from './components/Icon';
import { ResultCard, type Busy } from './components/ResultCard';
import { ArchiveSheet, HowToSheet, LeaderboardSheet } from './components/Panels';
import { Forge } from './components/Forge';
import { Sheet } from './components/Sheet';
import { Snow } from './components/Snow';

type Mode = { kind: 'live' } | { kind: 'archive'; day: ArchiveDay } | { kind: 'test'; puzzle: Puzzle };
type Screen = 'play' | 'result' | 'forge';
type SheetName = null | 'lock' | 'help' | 'leaderboard' | 'archive';
type View = { results: Results; kind: 'live' | 'peek'; bloom: boolean };

function useViewport() {
  const [v, setV] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setV({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return v;
}

const sub = context.subredditName ?? 'UntroddenGame';
const DIRKEY: Record<string, Dir> = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R' };
const WORD: Record<Dir, string> = { U: 'up', D: 'down', L: 'left', R: 'right' };

function toTrails(p: Puzzle, r: Results): Trail[] {
  const out: Trail[] = [];
  for (const x of [...r.routes].sort((a, b) => b.count - a.count)) {
    if (x.route === r.mine?.route) continue;
    out.push({ route: x.route, cells: routeCells(p, x.route), count: x.count, kind: 'other' });
  }
  for (const u of r.untrodden ?? []) if (u !== r.mine?.route) out.push({ route: u, cells: routeCells(p, u), count: 0, kind: 'untrodden' });
  if (r.mine) out.push({ route: r.mine.route, cells: routeCells(p, r.mine.route), count: Math.max(1, r.mine.footfall), kind: 'mine' });
  return out;
}

function Wordmark() {
  return (
    <span className="display text-[19px] font-semibold tracking-tight inline-flex items-center gap-1.5">
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="6.5" fill="none" stroke="var(--lantern)" strokeWidth="1.6" />
        <circle cx="8" cy="8" r="2.4" fill="var(--lantern)" />
      </svg>
      Untrodden
    </span>
  );
}

export function App() {
  const vp = useViewport();
  const [state, setState] = useState<StateResponse | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: 'live' });
  const [screen, setScreen] = useState<Screen>('play');
  const [sheet, setSheet] = useState<SheetName>(null);
  const [rests, setRests] = useState<number[]>([]);
  const [route, setRoute] = useState('');
  const [hint, setHint] = useState<{ text: string; undo?: boolean } | null>(null);
  const [wiggle, setWiggle] = useState(0);
  const [locking, setLocking] = useState(false);
  const [view, setView] = useState<View | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const [firstHint, setFirstHint] = useState(() => !store.get('ut:seen-hint'));
  const lockTimer = useRef<number | undefined>(undefined);

  const puzzle: Puzzle | null = mode.kind === 'archive' ? mode.day.puzzle : mode.kind === 'test' ? mode.puzzle : (state?.puzzle ?? null);
  const scope = state?.meta.scope ?? '';
  const pendingKey = `ut:pending:${scope}`;

  const apply = useCallback((r: Awaited<ReturnType<typeof call<StateResponse>>>) => {
    if (!r.ok) return setLoadErr(r.error.message);
    const s = r.data;
    setState(s);
    setMe(s.me);
    setRests([s.puzzle.start]);
    if (s.results?.mine) {
      setView({ results: s.results, kind: 'live', bloom: true });
      setScreen('result');
      return;
    }
    // Resume a lock that was interrupted by the login prompt.
    const pending = store.get(`ut:pending:${s.meta.scope}`);
    if (pending && s.me.loggedIn && !s.meta.closed) {
      setRests(routeCells(s.puzzle, pending));
      setRoute(pending);
      setSheet('lock');
    }
  }, []);

  useEffect(() => {
    void call<StateResponse>('state').then(apply);
  }, [apply]);
  const retry = () => {
    setLoadErr(null);
    void call<StateResponse>('state').then(apply);
  };

  // Live counters on the result screen.
  useEffect(() => {
    if (screen !== 'result' || view?.kind !== 'live' || !scope || state?.meta.closed) return;
    const conn = connectRealtime<LiveMsg>({
      channel: `pz_${scope}`,
      onMessage: (m) =>
        setView((v) => {
          if (!v) return v;
          const routes = v.results.routes.some((x) => x.route === m.route) ? v.results.routes.map((x) => (x.route === m.route ? { ...x, count: m.count } : x)) : [...v.results.routes, { route: m.route, count: m.count }];
          const mine = v.results.mine && { ...v.results.mine, ...(m.route === v.results.mine.route ? { footfall: m.count } : {}) };
          if (mine) mine.tier = tierFor(mine.footfall, m.travellers);
          return { ...v, bloom: false, results: { ...v.results, routes, travellers: m.travellers, discovered: m.discovered, ...(mine ? { mine } : {}) } };
        }),
    });
    return () => void conn.disconnect();
  }, [screen, view?.kind, scope, state?.meta.closed]);

  const moves = useMemo(() => (puzzle && rests.length ? legalMoves(puzzle, rests) : []), [puzzle, rests]);
  const pos = rests[rests.length - 1];
  const solved = !!puzzle && pos === puzzle.goal && route.length === puzzle.k;

  const restart = useCallback(() => {
    if (!puzzle) return;
    setRests([puzzle.start]);
    setRoute('');
    setHint(null);
    window.clearTimeout(lockTimer.current);
  }, [puzzle]);

  const undo = useCallback(() => {
    if (rests.length <= 1) return;
    setRests((r) => r.slice(0, -1));
    setRoute((r) => r.slice(0, -1));
    setHint(null);
    window.clearTimeout(lockTimer.current);
  }, [rests.length]);

  const move = useCallback(
    (dir: Dir) => {
      if (!puzzle) return;
      const m = moves.find((x) => x.dir === dir);
      if (!m) {
        setWiggle((w) => w + 1);
        return;
      }
      if (firstHint) {
        setFirstHint(false);
        store.set('ut:seen-hint', '1');
      }
      const nextRoute = route + dir;
      const nextRests = [...rests, m.to];
      setRests(nextRests);
      setRoute(nextRoute);
      setHint(null);
      const n = nextRoute.length;
      const dist = m.path.length;
      setAnnounce(`Slid ${WORD[dir]} ${dist} cell${dist === 1 ? '' : 's'}. ${n} of ${puzzle.k} slides.`);
      const after = 90 + dist * 70 + 160;
      if (m.to === puzzle.goal) {
        if (n === puzzle.k) {
          lockTimer.current = window.setTimeout(() => setSheet('lock'), after + 250);
          setAnnounce(`You reached the lantern in exactly ${puzzle.k} slides.`);
        } else setHint({ text: `Arrived in ${n}. The lantern wants exactly ${puzzle.k}.`, undo: true });
      } else if (n === puzzle.k) {
        setHint({ text: `That's all ${puzzle.k} slides. Undo and try another way.`, undo: true });
      } else if (legalMoves(puzzle, nextRests).length === 0) {
        setHint({ text: "Stuck: every way out stops somewhere you've rested.", undo: true });
      }
    },
    [puzzle, moves, route, rests, firstHint]
  );

  const badTap = useCallback(
    (cell: number) => {
      if (!puzzle || solved) return;
      setWiggle((w) => w + 1);
      if (cell >= 0 && puzzle.grid[cell] === '#') setHint({ text: 'Rocks stop the stone. Tap a glowing ring.' });
      else if (cell >= 0 && rests.includes(cell)) setHint({ text: "You've already rested here. No resting twice." });
      else setHint({ text: 'Stones glide in straight lines until something stops them. Tap a glowing ring.' });
    },
    [puzzle, rests, solved]
  );

  // Keyboard: arrows slide, Backspace undoes, Enter locks.
  useEffect(() => {
    if (screen !== 'play' || sheet) return;
    const k = (e: KeyboardEvent) => {
      const d = DIRKEY[e.key];
      if (d) {
        e.preventDefault();
        move(d);
      } else if (e.key === 'Backspace' || e.key === 'z') undo();
      else if (e.key === 'Enter' && solved) setSheet('lock');
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [screen, sheet, move, undo, solved]);

  const peek = async (sc: string) => {
    setLocking(true);
    const r = await call<PeekResponse>('peek', { scope: sc, route });
    setLocking(false);
    setSheet(null);
    if (!r.ok) return showToast(r.error.message);
    setView({ results: r.data.results, kind: 'peek', bloom: true });
    setScreen('result');
  };

  const lockIn = async () => {
    if (!state || !puzzle) return;
    if (mode.kind === 'test') {
      setSheet(null);
      showToast('Test walk complete. This lake works.');
      setMode({ kind: 'live' });
      setScreen('forge');
      return;
    }
    if (mode.kind === 'archive') return peek(mode.day.scope);
    if (state.meta.closed) return peek(state.meta.scope);
    if (!me?.loggedIn) {
      store.set(pendingKey, route);
      showLoginPrompt();
      return;
    }
    setLocking(true);
    const r = await call<LockResponse>('lock', { route });
    setLocking(false);
    if (!r.ok) {
      if (r.error.code === 'CLOSED') {
        setSheet(null);
        showToast('This lake just froze over. Here is how your trail would have scored.');
        setState({ ...state, meta: { ...state.meta, closed: true } });
        return peek(state.meta.scope);
      }
      if (r.error.code === 'UNAUTH') {
        store.set(pendingKey, route);
        showLoginPrompt();
        return;
      }
      return showToast(r.error.message);
    }
    store.set(pendingKey, null);
    if (r.status === 409) showToast('You already locked a trail today. Here it is.');
    setMe(r.data.me);
    setView({ results: r.data.results, kind: 'live', bloom: true });
    setSheet(null);
    setScreen('result');
  };

  const share = async () => {
    if (shareUrl) return navigateTo(shareUrl);
    setBusy('share');
    const r = await call<ShareResponse>('share', {});
    setBusy(null);
    if (!r.ok) return showToast(r.error.message);
    setShareUrl(r.data.url);
    showToast('Trail posted in the thread, spoiler-tagged.');
  };
  const flair = async () => {
    if (!me) return;
    setBusy('flair');
    const r = await call<FlairResponse>('flair', { on: !me.flair });
    setBusy(null);
    if (!r.ok) return showToast(r.error.message);
    setMe({ ...me, flair: !!r.data.flair });
    showToast(r.data.flair ? `You're now wearing "${r.data.flair}" in r/${sub}.` : 'Title removed.');
  };
  const join = async () => {
    if (!me) return;
    setBusy('join');
    const r = await call<{ ok: true }>('subscribe', {});
    setBusy(null);
    if (!r.ok) return showToast(r.error.message);
    setMe({ ...me, joined: true });
    showToast(`Joined r/${sub}. A new lake appears here every day.`);
  };

  const pickArchive = (day: ArchiveDay) => {
    setSheet(null);
    setMode({ kind: 'archive', day });
    setRests([day.puzzle.start]);
    setRoute('');
    setHint(null);
    setView(null);
    setScreen('play');
  };
  const backToLive = () => {
    if (!state) return;
    setMode({ kind: 'live' });
    setHint(null);
    if (state.results?.mine || view?.kind === 'live') {
      setScreen('result');
      if (state.results && (!view || view.kind !== 'live')) setView({ results: state.results, kind: 'live', bloom: false });
    } else {
      setRests([state.puzzle.start]);
      setRoute('');
      setScreen('play');
    }
  };
  const nav = (w: 'leaderboard' | 'archive' | 'forge') => (w === 'forge' ? setScreen('forge') : setSheet(w));

  // ---- Layout ----
  const wide = vp.w >= 760;
  const headerH = 118;
  const footerH = 84;
  const boardW = (() => {
    if (!puzzle) return 300;
    const maxW = wide ? Math.min(vp.w * 0.52, 520) : vp.w - 24;
    const maxH = wide ? vp.h - 48 : screen === 'result' ? Math.min(vp.h * 0.46, 440) : vp.h - headerH - footerH - 16;
    return Math.max(200, Math.min(maxW, maxH / boardAspect(puzzle)));
  })();

  if (loadErr) {
    return (
      <main className="sky h-full flex flex-col items-center justify-center gap-4 p-6 text-center">
        <Wordmark />
        <p className="dim max-w-[32ch]">{loadErr}</p>
        <button className="btn btn-ice" onClick={retry}>
          <Icon name="restart" /> Try again
        </button>
      </main>
    );
  }
  if (!state || !puzzle || !me) {
    return (
      <main className="sky h-full flex flex-col items-center justify-center gap-3" aria-busy="true">
        <Wordmark />
        <span className="spinner dim" />
      </main>
    );
  }

  const meta = state.meta;
  const archiveDay = mode.kind === 'archive' ? mode.day : null;
  const titleLine =
    mode.kind === 'test'
      ? 'Test walk · not counted'
      : archiveDay
        ? `Lake #${archiveDay.n} · ${prettyDate(archiveDay.date)} · replay`
        : meta.kind === 'daily'
          ? `#${meta.n} · ${prettyDate(meta.date!)} · ${meta.label}`
          : `${meta.name} · by u/${meta.author}`;
  const unranked = mode.kind !== 'live' || meta.closed;
  const trails = view && screen === 'result' ? toTrails(puzzle, view.results) : undefined;

  const board =
    screen === 'result' && view ? (
      <Board puzzle={puzzle} width={boardW} trails={trails} bloom={view.bloom} muted title={`Trail map: ${view.results.discovered} routes found`} />
    ) : (
      <div className="relative">
        <Board puzzle={puzzle} width={boardW} rests={rests} moves={solved ? [] : moves} onMove={move} onBadTap={badTap} wiggleKey={wiggle} title={`Frozen lake. Reach the lantern in exactly ${puzzle.k} slides.`} />
        {firstHint && rests.length === 1 && (
          <div className="absolute inset-x-0 -bottom-11 flex justify-center pointer-events-none">
            <span className="chip">Tap a glowing ring to slide</span>
          </div>
        )}
      </div>
    );

  const playHeader = (
    <header className="flex flex-col gap-2 w-full">
      <div className="flex items-center gap-2">
        {mode.kind !== 'live' ? (
          <button className="btn btn-icon btn-ghost" onClick={mode.kind === 'test' ? () => { setMode({ kind: 'live' }); setScreen('forge'); } : backToLive} aria-label="Back">
            <Icon name="back" />
          </button>
        ) : (
          <Wordmark />
        )}
        <span className="dim text-[13px] font-bold truncate">{titleLine}</span>
        <button className="btn btn-icon btn-ghost ml-auto shrink-0" onClick={() => setSheet('help')} aria-label="How to play">
          <Icon name="help" />
        </button>
      </div>
      <p className="text-[15px] leading-snug">
        Reach the lantern in <b className="amber">exactly {puzzle.k} slides</b>.{' '}
        {unranked ? <span className="dim">Unranked replay.</span> : <span className="dim">The rarest route wins.</span>}
      </p>
      <div className="flex items-center gap-1.5" aria-label={`${route.length} of ${puzzle.k} slides used`}>
        {Array.from({ length: puzzle.k }, (_, i) => (
          <i key={i} style={{ width: 22, height: 6, borderRadius: 6, background: i < route.length ? 'var(--lantern)' : 'rgb(207 230 239 / 0.16)', transition: 'background .2s' }} />
        ))}
        <span className="num ml-2 text-[15px]">
          {route.length}
          <span className="dim"> / {puzzle.k}</span>
        </span>
      </div>
    </header>
  );

  const playFooter = (
    <footer className="flex items-center gap-2 w-full">
      <button className="btn btn-ghost" onClick={undo} disabled={rests.length <= 1} aria-label="Undo last slide">
        <Icon name="undo" /> Undo
      </button>
      <button className="btn btn-icon btn-ghost" onClick={restart} disabled={rests.length <= 1} aria-label="Restart">
        <Icon name="restart" />
      </button>
      {solved ? (
        <button className="btn btn-primary ml-auto" onClick={() => setSheet('lock')}>
          <Icon name="lock" /> {unranked ? (mode.kind === 'test' ? 'Finish test' : 'Reveal the map') : 'Lock in trail'}
        </button>
      ) : (
        <span className="ml-auto text-right text-[13px] dim leading-tight">
          {mode.kind === 'live' && (
            <>
              <b className="num" style={{ color: 'var(--text)' }}>{state.summary.travellers}</b> travellers
              <br />
              <b className="num" style={{ color: 'var(--text)' }}>{state.summary.discovered}/{state.summary.total}</b> routes found
            </>
          )}
        </span>
      )}
    </footer>
  );

  const result = view && (
    <ResultCard
      results={view.results}
      me={me}
      meta={archiveDay ? { ...meta, kind: 'daily', n: archiveDay.n, date: archiveDay.date, closed: true } : meta}
      kind={view.kind}
      nextResetAt={state.nextResetAt}
      subreddit={sub}
      shareUrl={shareUrl}
      busy={busy}
      authorView={state.authorView}
      onShare={() => void share()}
      onFlair={() => void flair()}
      onJoin={() => void join()}
      onToday={meta.closed && state.todayPostId && !archiveDay ? () => navigateToPost(state.todayPostId as `t3_${string}`) : undefined}
      onNav={nav}
      onBack={archiveDay ? () => setSheet('archive') : undefined}
    />
  );

  return (
    <main className="sky relative min-h-full">
      <Snow />
      <div className="sr-only" aria-live="polite">
        {announce}
      </div>
      {screen === 'forge' ? (
        <div className="relative p-3 pt-4">
          <Forge
            width={Math.min(vp.w - 24, 420, (vp.h - 330) / 1.15)}
            loggedIn={me.loggedIn}
            onBack={() => (view ? setScreen('result') : backToLive())}
            onTry={(p) => {
              setMode({ kind: 'test', puzzle: p });
              setRests([p.start]);
              setRoute('');
              setHint(null);
              setScreen('play');
            }}
          />
        </div>
      ) : wide ? (
        <div className="relative h-full min-h-screen flex items-center justify-center gap-10 p-6">
          <div className="flex flex-col items-center">{board}</div>
          <div className="w-[340px] flex flex-col gap-5">
            {screen === 'result' ? (
              <>
                <Wordmark />
                {result}
              </>
            ) : (
              <>
                {playHeader}
                {hint && <HintChip hint={hint} onUndo={undo} />}
                {playFooter}
              </>
            )}
          </div>
        </div>
      ) : screen === 'result' ? (
        <div className="relative flex flex-col items-center gap-4 p-3 pt-4 pb-8">
          <div className="w-full flex items-center">
            <Wordmark />
            <span className="dim text-[13px] font-bold ml-2 truncate">{titleLine}</span>
          </div>
          {board}
          <div className="w-full max-w-[480px]">{result}</div>
        </div>
      ) : (
        <div className="relative h-full min-h-screen flex flex-col items-center justify-between gap-2 p-3 pt-3" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
          {playHeader}
          <div className="relative flex-1 flex items-center justify-center">
            {board}
            {hint && (
              <div className="absolute inset-x-0 bottom-2 flex justify-center">
                <HintChip hint={hint} onUndo={undo} />
              </div>
            )}
          </div>
          {playFooter}
        </div>
      )}

      {sheet === 'lock' && (
        <Sheet
          title={unranked ? (mode.kind === 'test' ? 'Your lake works' : 'Reveal the final map?') : 'Lock in this trail?'}
          onClose={() => setSheet(null)}
          footer={
            <div className="grid grid-cols-2 gap-2">
              <button className="btn btn-ghost" onClick={() => setSheet(null)}>
                Keep exploring
              </button>
              <button className="btn btn-primary" onClick={() => void lockIn()} disabled={locking}>
                {locking ? <span className="spinner" /> : <Icon name={unranked ? 'eye' : 'lock'} />}
                {unranked ? (mode.kind === 'test' ? 'Back to Forge' : 'Reveal') : me.loggedIn ? 'Lock in' : 'Log in to lock in'}
              </button>
            </div>
          }
        >
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="flex gap-1" aria-label={`Your route: ${[...route].map((d) => WORD[d as Dir]).join(', ')}`}>
              {[...route].map((d, i) => (
                <span key={i} className="inline-flex items-center justify-center rounded-lg" style={{ width: 34, height: 34, background: 'rgb(255 182 72 / 0.14)', border: '1px solid rgb(255 182 72 / 0.4)' }}>
                  <svg width="16" height="16" viewBox="-12 -12 24 24" aria-hidden="true">
                    <path d="M-5 -8 L5 0 L-5 8" transform={`rotate(${{ U: -90, D: 90, L: 180, R: 0 }[d as Dir]})`} stroke="var(--lantern)" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              ))}
            </div>
            <p className="dim max-w-[36ch]">
              {mode.kind === 'test'
                ? 'You reached the lantern. Head back to the Forge to publish it.'
                : unranked
                  ? "This lake is closed, so your trail won't count. See how many travellers walked it."
                  : `You get one trail per ${meta.kind === 'daily' ? 'day' : 'lake'}. Once it's locked, the map shows everyone's tracks, and your score depends on how few walked the same route.`}
            </p>
          </div>
        </Sheet>
      )}
      {sheet === 'help' && <HowToSheet onClose={() => setSheet(null)} />}
      {sheet === 'leaderboard' && <LeaderboardSheet onClose={() => setSheet(null)} />}
      {sheet === 'archive' && <ArchiveSheet onClose={() => setSheet(null)} onPick={pickArchive} />}
    </main>
  );
}

function HintChip({ hint, onUndo }: { hint: { text: string; undo?: boolean }; onUndo: () => void }) {
  return (
    <div className="chip" role="status">
      <span>{hint.text}</span>
      {hint.undo && (
        <button className="btn-link !min-h-0 !p-0 amber" onClick={onUndo}>
          Undo
        </button>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
