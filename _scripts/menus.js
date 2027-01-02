// Keep the native details controls functional without JS, too.
document.addEventListener('DOMContentLoaded', () => {
  const menus = document.querySelectorAll('header details.follow');
  const closeExcept = target => {
    for (const menu of menus) if (!menu.contains(target)) menu.open = false;
  };
  document.addEventListener('click', e => {
    closeExcept(e.target);
    const details = e.target.closest('details.follow');
    if (details && e.target.closest('a')) details.open = false;
  });
  document.addEventListener('focusin', e => closeExcept(e.target));
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    for (const menu of menus) if (menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
});

// Identical, tracking-independent navigation on marketing and policy pages.
document.documentElement.classList.add('js');
document.addEventListener('DOMContentLoaded', () => {
  const one = selector => document.querySelector(selector);
  const menuButton = one('#menu-button');
  function setMenu(open) {
    menuButton.setAttribute('aria-expanded', String(open));
    one('#menu').classList.toggle('open', open);
  }
  menuButton.addEventListener('click', () => {
    const open = !one('#menu').classList.contains('open');
    setMenu(open);
    if (open) one('#menu a').focus({preventScroll: true});
  });
  document.addEventListener('focusin', event => {
    if (!event.target.closest('.nav-inner')) setMenu(false);
  });
  document.addEventListener('click', event => {
    if (!menuButton.contains(event.target)) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && one('#menu').classList.contains('open')) {
      setMenu(false);
      menuButton.focus();
    }
  });
  matchMedia('(max-width: 1060px)').addEventListener('change', () => setMenu(false));
  if (!document.body.classList.contains('policy')) return;
  const root = document.documentElement, reduce = matchMedia('(prefers-reduced-motion: reduce)'), motion = one('#motion');
  const update = () => {
    motion.disabled = reduce.matches;
    motion.dataset.off = String(reduce.matches || root.dataset.paused === 'true');
    motion.title = reduce.matches ? 'Reduced motion is on' : motion.dataset.off === 'true' ? 'Play motion' : 'Pause motion';
    motion.setAttribute('aria-label', motion.title);
  };
  try { root.dataset.paused = String(localStorage.getItem('brightwell.pauseMotion') === 'yes'); } catch {}
  motion.addEventListener('click', () => {
    root.dataset.paused = String(root.dataset.paused !== 'true');
    try {localStorage.setItem('brightwell.pauseMotion',root.dataset.paused === 'true' ? 'yes' : 'no');} catch {}
    update();
  });
  reduce.addEventListener('change',update);
  update();
});
