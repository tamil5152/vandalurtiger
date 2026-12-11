// Google Analytics 4, loaded only when (1) a Measurement ID is configured and (2) the visitor has agreed.
// With no ID, or before consent, every call is a harmless no-op and nothing is sent to Google.

export const CONSENT_KEY = 'puli.consent';

export function createAnalytics({ id, win = globalThis.window, doc = globalThis.document, storage = globalThis.localStorage } = {}) {
  const enabled = typeof id === 'string' && /^G-[A-Z0-9]{4,}$/i.test(id);
  let loaded = false;

  const read = () => { try { return storage?.getItem(CONSENT_KEY) ?? null; } catch { return null; } };
  const write = (v) => { try { storage?.setItem(CONSENT_KEY, v); } catch { /* ignore */ } };

  function load() {
    if (!enabled || loaded) return;
    loaded = true;
    win.dataLayer = win.dataLayer || [];
    // gtag must push the `arguments` object itself, not an array
    win.gtag = function gtag() { win.dataLayer.push(arguments); }; // eslint-disable-line prefer-rest-params
    // Consent Mode v2: analytics only; we never use advertising features.
    win.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    win.gtag('js', new Date());
    win.gtag('config', id);
    const s = doc.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
    doc.head.appendChild(s);
  }

  return {
    enabled,
    consent: read, // 'granted' | 'denied' | null (not asked yet)
    needsAnswer: () => enabled && read() === null,
    init() { if (enabled && read() === 'granted') load(); },
    grant() { write('granted'); load(); },
    deny() {
      write('denied');
      if (loaded && win.gtag) win.gtag('consent', 'update', { analytics_storage: 'denied' });
    },
    /** Send an event. Returns true only if it was handed to Google Analytics. */
    track(name, params = {}) {
      if (!enabled || read() !== 'granted') return false;
      load();
      win.gtag('event', name, params);
      return true;
    },
  };
}
