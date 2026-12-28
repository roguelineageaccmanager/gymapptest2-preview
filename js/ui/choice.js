// App-owned single-choice controls, sharing the sheet's focus/Back behaviour.
import { html, on, render } from '../core/dom.js';
import { openSheet } from './sheet.js';
import { icons } from './icons.js';

// attention: a choice still to make (like an attachment): the field pulses with a "!".
export function choiceField({ label, value, field, context = '', id = '', attention = '', disabled = false, artwork = '' }) {
  return html`<div class="field compact${attention ? ' needs-pick' : ''}"><span>${label}${attention ? html`<span class="attn-pop attn-pulse" aria-hidden="true" title="${attention}">!</span>` : ''}</span>
    <button type="button" class="input choice-trigger"${id ? html` id="${id}"` : ''} ${disabled ? html`disabled` : ''} data-choice="${field}" data-field="${field}" aria-label="${label}${context ? ' for ' + context : ''}: ${value}" aria-haspopup="dialog" aria-expanded="false">
      ${artwork ? html`<span class="choice-illustrated">${artwork}<span>${value}</span></span>` : html`<span>${value}</span>`}
      <span class="choice-chevron" aria-hidden="true">${icons.chevron}</span>
    </button></div>`;
}

export async function chooseOption({ trigger, title, subtitle = '', options, selected, layout = 'list', className = '', navigation = 'auto', onPreview, detail }) {
  if (trigger.getAttribute('aria-expanded') === 'true') return null;
  trigger.setAttribute('aria-expanded', 'true');
  try {
    return await openSheet({
      title, subtitle, className: 'choice-sheet ' + className, navigation, settleHistory: true,
      body: html`${detail ? html`<div data-choice-detail>${detail(selected)}</div>` : ''}<div class="choice-options choice-${layout}" role="listbox" aria-label="${title}">
        ${options.map((option, i) => html`<button type="button" class="choice-option${option.wide ? ' setup-wide' : ''}" role="option" aria-selected="${option.value === selected ? 'true' : 'false'}" data-choice-index="${i}" tabindex="${option.value === selected ? '0' : '-1'}"${option.value === selected ? html` autofocus` : ''}>
          ${option.badge ? html`<span class="choice-badge" aria-hidden="true">${option.badge}</span>` : ''}
          <span class="choice-copy"><b>${option.label}</b>${option.description ? html`<small>${option.description}</small>` : ''}</span>
          ${layout === 'schedule' ? '' : html`<span class="choice-check" aria-hidden="true">${icons.check}</span>`}
        </button>`)}
      </div>
      ${onPreview ? html`<button type="button" class="btn btn-soft btn-block" data-choice-preview>${icons.image} <span>Exercise guide</span></button>` : ''}`,
      onMount(sheet, close) {
        const buttons = [...sheet.querySelectorAll('[data-choice-index]')];
        const current = buttons.find(b => b.getAttribute('aria-selected') === 'true') || buttons[0];
        if (current) {
          current.tabIndex = 0;
          current.setAttribute('autofocus', '');
          requestAnimationFrame(() => current.scrollIntoView({ block: 'nearest' }));
        }
        buttons.forEach((button, i) => button.addEventListener('click', () => close(options[i].value)));
        if (detail) {
          const panel = sheet.querySelector('[data-choice-detail]');
          for (const [i,button] of buttons.entries()) {
            const show = () => render(panel,detail(options[i].value));
            button.addEventListener('pointerenter',event => { if (event.pointerType === 'mouse') show(); });
            button.addEventListener('focus',() => { if (button.matches(':focus-visible')) show(); });
          }
        }
        const preview = sheet.querySelector('[data-choice-preview]');
        if (preview && current) {
          let index = +current.dataset.choiceIndex;
          const label = () => { preview.querySelector('span').textContent = 'Preview ' + options[index].label; };
          label();
          sheet.addEventListener('focusin', ({target}) => {
            if (!target.matches('[data-choice-index]')) return;
            index = +target.dataset.choiceIndex; label();
          });
          preview.addEventListener('click', () => onPreview(options[index].value, preview));
        }
        // The app's shared listbox keyboard handler supplies arrows/Home/End;
        // options activate with Enter/Space, so navigating can be cancelled.
      },
    });
  } finally {
    trigger.setAttribute('aria-expanded', 'false');
  }
}

// Keep the form value and the visible trigger together, including in child sheets.
export function formChoice(label, name, pairs, selected, attrs = '', disabled = false) {
  const options = pairs.map(([value, text]) => ({ value: String(value), label: text }));
  const current = options.find(o => o.value === String(selected)) || options[0];
  return html`<div class="form-choice" data-options="${JSON.stringify(options)}" data-label="${label}">
    <input type="hidden" name="${name}" value="${current.value}"${disabled ? html` disabled` : ''}${attrs}>
    ${choiceField({ label, value: current.label, field: 'form', disabled })}
  </div>`;
}

// Let a sheet decorate its options without serializing icons in data attributes.
const formPickers = new WeakMap();
export function setFormPicker(form, picker) {
  formPickers.set(form, picker);
}

export function initFormChoices() {
  on(document, 'click', '.form-choice [data-choice=form]', async (_, trigger) => {
    const group = trigger.closest('.form-choice');
    const input = group.querySelector('input');
    const { label, options: source } = group.dataset;
    const options = JSON.parse(source);
    const selected = input.value;
    const pick = formPickers.get(trigger.form) || chooseOption;
    const value = await pick({ trigger, title: label, options, selected });
    if (value == null || !group.isConnected || input.disabled || input.value !== selected || source !== group.dataset.options) return;
    const text = options.find(o => o.value === value).label;
    trigger.firstElementChild.textContent = text;
    trigger.setAttribute('aria-label', label + ': ' + text);
    input.value = value;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
