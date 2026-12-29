    if (!tags.size) return;
    for (const link of document.querySelectorAll('a[href]')) {
      const url = new URL(link.href);
      if (url.origin === location.origin && !url.pathname.includes('/business/') && url.pathname !== location.pathname &&
          /^\/(development\/((lifenook|business)\/)?)?$/.test(url.pathname) && !url.search) {
        url.search = tags.toString();
        link.href = url.href;
      }
      for (const [key,id] of forms) {
        if (url.href === 'https://tally.so/r/' + id)
          link.href = enabled ? '/signup/?form=' + key + '&' + tags : url.href + '?' + tags;
      }
    }
