function configureMetaChoices(tracking) {
  document.addEventListener('DOMContentLoaded', () => {
    const panel = document.querySelector('#ad-choices');
    const status = document.querySelector('#meta-status');
    const allow = document.querySelector('#meta-allow');
    const params = new URLSearchParams(location.search);
    const paid = params.size === 2 && ['facebook','instagram','fb','ig'].includes(params.get('utm_source')) &&
      params.get('utm_medium') === 'paid_social';
    const eligible = tracking && (paid || !location.search) && !location.hash &&
      new URL(document.querySelector('link[rel=canonical]').href).pathname === location.pathname &&
      (!document.referrer || ['https://eventsmanager.facebook.com/','https://www.facebook.com/','https://l.facebook.com/','https://www.instagram.com/','https://l.instagram.com/'].includes(document.referrer) || new URL(document.referrer).origin === location.origin && !new URL(document.referrer).search);
    panel.dataset.channel = paid ? 'meta' : 'tiktok';
    function sync() {
      allow.disabled = !metaAvailable();
      status.textContent = metaAllowed() ? 'Allowed in this browser.' : 'Off in this browser.';
      if (!eligible || !metaAllowed()) return;
      if (paid) {
        for (const link of document.querySelectorAll('a[href]')) {
          const url = new URL(link.href);
          const form = url.searchParams.get('form');
          if (url.origin === location.origin && url.pathname === '/signup/' && ['business','lifenook'].includes(form)) {
            link.href = '/signup/?form=' + form + '&via=meta';
          }
        }
      }
      sendMetaEvent('PageView', {});
    }
    function choose(value) {
      if (value === 'deny') {
        // Revoke first, even if saving the preference fails.
        try { window.fbq?.('consent','revoke'); } catch {}
        try { localStorage.setItem(metaPreference, 'deny'); }
        catch {
          // A full store may still let us remove an earlier grant.
          try { localStorage.removeItem(metaPreference); }
          catch {
            metaDeclinedHere = true;
            try { sessionStorage.setItem(metaPreference, 'deny'); } catch {}
            // Reloading with the old grant still in place could restart measurement.
            status.textContent = 'Meta is off on this page. Your browser could not save the change. Clear this site’s data to remove earlier permission.';
            return;
          }
        }
      } else {
        try {
          saveAdGrant(metaPreference);
          metaDeclinedHere = false;
        } catch {
          status.textContent = 'Your browser could not save this Meta preference.';
          return;
        }
      }
      panel.close();
      if (value === 'deny' && window.fbq) { location.reload(); return; }
      sync();
    }
    allow.addEventListener('click', () => choose('allow'));
    document.querySelector('#meta-decline').addEventListener('click', () => choose('deny'));
    document.querySelector('#ad-settings').addEventListener('click', sync);
    sync();
    try { if (eligible && paid && metaAvailable() && !localStorage.getItem(metaPreference)) panel.open = true; } catch {}
  });
}
