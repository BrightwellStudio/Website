    if (!tags.size) return;
    for (const link of document.querySelectorAll('a[href]')) {
      const url = new URL(link.href);
      if (url.origin === location.origin && url.pathname !== location.pathname &&
          /^\/(development\/((lifenook|business)\/)?)?$/.test(url.pathname) && !url.search) {
        url.search = tags.toString();
        link.relList.add('noreferrer');
        link.href = url.href;
      }
      for (const key of forms.keys()) {
        const path = '/signup/?form=' + key;
        if (url.href === location.origin + path) link.href = path + '&' + tags;
      }
    }
