    forms.set('lifenook-beta','BEZ461');
    forms.set('business-pilot','kb5agZ');
    const frame = document.querySelector('#signup-frame');
    const key = params.get('form');
    if (!unique('form') || !forms.has(key)) {
      // With scripting disabled, the two fallback links still reach the published forms.
      for (const link of document.querySelectorAll('#alternatives [data-form]')) {
        link.href = '/signup/?form=' + link.dataset.form;
      }
      return;
    }
    const id = forms.get(key);
    // Exact waitlist-specific YouTube links only. Keep these labels out of GA4 and ad measurement.
    const campaign = key === 'business' ? 'shop_shorts' : key === 'lifenook' ? 'channel' : null;
    const referral = 'utm_source=youtube&utm_medium=organic_social&utm_campaign=' + campaign;
    const viaYouTube = campaign && location.pathname === '/signup/' && !location.hash &&
      location.search === '?form=' + key + '&' + referral;
    const tallyTags = viaYouTube ? referral : tags.toString();
    if (viaYouTube) document.querySelector('#youtube-note').hidden = false;
    // Only these two forms use the dark Tally palette. Never reload a form to switch colors.
    if (key === 'lifenook' || key === 'business') frame.className = 'waitlist';
    const clean = new URL('/signup/',location.origin);
    clean.searchParams.set('form',key);
    new URLSearchParams(tallyTags).forEach((value,name) => clean.searchParams.set(name,value));
    const viaMeta = ['lifenook','business'].includes(key) && location.pathname === '/signup/' && !location.hash && location.search === '?form=' + key + '&via=meta';
    const viaTikTok = (key === 'lifenook' || key === 'business') &&
      location.pathname === '/signup/' && !location.hash &&
      location.search === '?form=' + key + '&via=tiktok';
    // Discard any unexpected parameters before loading third-party resources.
    history.replaceState(null,'',clean.href);
    const title = {
      lifenook:'Your LifeNook waitlist', business:'Small business software waitlist',
      'lifenook-beta':'Your LifeNook beta application', 'business-pilot':'Business pilot application'
    }[key];
    document.title = title + ' | Brightwell Studio';
    frame.title = title + ' form hosted by Tally';
    document.querySelector('#signup-title').textContent = title;
    document.querySelector('#alternatives').hidden = true;
    document.querySelector('#signup').hidden = false;
    document.querySelector('#direct').href = 'https://tally.so/r/' + id + (tallyTags ? '?' + tallyTags : '');
    const consent = document.querySelector('#analytics');
    const analyticsAllowed = () => navigator.globalPrivacyControl !== true && navigator.doNotTrack !== '1';
    const eligible = enabled && location.origin === 'https://brightwell.studio' &&
      tags.size > 0 && analyticsAllowed();
    document.querySelector('#choice').hidden = !eligible;
    const share = document.querySelector('#share-lead');
    if (viaMeta) {
      const copy = document.querySelector('#lead-choice span');
      copy.firstChild.textContent = 'Optional. Share this completed signup and the waitlist name with Meta for ad measurement. ';
      copy.querySelector('a').href = '/privacy/#meta';
    }
    const permitted = () => viaMeta ? metaAllowed() : canMeasureLead();
    let completed = false;
    if (viaTikTok || viaMeta) {
      // This choice covers only this submission. Never restore it from form history.
      const label = document.querySelector('#lead-choice');
      const reset = () => {
        share.checked = false;
        label.hidden = completed || !permitted();
      };
      reset();
      window.addEventListener('pageshow', event => { if (event.persisted) reset(); });
      window.addEventListener('storage', event => {
        if (event.key === (viaMeta ? metaPreference : 'brightwell.tiktok.v1') || event.key === null) reset();
      });
    }
    window.addEventListener('message', event => {
      if (completed || ((viaTikTok || viaMeta) && !event.isTrusted) || event.origin !== 'https://tally.so' || event.source !== frame.contentWindow) return;
      let message;
      try { message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; }
      catch { return; }
      if (message?.event !== 'Tally.FormSubmitted' || message.payload?.formId !== id ||
          typeof message.payload.id !== 'string' || !message.payload.id.trim()) return;
      completed = true;
      consent.disabled = true;
      if (viaTikTok || viaMeta) {
        share.disabled = true;
        if (share.checked && permitted()) {
          // A short-lived, single-use handoff, unrelated to Tally's respondent or submission IDs.
          // The fragment stays in this tab and is removed before loading the pixel.
          try {
            const nonce = crypto.randomUUID();
            sessionStorage.setItem(leadKey, JSON.stringify({nonce, form:key, channel:viaMeta ? 'meta' : 'tiktok', at:Date.now()}));
            location.replace('/confirmed/#' + nonce);
          } catch { /* Storage blocked. Tally's confirmation remains available. */ }
        }
        return;
      }
      if (!eligible || !consent.checked || !analyticsAllowed()) return;
      // Never put the Tally payload, respondent ID or answers into the Google data layer.
      window.dataLayer = [];
      function gtag() { window.dataLayer.push(arguments); }
      gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'});
      gtag('js',new Date());
      gtag('config',measurement,{
        send_page_view:false, page_location:clean.href, page_referrer:'',
        allow_google_signals:false, allow_ad_personalization_signals:false,
        cookie_expires:0, cookie_path:'/signup/', cookie_domain:'none'
      });
      gtag('event','generate_lead',{send_to:measurement,signup_form:key,lead_source:tags.get('utm_source')});
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurement;
      document.head.append(script);
    });
    frame.src = 'https://tally.so/embed/' + id + '?alignLeft=1' + (tallyTags ? '&' + tallyTags : '');
