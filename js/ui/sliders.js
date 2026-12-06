// Every range slider shows how far it is filled (--fill), for the styled track in app.css.
// Screens are re-rendered often (which can reset inline styles), so after any change
// to the page every slider is checked once per frame and repainted only if needed.
const paint = (input) => {
  const min = Number(input.min || 0), max = Number(input.max || 100), value = Number(input.value);
  const fill = (max > min ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0).toFixed(2) + '%';
  if (input.style.getPropertyValue('--fill') !== fill) input.style.setProperty('--fill', fill);
};

export function initSliders() {
  let frame = 0;
  const paintAll = () => { frame = 0; document.querySelectorAll('input[type=range]').forEach(paint); };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(paintAll); };
  document.addEventListener('input', (event) => { if (event.target.matches?.('input[type=range]')) paint(event.target); });
  document.addEventListener('change', (event) => { if (event.target.matches?.('input[type=range]')) paint(event.target); });
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['value', 'min', 'max', 'style'] });
  paintAll();
}
