const leadKey = 'brightwell.pendingLead';
function canMeasureLead() {
  try {
    return location.origin === 'https://brightwell.studio' && window.self === window.top &&
      navigator.globalPrivacyControl !== true && navigator.doNotTrack !== '1' &&
      localStorage.getItem('brightwell.tiktok.v1') === 'allow' &&
      sessionStorage.getItem('brightwell.tiktok.v1') !== 'deny';
  } catch { return false; }
}
