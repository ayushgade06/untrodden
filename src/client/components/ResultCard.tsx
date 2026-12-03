import { useEffect, useState } from 'react';
import type { Me, PuzzleMeta, Results } from '../../shared/api';
import { Icon } from './Icon';

const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function useCountUp(target: number, ms = 900, delay = 0) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (reduced()) return;
    let raf = 0;
    const t0 = performance.now() + delay;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      setV(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, delay]);
  return reduced() ? target : v;
}

export function useCountdown(iso: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((Date.parse(iso) - now) / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

const TIER_COPY = {
  Trailblazer: 'You walked this route alone.',
  Wayfinder: 'Few travellers found this one.',
  Scout: 'A path some others found too.',
  Wanderer: 'One of the well-worn roads.',
} as const;

export type Busy = 'share' | 'flair' | 'join' | null;

type Props = {
  results: Results;
  me: Me;
  meta: PuzzleMeta;
  kind: 'live' | 'peek';
  nextResetAt: string;
  subreddit: string;
  shareUrl: string | null;
  busy: Busy;
  authorView?: boolean | undefined;
  onShare: () => void;
  onFlair: () => void;
  onJoin: () => void;
  onToday?: (() => void) | undefined;
  onNav: (where: 'leaderboard' | 'archive' | 'forge') => void;
  onBack?: (() => void) | undefined;
};

export function ResultCard(p: Props) {
  const { results: r, me, meta, kind } = p;
  const mine = r.mine;
  const travellers = useCountUp(r.travellers, 900, 600);
  const footfall = useCountUp(mine?.footfall ?? 0, 700, 600);
  const countdown = useCountdown(p.nextResetAt);
  const closed = meta.closed;
  const pct = r.total ? Math.round((r.discovered / r.total) * 100) : 0;
  const untrodden = r.untrodden?.length ?? r.total - r.discovered;

  let headline;
  if (kind === 'peek') {
    headline =
      mine && mine.footfall === 0 ? (
        <>Nobody walked this route. <span className="amber">It stayed untrodden.</span></>
      ) : (
        <>
          Walked by <span className="amber num">{footfall}</span> of <span className="num">{travellers}</span> when the lake was open
        </>
      );
  } else if (r.travellers <= 1) {
    headline = <>You're the first traveller on this lake{meta.kind === 'daily' ? ' today' : ''}.</>;
  } else {
    headline = (
      <>
        Walked by <span className="amber num">{footfall}</span> of <span className="num">{travellers}</span> travellers
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4" aria-live="polite">
      {p.onBack && (
        <button className="btn-link self-start -ml-1" onClick={p.onBack}>
          <Icon name="back" size={18} /> Past lakes
        </button>
      )}
      <div className="enter" style={{ ['--delay' as string]: '0.3s' }}>
        <p className="text-[13px] uppercase tracking-[0.14em] dim font-bold">
          {meta.kind === 'daily' ? `Lake #${meta.n}` : meta.name} {kind === 'peek' ? '· unranked replay' : closed ? '· final' : '· live'}
        </p>
        <h2 className="display text-[26px] leading-tight font-semibold mt-1">{headline}</h2>
        {kind === 'live' && r.travellers <= 1 && <p className="dim mt-1">Every route on the map was found by you. Check back as others arrive.</p>}
      </div>

      {mine && kind === 'live' && (
        <div className="flex items-center gap-3 enter" style={{ ['--delay' as string]: '0.5s' }}>
          <span className="stamp display text-lg font-semibold px-3 py-1 rounded-lg" style={{ ['--delay' as string]: '1.6s', border: '2px solid var(--lantern)', color: 'var(--lantern)', transform: 'rotate(-2deg)' }}>
            {mine.tier}
          </span>
          <span className="dim text-[14px]">
            {TIER_COPY[mine.tier]}
            {!closed && ' (so far)'}
          </span>
        </div>
      )}

      <div className="panel p-4 flex flex-col gap-3 enter" style={{ ['--delay' as string]: '0.7s' }}>
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-bold">Community discovery</span>
          <span className="num text-lg">
            {r.discovered}
            <span className="dim"> / {r.total} routes</span>
          </span>
        </div>
        <div className="meter" role="progressbar" aria-valuenow={r.discovered} aria-valuemin={0} aria-valuemax={r.total} aria-label="Routes found by the community">
          <i style={{ width: `${pct}%` }} />
        </div>
        <p className="dim text-[14px]">
          {closed
            ? untrodden > 0
              ? `${untrodden} route${untrodden === 1 ? '' : 's'} stayed untrodden. They're the dashed lines.`
              : 'Every route was walked. The whole lake is mapped.'
            : r.discovered >= r.total
              ? 'Every route has been found. Now it is about who shares one.'
              : `${r.total - r.discovered} route${r.total - r.discovered === 1 ? '' : 's'} still untrodden. Unfound routes are revealed when the lake freezes over at 00:00 UTC.`}
        </p>
        {me.loggedIn && kind === 'live' && meta.kind === 'daily' && (
          <div className="flex items-center gap-4 text-[14px] pt-1" style={{ borderTop: '1px solid var(--line)' }}>
            <span className="inline-flex items-center gap-1.5 pt-2">
              <Icon name="flame" size={16} className="amber" />
              <b className="num">{me.streak}-day</b> streak <span className="dim">· best {me.best}</span>
            </span>
            {!closed && <span className="dim pt-2 ml-auto num">Next lake {countdown}</span>}
          </div>
        )}
        {p.authorView && <p className="text-[14px]"><b>Your lake</b> has had <b className="num">{r.travellers}</b> traveller{r.travellers === 1 ? '' : 's'}.</p>}
      </div>

      {kind === 'live' && mine && (
        <div className="flex flex-col gap-2 enter" style={{ ['--delay' as string]: '0.9s' }}>
          {p.shareUrl ? (
            <button className="btn btn-ghost w-full" onClick={p.onShare}>
              <Icon name="check" /> Trail shared · view thread
            </button>
          ) : (
            <button className="btn btn-primary w-full" onClick={p.onShare} disabled={p.busy === 'share'} aria-describedby="share-note">
              {p.busy === 'share' ? <span className="spinner" /> : <Icon name="share" />} Share my trail in the thread
            </button>
          )}
          {!p.shareUrl && (
            <p id="share-note" className="dim text-[13px] text-center -mt-1">
              Posts a spoiler-tagged comment as you, under the pinned thread.
            </p>
          )}
          <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-2">
            <button className="btn btn-ghost" onClick={p.onFlair} disabled={p.busy === 'flair'}>
              {p.busy === 'flair' ? <span className="spinner" /> : <Icon name="badge" />}
              {me.flair ? 'Remove title' : 'Wear my title'}
            </button>
            {!me.joined ? (
              <button className="btn btn-ghost" onClick={p.onJoin} disabled={p.busy === 'join'}>
                {p.busy === 'join' ? <span className="spinner" /> : <Icon name="join" />} Join r/{p.subreddit}
              </button>
            ) : (
              <span className="btn btn-ghost" style={{ cursor: 'default', opacity: 0.6 }}>
                <Icon name="check" /> Joined
              </span>
            )}
          </div>
          <p className="dim text-[13px] text-center">
            Your title: <b style={{ color: 'var(--text)' }}>{me.title}</b>
          </p>
        </div>
      )}

      {p.onToday && (
        <button className="btn btn-ice w-full" onClick={p.onToday}>
          Play today's lake <Icon name="arrow" />
        </button>
      )}

      <nav className="flex flex-wrap justify-center gap-x-1 text-[14px] enter" style={{ ['--delay' as string]: '1s' }} aria-label="More">
        <button className="btn-link" onClick={() => p.onNav('leaderboard')}>
          <Icon name="trophy" size={18} /> Leaderboard
        </button>
        <button className="btn-link" onClick={() => p.onNav('archive')}>
          <Icon name="map" size={18} /> Past lakes
        </button>
        <button className="btn-link" onClick={() => p.onNav('forge')}>
          <Icon name="plus" size={18} /> Make a lake
        </button>
      </nav>
    </div>
  );
}
