import '@fontsource-variable/fraunces';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import './theme.css';

import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { context, requestExpandedMode } from '@devvit/web/client';
import { fromPayload, type PostPayload, type StateResponse } from '../shared/api';
import { prettyDate } from '../shared/calendar';
import { call } from './lib/api';
import { Board, boardAspect } from './components/Board';
import { Icon } from './components/Icon';

const data = context.postData as unknown as PostPayload | undefined;

function Splash() {
  const [s, setS] = useState<StateResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [w, setW] = useState(window.innerWidth);
  const [h, setH] = useState(window.innerHeight);
  useEffect(() => {
    void call<StateResponse>('state').then((r) => (r.ok ? setS(r.data) : setFailed(true)));
    const on = () => {
      setW(window.innerWidth);
      setH(window.innerHeight);
    };
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  // Paint immediately from postData; the network only fills in the numbers.
  const puzzle = data?.g ? fromPayload(data) : s?.puzzle;
  if (!puzzle) {
    return (
      <main className="sky h-full flex items-center justify-center">
        <span className="spinner dim" />
      </main>
    );
  }

  const wide = w >= 560;
  const k = puzzle.k;
  const kicker = data?.name ? `${data.name} · a lake by u/${data.author}` : data?.n ? `#${data.n} · ${prettyDate(data.date!)} · ${data.label}` : s?.meta.kind === 'lake' ? `${s.meta.name} · a lake by u/${s.meta.author}` : `#${s?.meta.n ?? ''}`;
  const sum = s?.summary;
  const mine = s?.results?.mine;
  const closed = s?.meta.closed;
  const boardMaxH = wide ? h - 48 : h - 250;
  const boardW = Math.max(120, Math.min(wide ? w * 0.42 : w - 48, boardMaxH / boardAspect(puzzle)));

  const status = mine ? (
    <>
      You walked this lake: <b className="amber">{mine.tier}</b>, {mine.footfall} of {s!.results!.travellers}
    </>
  ) : s?.me.loggedIn && s.me.streak > 0 ? (
    <>
      <Icon name="flame" size={15} className="inline amber -mt-0.5" /> {s.me.streak}-day streak. Keep it alive.
    </>
  ) : closed ? (
    <>This lake has frozen over. Replay it, or find today's.</>
  ) : null;

  return (
    <main className={`sky h-full overflow-hidden flex ${wide ? 'flex-row items-center justify-center gap-8 px-6' : 'flex-col items-center justify-between py-4 px-4'}`}>
      <div className={`flex flex-col ${wide ? 'items-start max-w-[340px]' : 'items-center text-center'} gap-1.5`}>
        <span className="display text-[30px] font-semibold leading-none inline-flex items-center gap-2">
          <svg width="20" height="20" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="6.5" fill="none" stroke="var(--lantern)" strokeWidth="1.6" />
            <circle cx="8" cy="8" r="2.4" fill="var(--lantern)" />
          </svg>
          Untrodden
        </span>
        <span className="dim text-[13px] font-bold uppercase tracking-[0.12em]">{kicker}</span>
        <p className="text-[15px] leading-snug mt-1 max-w-[32ch]">
          Reach the lantern in <b className="amber">exactly {k} slides</b>. The rarest route wins.
        </p>
        {wide && <Stats sum={sum} failed={failed} />}
        {wide && status && <p className="text-[14px] dim">{status}</p>}
        {wide && <PlayButton mine={!!mine} />}
      </div>
      <div className="relative" style={{ filter: 'drop-shadow(0 18px 30px rgb(0 0 0 / 0.35))' }}>
        <Board puzzle={puzzle} width={boardW} showStone title={`Today's lake: ${puzzle.w} by ${puzzle.h}`} />
      </div>
      {!wide && (
        <div className="flex flex-col items-center gap-2 w-full">
          <Stats sum={sum} failed={failed} />
          {status && <p className="text-[13px] dim text-center">{status}</p>}
          <PlayButton mine={!!mine} />
        </div>
      )}
    </main>
  );
}

function Stats({ sum, failed }: { sum: StateResponse['summary'] | undefined; failed: boolean }) {
  if (failed) return null;
  return (
    <p className="text-[14px] dim">
      <b className={`num ${sum ? '' : 'shimmer'}`} style={{ color: 'var(--text)' }}>
        {sum?.travellers ?? '00'}
      </b>{' '}
      travellers ·{' '}
      <b className={`num ${sum ? '' : 'shimmer'}`} style={{ color: 'var(--text)' }}>
        {sum ? `${sum.discovered}/${sum.total}` : '0/00'}
      </b>{' '}
      routes found
    </p>
  );
}

function PlayButton({ mine }: { mine: boolean }) {
  return (
    <button className="btn btn-primary mt-1 px-8 text-[16px]" style={{ minHeight: 48 }} onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}>
      {mine ? (
        <>
          <Icon name="map" /> See the trail map
        </>
      ) : (
        <>
          Play <Icon name="arrow" />
        </>
      )}
    </button>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
