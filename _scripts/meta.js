const metaPixelId = '1722507386248235';
const metaPreference = 'brightwell.meta.v1';
let metaDeclinedHere = false;
function metaAvailable() {
  return ['https://brightwell.studio', 'http://127.0.0.1:48731'].includes(location.origin) && window.self === window.top &&
    navigator.globalPrivacyControl !== true && navigator.doNotTrack !== '1';
}
function metaAllowed() {
  try {
    return !metaDeclinedHere && metaAvailable() && localStorage.getItem(metaPreference) === 'allow' &&
      sessionStorage.getItem(metaPreference) !== 'deny';
  }
  catch { return false; }
}
function sendMetaEvent(event, parameters) {
  if (!metaAllowed() || window.fbq) return;
  const fbq = function() {
    if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
    else fbq.queue.push(arguments);
  };
  window.fbq = window._fbq = fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = '2.0';
  fbq.queue = [];
  fbq('set', 'autoConfig', false, metaPixelId);
  fbq('init', metaPixelId);
  fbq('track', event, parameters);
  const script = document.createElement('script');
  script.async = true;
  script.referrerPolicy = 'no-referrer';
  script.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.append(script);
  window.addEventListener('storage', e => {
    if (!metaDeclinedHere && (e.key === metaPreference || e.key === null) && !metaAllowed()) location.reload();
  });
  window.addEventListener('pageshow', e => { if (e.persisted && !metaDeclinedHere) location.reload(); });
}
