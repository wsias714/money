/* What "Forget this device" and "Reset app" may touch. Every app on this web address shares one browser store, so
   only our own keys (Money and Bench share the "bm-" keys and one sign-in) and our own offline copy. */

/** The keys "Forget this device" erases. */
export const ours = (key: string): boolean => /^(bm-|money-)/.test(key) || /^app-feedback-queue:(money|bench-mirror)$/.test(key);

/** Workbox names a cache after the app's scope; other apps' caches end in theirs. */
export const ownCache = (name: string, scope: string): boolean => name.endsWith(scope);

/** Remove this app's service worker and offline copy, and nobody else's. */
export async function dropOwnCopy(): Promise<void> {
  const scope = new URL(import.meta.env.BASE_URL, window.location.origin).href;
  for (const r of (await navigator.serviceWorker?.getRegistrations?.()) ?? []) if (r.scope === scope) await r.unregister();
  for (const k of (await caches?.keys?.()) ?? []) if (ownCache(k, scope)) await caches.delete(k);
}
