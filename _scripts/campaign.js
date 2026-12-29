// Only propagate recognized paid Meta tags. No cookie, storage, click ID or raw query.
  const params = new URLSearchParams(location.search);
  const tags = new URLSearchParams();
  const source = params.get('utm_source');
  const unique = key => params.getAll(key).length === 1;
  if (unique('utm_source') && unique('utm_medium') &&
      ['fb','ig','an','msg','facebook','instagram'].includes(source) &&
      params.get('utm_medium') === 'paid_social') {
    tags.set('utm_source', source);
    tags.set('utm_medium', 'paid_social');
    for (const key of ['utm_campaign','utm_id','utm_term','utm_content']) {
      if (unique(key) && /^\d{1,24}$/.test(params.get(key))) tags.set(key, params.get(key));
    }
    if (params.get('utm_campaign') === 'lifenook_beta' && unique('utm_campaign')) {
      tags.set('utm_campaign','lifenook_beta');
      if (unique('utm_term') && ['work','study'].includes(params.get('utm_term'))) tags.set('utm_term',params.get('utm_term'));
    }
    const placement = params.get('placement');
    if (unique('placement') && /^(Facebook|Instagram|Messenger|Audience_Network|Threads)(_[a-z_]{1,48})?$/i.test(placement))
      tags.set('placement', placement);
  }
  const forms = new Map([
    ['lifenook', '9NOGxX'], ['business', 'WJP9QR'],
  ]);
  const measurement = 'G-PXJM3RB9FM'; // Brightwell Studio | Signups
  const enabled = /^G-[A-Z0-9]{10,12}$/.test(measurement);
