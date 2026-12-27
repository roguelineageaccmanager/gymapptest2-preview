import { html, raw } from '../core/dom.js';
import { icons } from './icons.js';
import { COMMON_PLATES, cleanPlates } from '../domain/auto-warmup.js';

export function savedPlateList({plates, unit, counts}) {
  return html`<ul class="saved-plates">${plates.map(size => html`
    <li>${counts ? html`<span>${counts[size] ?? 0} × </span>` : ''}<b>${size} ${unit}</b></li>`)}
  </ul>`;
}

export function plateFields(values = [], compact = false) {
  return html`<div class="plate-options">${COMMON_PLATES.map((size,index)=>html`
    <label class="plate-option">
      <input type="checkbox" name="plate" value="${size}" ${values.includes(size)?raw('checked'):''}>
      <span class="plate-disc-slot" aria-hidden="true"><span class="plate-disc" data-size="${index}">${compact ? icons.plate : ''}</span></span><span>${size}<span class="${compact?'sr-only':''}"> kg</span></span>
    </label>`)}</div>
    <label>${compact ? html`<span class="sr-only">Other sizes in kg</span>` : 'Other sizes in kg'}
      <input class="input" name="custom" placeholder="${compact?'Other kg, e.g. 3.75':'3.75, 7.5'}" value="${values.filter(size=>!COMMON_PLATES.includes(size)).join(', ')}">
    </label>`;
}

export function readPlateFields(form) {
  const data = new FormData(form);
  const custom = String(data.get('custom')).trim().split(/[,;\s]+/).filter(Boolean).map(Number);
  if (custom.length>23 || custom.some(size=>!cleanPlates([size]).length)) return null;
  return cleanPlates([...data.getAll('plate').map(Number), ...custom]);
}
