import { addDays, mondayIndex, parseYmd, startOfWeek, ymd } from '../core/dates.js';
import { html, replaceContent } from '../core/dom.js';
import { icons, navIcons } from './icons.js';
import { tr } from './preferences.js';
import { openSheet } from './sheet.js';

function shiftMonth(day, offset) {
  const year = day.getFullYear(), month = day.getMonth() + offset;
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day.getDate(), last));
}

export async function pickDiaryDate(date, loggedDays) {
  const locale = tr('en-GB', 'de-AT');
  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
  const weekdays = tr('Mo Tu We Th Fr Sa Su', 'Mo Di Mi Do Fr Sa So').split(' ');
  const logged = tr('Logged', 'Eintrag');
  const today = ymd();
  let cursor = parseYmd(date);

  return openSheet({
    title: tr('Choose date', 'Datum wählen'), className: 'diary-calendar', navigation: 'close', settleHistory: true,
    body: html`<div class="diary-calendar-nav">
        <button type="button" class="icon-btn" data-diary-month="-1" aria-label="${tr('Previous month', 'Vorheriger Monat')}">${icons.back}</button>
        <b aria-live="polite" aria-atomic="true"></b>
        <button type="button" class="icon-btn" data-diary-month="1" aria-label="${tr('Next month', 'Nächster Monat')}">${icons.chevron}</button>
      </div>
      <div class="diary-calendar-week" aria-hidden="true">${weekdays.map(name => html`<span>${name}</span>`)}</div>
      <div class="diary-calendar-grid" role="group" aria-label="${tr('Use arrow keys to move between days', 'Mit den Pfeiltasten den Tag wechseln')}"></div>
      <div class="diary-calendar-footer">
        <small>${logged}</small>
        <button type="button" class="link-btn" data-diary-today>${navIcons.calendar}${tr('Today', 'Heute')}</button>
      </div>`,
    onMount(sheet, close) {
      const heading = sheet.querySelector('.diary-calendar-nav b');
      const grid = sheet.querySelector('.diary-calendar-grid');
      function drawMonth() {
        const month = cursor.getMonth();
        const start = startOfWeek(new Date(cursor.getFullYear(), month, 1));
        const focusDate = ymd(cursor);
        heading.textContent = monthLabel.format(cursor);
        // Keep six rows so the month arrows stay still when paging.
        replaceContent(grid, html`${Array.from({ length: 42 }, (_, i) => {
          const day = addDays(start, i), id = ymd(day);
          const hasEntry = loggedDays.has(id);
          return html`<button type="button" class="diary-calendar-day" data-diary-day="${id}"
            aria-label="${fullDate.format(day)}${hasEntry ? ', ' + logged : ''}"
            aria-pressed="${String(id === date)}" tabindex="${id === focusDate ? 0 : -1}"
            ${id === today ? html`aria-current="date"` : ''}
            ${day.getMonth() !== month ? html`data-adjacent` : ''}
            ${hasEntry ? html`data-logged` : ''}><span>${day.getDate()}</span></button>`;
        })}`);
      }

      drawMonth();
      grid.querySelector('[tabindex="0"]').focus({ preventScroll: true });
      sheet.querySelector('[data-diary-today]').onclick = () => close(ymd());
      for (const button of sheet.querySelectorAll('[data-diary-month]')) {
        button.onclick = () => {
          cursor = shiftMonth(cursor, Number(button.dataset.diaryMonth));
          drawMonth();
        };
      }
      grid.addEventListener('click', event => {
        const button = event.target.closest('[data-diary-day]');
        if (button) close(button.dataset.diaryDay);
      });
      grid.addEventListener('keydown', event => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const day = parseYmd(event.target.dataset.diaryDay);
        const weekday = mondayIndex(day.getDay());
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday, End: 6 - weekday }[event.key];
        const page = { PageUp: -1, PageDown: 1 }[event.key];
        if (step === undefined && !page) return;
        event.preventDefault();
        const next = page ? shiftMonth(day, page * (event.shiftKey ? 12 : 1)) : addDays(day, step);
        const changeMonth = next.getMonth() !== cursor.getMonth() || next.getFullYear() !== cursor.getFullYear();
        cursor = next;
        if (changeMonth) drawMonth();
        else {
          grid.querySelector('[tabindex="0"]').tabIndex = -1;
          grid.querySelector(`[data-diary-day="${ymd(cursor)}"]`).tabIndex = 0;
        }
        grid.querySelector('[tabindex="0"]').focus();
      });
    },
  });
}
