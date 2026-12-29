// Size overlays to the visible viewport and keep the focused field above the IME.
export function initKeyboard() {
  const root = document.documentElement;
  const ios = root.hasAttribute('data-ios-web');
  const banner = document.getElementById('updateNotice');
  if (banner && typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      const height = banner.offsetHeight;
      root.style.setProperty('--update-banner-stack', height ? `${height + 8}px` : '0px');
    }).observe(banner);
  }
  const viewport = window.visualViewport;
  let fullHeight = window.innerHeight, frame = 0, reveal = false, keyboard = false;
  const editable = () => document.activeElement?.matches('input:not([type=checkbox]):not([type=radio]):not([type=color]):not([type=file]):not([type=range]):not([type=button]):not([type=submit]), textarea, [contenteditable=true]');
  // follow=false (the visible area scrolled): only sizes change; the field isn't pulled
  // back into view, or it would fight the person's own scrolling.
  const update = (follow = false) => {
    reveal ||= follow;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const ensureVisible = reveal;
      reveal = false;
      // Some Android WebViews resize innerHeight before visualViewport catches up.
      // On iOS innerHeight may still describe the launch screen. Using the
      // smaller of the two would double-count the browser's bottom inset.
      const visibleHeight = viewport?.height || window.innerHeight;
      const height = ios ? visibleHeight : Math.min(window.innerHeight, visibleHeight);
      const top = viewport?.offsetTop || 0;
      // While typing, remember the height without the keyboard; otherwise follow the window (it may have been resized).
      const field = editable() ? document.activeElement : null;
      fullHeight = field || keyboard ? Math.max(fullHeight, height, window.innerHeight) : Math.max(height, window.innerHeight);
      root.style.setProperty('--view-height', height + 'px');
      root.style.setProperty('--view-top', top + 'px');
      keyboard = !!(field || keyboard) && fullHeight - height > 120 && (!viewport || viewport.scale === 1);
      document.body.classList.toggle('keyboard-open', keyboard);
      if (ios && viewport) {
        const bottom = viewport.scale === 1 && !keyboard ? Math.max(0, root.clientHeight - top - height) : 0;
        root.style.setProperty('--ios-bottom-offset', bottom + 'px');
      }
      // Sheets keep their full size and place while typing; their content scrolls above the keyboard instead.
      root.style.setProperty('--full-height', fullHeight + 'px');
      root.style.setProperty('--keyboard-height', keyboard ? Math.max(0, fullHeight - height) + 'px' : '0px');
      if (!keyboard || !field || !ensureVisible) return;
      const bounds = field.getBoundingClientRect();
      const container = field.closest('.sheet-body, .session-scroll');
      const box = container?.getBoundingClientRect();
      const workout = container?.matches('.session-scroll');
      const header = document.querySelector(workout ? '.session-top' : '.page.active .editor-top')?.getBoundingClientRect();
      const upper = Math.max(top + 16, (box?.top ?? 0) + 8, (workout || !box) && header ? header.bottom + 8 : 0);
      const dock = workout && keyboard ? document.querySelector('.session-dock')?.getBoundingClientRect() : null;
      const lower = Math.min(top + height - 20, box ? box.bottom - 8 : Infinity, dock?.height ? dock.top - 16 : Infinity);
      if (lower <= upper) return;
      const delta = bounds.height > lower - upper ? bounds.top - upper
        : bounds.bottom > lower ? bounds.bottom - lower : bounds.top < upper ? bounds.top - upper : 0;
      if (Math.abs(delta) > 2) {
        if (container) container.scrollTop += delta;
        else window.scrollBy({top:delta,behavior:'instant'});
      }
    });
  };
  if (ios && viewport) {
    // Safari can finish sizing the viewport after the splash disappears or
    // a page is restored without firing resize. Measure again after paint.
    let pending = 0;
    const settle = () => {
      if (document.hidden || pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        update();
      });
    };
    window.addEventListener('gym:startup-ready', settle, {once:true});
    window.addEventListener('pageshow', settle);
    document.addEventListener('visibilitychange', settle);
  }
  viewport?.addEventListener('resize', () => update(true));
  viewport?.addEventListener('scroll', () => update());
  window.addEventListener('resize', () => update(true));
  window.addEventListener('orientationchange', () => { fullHeight = window.innerHeight; update(); });
  document.addEventListener('focusin', () => update(true));
  document.addEventListener('focusout', () => update());
  update();
}
