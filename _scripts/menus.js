// Keep the native details controls functional without JS, too.
document.addEventListener('DOMContentLoaded', () => {
  const menus = document.querySelectorAll('header details.follow, header details.look');
  const closeExcept = target => {
    for (const menu of menus) if (!menu.contains(target)) menu.open = false;
  };
  document.addEventListener('click', e => {
    closeExcept(e.target);
    const details = e.target.closest('details.follow, details.look');
    if (details && e.target.closest('a, #lighting')) {
      details.open = false;
      if (e.target.closest('#lighting')) {
        document.querySelector('#light-panel')?.addEventListener('close',
          () => details.querySelector('summary').focus(), {once:true});
      }
    }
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
