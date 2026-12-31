// Check tab storage first. A failed save must not erase a previous withdrawal.
function saveAdGrant(key) {
  const tabDeclined = sessionStorage.getItem(key) === 'deny';
  localStorage.setItem(key, 'allow');
  if (tabDeclined) {
    try { sessionStorage.removeItem(key); }
    catch (error) {
      localStorage.setItem(key, 'deny');
      throw error;
    }
  }
}

// Do not contact TikTok, even to initialize its queue, before permission.
function configureAdChoices(loadPixel, testMarker) {
  document.addEventListener('DOMContentLoaded', () => {
    const key = 'brightwell.tiktok.v1';
    const panel = document.getElementById('ad-choices');
    const settings = document.getElementById('ad-settings');
    const status = document.getElementById('ad-status');
    const allow = document.getElementById('ad-allow');
    const decline = document.getElementById('ad-decline');
    const live = location.origin === 'https://brightwell.studio' && window.self === window.top;
    const optedOut = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
    let started = false;
    let storageBlocked = false;

    // The SDK can read the URL. Skip unknown parameters instead of forwarding them.
    const labels = new Map([
      ['ttclid', /^[a-zA-Z0-9._~-]{1,1024}$/],
      // Events Manager appends this pixel's public ID and a ten-digit test timestamp.
      // A test marker never grants permission or qualifies a visit as paid by itself.
      ['tt_test_id', testMarker],
      ['utm_source', /^tiktok$/i],
      ['utm_medium', /^(paid_social|paid|social|cpc|cpm)$/i],
      ...['utm_campaign','utm_id','utm_term','utm_content'].map(name => [name, /^\d{1,24}$/])
    ]);
    function eligible() {
      const query = new URLSearchParams(location.search);
      for (const [name,value] of query) {
        if (query.getAll(name).length !== 1 || !labels.get(name)?.test(value)) return false;
      }
      if (query.has('tt_test_id') && (query.get('utm_source') !== 'tiktok' ||
          query.get('utm_medium') !== 'paid_social' || query.size !== 3)) return false;
      if (location.pathname !== new URL(document.querySelector('link[rel="canonical"]').href).pathname) return false;
      if (location.hash && !document.getElementById(location.hash.slice(1))) return false;
      if (document.referrer) {
        const from = new URL(document.referrer);
        if (from.search || (from.origin !== location.origin && from.pathname !== '/')) return false;
      }
      return !!loadPixel;
    }

    function routeWaitlists() {
      // Only recognized paid arrivals with permission get a measurement choice at signup.
      // Propagate the channel on internal product links, never the original query or click ID.
      for (const link of document.querySelectorAll('a[href]')) {
        const url = new URL(link.href);
        if (url.origin === location.origin && url.pathname === '/signup/' && !url.hash &&
            (url.search === '?form=lifenook' || url.search === '?form=business')) {
          link.href = url.pathname + url.search + '&via=tiktok';
        } else if (url.origin === location.origin && !url.search && url.pathname !== location.pathname &&
                   /^\/(development\/((lifenook|business)\/)?)?$/.test(url.pathname)) {
          url.search = 'utm_source=tiktok&utm_medium=paid_social';
          link.relList.add('noreferrer');
          link.href = url.href;
        }
      }
    }

    function read() {
      try {
        if (sessionStorage.getItem(key) === 'deny') return 'deny';
        const value = localStorage.getItem(key);
        return value === 'allow' || value === 'deny' ? value : null;
      }
      catch { storageBlocked = true; return null; }
    }
    function describe(choice) {
      allow.disabled = storageBlocked || optedOut();
      status.textContent = storageBlocked ? 'Measurement is off because this browser blocked saved preferences.'
        : optedOut() ? 'Measurement is off because of your browser’s privacy signal.'
        : !live ? 'Private preview. No data goes to TikTok. ' + (choice === 'allow' ? 'Allowed.' : choice === 'deny' ? 'Declined.' : '')
        : choice === 'allow' ? 'Allowed in this browser.' : choice === 'deny' ? 'Declined in this browser.' : '';
    }
    function sync() {
      const choice = read();
      describe(choice);
      if (choice === 'allow' || choice === 'deny' || allow.disabled) panel.close();
      if (choice === 'allow' && !allow.disabled && live) {
        if (!started && eligible()) {
          started = true;
          if (fromTikTok) routeWaitlists();
          loadPixel();
        }
      } else if (started) {
        // Unload the SDK and any event listeners it installed, including in other tabs.
        try { window.ttq?.revokeConsent?.(); }
        finally { location.reload(); }
      }
    }
    function choose(choice) {
      try {
        if (choice === 'allow') saveAdGrant(key);
        else localStorage.setItem(key, choice);
      }
      catch {
        storageBlocked = true;
        // A full store may still allow removal of an earlier permission.
        try { localStorage.removeItem(key); }
        catch {
          // Do not reload with a stale grant if the store is read-only.
          if (choice === 'deny') {
            try { sessionStorage.setItem(key, 'deny'); } catch {}
            try { window.ttq?.revokeConsent?.(); } catch {}
            started = false;
            allow.disabled = true;
            status.textContent = 'TikTok is off on this page. Your browser could not save the change. Clear this site’s data to remove earlier permission.';
            return;
          }
        }
      }
      sync();
      if (storageBlocked && choice === 'allow') panel.showModal();
    }
    settings.addEventListener('click', () => {
      panel.close();
      describe(read());
      panel.showModal();
    });
    document.getElementById('ad-close').addEventListener('click', () => panel.close());
    allow.addEventListener('click', () => choose('allow'));
    decline.addEventListener('click', () => choose('deny'));
    window.addEventListener('storage', event => {
      if (event.key === key || event.key === null) sync();
    });
    window.addEventListener('pageshow', event => { if (event.persisted) sync(); });
    const query = new URLSearchParams(location.search);
    const fromTikTok = query.has('ttclid') ||
      (/^tiktok$/i.test(query.get('utm_source')) && /^(paid_social|paid|cpc|cpm)$/i.test(query.get('utm_medium')));
    sync();
    if (fromTikTok && eligible() && !allow.disabled && !read()) panel.open = true;
  });
}
