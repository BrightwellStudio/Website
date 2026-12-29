    forms.set('lifenook-beta','BEZ461');
    forms.set('business-pilot','kb5agZ');
    const frame = document.querySelector('#signup-frame');
    const key = params.get('form');
    if (!unique('form') || !forms.has(key)) return;
    const id = forms.get(key);
    const clean = new URL('/signup/',location.origin);
    clean.searchParams.set('form',key);
    tags.forEach((value,name) => clean.searchParams.set(name,value));
    // Discard any unexpected parameters before loading third-party resources.
    history.replaceState(null,'',clean.href);
    document.querySelector('#alternatives').hidden = true;
    document.querySelector('#signup').hidden = false;
    document.querySelector('#direct').href = 'https://tally.so/r/' + id + (tags.size ? '?' + tags : '');
    const consent = document.querySelector('#analytics');
    const eligible = enabled && location.origin === 'https://brightwell.studio' &&
      tags.size > 0 && navigator.globalPrivacyControl !== true && navigator.doNotTrack !== '1';
    document.querySelector('#choice').hidden = !eligible;
    let completed = false;
    window.addEventListener('message', event => {
      if (completed || event.origin !== 'https://tally.so' || event.source !== frame.contentWindow) return;
      let message;
      try { message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; }
      catch { return; }
      if (message?.event !== 'Tally.FormSubmitted' || message.payload?.formId !== id || !message.payload.id) return;
      completed = true;
      consent.disabled = true;
      if (!eligible || !consent.checked) return;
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
    frame.src = 'https://tally.so/embed/' + id + '?alignLeft=1' + (tags.size ? '&' + tags : '');
