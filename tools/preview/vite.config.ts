// LOCAL PREVIEW ONLY: `npx vite --config tools/preview/vite.config.ts`
// Serves the real client with an in-memory /api built on the shared engine, for visual QA outside Reddit.
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { generateDaily, WEEK } from '../../src/shared/generator';
import { isSolution } from '../../src/shared/engine';
import { tierFor } from '../../src/shared/scoring';
import { nextResetAt } from '../../src/shared/calendar';

const day = Number(process.env.DAY ?? 8);
const wd = Number(process.env.WD ?? 4);
const { puzzle, solutions } = generateDaily(day, wd);
const routes = new Map<string, number>();
let mine: string | null = null;

function api(): Plugin {
  return {
    name: 'preview-api',
    configureServer(s) {
      s.middlewares.use('/api', (req, res) => {
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          const send = (code: number, o: unknown) => {
            res.statusCode = code;
            res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify(o));
          };
          const travellers = [...routes.values()].reduce((a, b) => a + b, 0);
          const results = () => ({
            travellers,
            discovered: routes.size,
            total: solutions.length,
            routes: [...routes].map(([route, count]) => ({ route, count })).sort((a, b) => b.count - a.count),
            ...(mine ? { mine: { route: mine, footfall: routes.get(mine)!, tier: tierFor(routes.get(mine)!, travellers), shared: false } } : {}),
          });
          const me = { loggedIn: true, username: 'preview_user', streak: 3, best: 5, trailblazes: 2, points: 240, joined: false, flair: false, title: 'Pathfinder · 🔥3' };
          const url = req.url ?? '';
          if (url.startsWith('/state'))
            return send(200, {
              puzzle,
              meta: { scope: `d${day}`, kind: 'daily', n: day, date: '2026-12-10', label: WEEK[wd]!.label, total: solutions.length, closed: false },
              me,
              summary: { travellers, discovered: routes.size, total: solutions.length },
              ...(mine ? { results: results() } : {}),
              nextResetAt: nextResetAt(new Date()),
            });
          if (url.startsWith('/lock')) {
            const { route } = JSON.parse(body || '{}');
            if (!isSolution(puzzle, route)) return send(400, { error: { code: 'BAD_ROUTE', message: 'bad' } });
            mine = route;
            routes.set(route, (routes.get(route) ?? 0) + 1);
            return send(200, { results: results(), me });
          }
          if (url.startsWith('/leaderboard')) return send(200, { rows: [] });
          if (url.startsWith('/archive')) return send(200, { days: [] });
          send(200, { ok: true });
        });
      });
    },
  };
}

// Seed a visible spread of other travellers so the trail map can be inspected (preview only).
const seed = Number(process.env.SEED_TRAVELLERS ?? 0);
for (let i = 0; i < seed; i++) {
  const r = solutions[Math.floor(Math.pow(Math.random(), 2) * solutions.length)]!;
  routes.set(r, (routes.get(r) ?? 0) + 1);
}

export default defineConfig({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  plugins: [react(), tailwind(), api()],
  resolve: { alias: { '@devvit/web/client': fileURLToPath(new URL('./devvit-client-stub.ts', import.meta.url)) } },
  server: { port: 5199 },
});
