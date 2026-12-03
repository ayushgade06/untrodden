import type { ApiError } from '../../shared/api';

export type Res<T> = { ok: true; status: number; data: T } | { ok: false; status: number; error: ApiError['error'] };

/** Typed fetch for our own /api. Never throws. 409 bodies carry data too (e.g. "already locked" returns results). */
export async function call<T>(path: string, body?: unknown): Promise<Res<T>> {
  try {
    const r = await fetch(`/api/${path}`, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await r.json().catch(() => ({}));
    if (r.ok || (r.status === 409 && !('error' in json))) return { ok: true, status: r.status, data: json as T };
    const err = (json as Partial<ApiError>).error ?? { code: 'INTERNAL' as const, message: 'Something went wrong.' };
    return { ok: false, status: r.status, error: err };
  } catch {
    return { ok: false, status: 0, error: { code: 'INTERNAL', message: "Couldn't reach the lake. Check your connection." } };
  }
}

// localStorage is wiped on app updates; only short-lived things live here.
export const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string | null) => {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* private mode */
    }
  },
};
