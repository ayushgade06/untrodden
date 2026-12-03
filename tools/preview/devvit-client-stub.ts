// LOCAL PREVIEW ONLY. Stands in for @devvit/web/client so the real UI renders in a plain browser.
// Never bundled into the app (only tools/preview/vite.config.ts aliases it).
const qs = new URLSearchParams(location.search);
const loggedIn = qs.get('anon') === null;
const pd = (window as unknown as { __POSTDATA__?: unknown }).__POSTDATA__;

export const context = {
  subredditName: 'UntroddenGame',
  username: loggedIn ? 'preview_user' : undefined,
  userId: loggedIn ? 't2_preview' : undefined,
  postData: pd,
};
export const requestExpandedMode = () => location.assign('/src/client/game.html' + location.search);
export const showToast = (t: string | { text: string }) => console.log('[toast]', typeof t === 'string' ? t : t.text);
export const showLoginPrompt = () => console.log('[login prompt]');
export const navigateTo = (u: string) => console.log('[navigateTo]', u);
export const navigateToPost = (id: string) => console.log('[navigateToPost]', id);
export const connectRealtime = () => ({ disconnect: async () => {} });
