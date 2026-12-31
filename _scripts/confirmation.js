// A confirmation URL, visit, reload or back navigation is never proof of a signup.
const token = location.hash.slice(1);
const exact = location.pathname === '/confirmed/' && !location.search && !document.referrer &&
  window.self === window.top && performance.getEntriesByType('navigation')[0]?.type === 'navigate';
history.replaceState(null, '', '/confirmed/');
let receipt;
try {
  const item = sessionStorage.getItem(leadKey);
  sessionStorage.removeItem(leadKey);
  receipt = JSON.parse(item);
} catch { return; }
if (!exact || !/^[0-9a-f-]{36}$/.test(token) || token !== receipt?.nonce ||
    !['meta','tiktok'].includes(receipt.channel) ||
    !Number.isSafeInteger(receipt.at) || receipt.at > Date.now() || Date.now() - receipt.at > 30000) return;
const waitlist = receipt.form === 'lifenook' ? 'lifenook_waitlist' :
  receipt.form === 'business' ? 'business_waitlist' : null;
if (!waitlist) return;
document.querySelector('a[href="/privacy/#information-we-collect"]')?.setAttribute('href','/privacy/#' + receipt.channel);
document.querySelector('h1').textContent = 'Thanks for joining the waitlist.';
document.querySelector('#message').textContent = 'We’ll email you when there’s a relevant testing opportunity. Thanks for helping shape what we build.';
if (receipt.channel === 'meta') {
  sendMetaEvent('Lead', {content_name: waitlist});
  return;
}
if (!canMeasureLead() || location.href !== 'https://brightwell.studio/confirmed/') return;
window.addEventListener('storage', event => {
  if ((event.key === 'brightwell.tiktok.v1' || event.key === null) && !canMeasureLead()) {
    try { window.ttq?.revokeConsent?.(); } finally { location.reload(); }
  }
});
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
// The build appends the existing pixel bootstrap with one Lead instead of page().
