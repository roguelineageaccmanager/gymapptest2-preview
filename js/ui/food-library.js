import {html, render, on} from '../core/dom.js';
import {normalizeGTIN, labelProduct} from '../domain/food-diary.js';

export function libraryFields(tr) {
  return html`<div class="food-barcode-lookup">
    <label class="field"><span>${tr('Barcode number','Barcodenummer')}</span>
      <input class="input" type="text" inputmode="numeric" enterkeyhint="search" autocomplete="off" data-food-query placeholder="${tr('Enter barcode digits','Ziffern eingeben')}">
    </label>
    <div data-food-hits></div><p class="muted small" data-food-source role="status"></p>
  </div>`;
}

// BLS marks some amounts as traces or below the detection limit. Keep them
// unknown in the diary while preserving measured zeros.
export function blsFood([sourceId,name,,kcal,protein,carbs,fat,kJ,fiber,saturatedFat,saltGrams]) {
  const numeric = v=>Number.isFinite(v) ? v : null;
  return {
    name:name.slice(0,100), sourceId, source:'BLS 4.0', gramsPerServing:100, portions:1,
    kcal:numeric(kcal), protein:numeric(protein), carbs:numeric(carbs), fat:numeric(fat),
    kJ, fiber:numeric(fiber), saturatedFat:numeric(saturatedFat), saltGrams:numeric(saltGrams),
    carbDefinition:'available',
  };
}

// saved(code): a food this person already saved for the barcode; missing(code): called when
// the barcode is valid but no product is known, so the person can read the label or type it.
// Call the returned function when replacing a photo or closing the editor.
export function mountLibrary(sheet, select, valid, {saved, missing, tr}) {
  const input = sheet.querySelector('[data-food-query]');
  if (!input) return () => {};
  const hits = sheet.querySelector('[data-food-hits]'), status = sheet.querySelector('[data-food-source]');
  let pending;
  function cancelLookup() {
    if (!pending) return;
    pending.abort();
    pending = null;
    status.textContent = '';
  }
  input.oninput = () => {
    cancelLookup();
    const query = input.value.trim(), code = normalizeGTIN(query);
    render(hits,code ? html`<button type="button" class="btn btn-soft" data-barcode>${tr('Look up barcode','Barcode nachschlagen')}</button>` : html``);
    status.textContent = query && !code ? tr('Enter a complete EAN or UPC.','Vollständige EAN oder UPC eingeben.') : '';
  };
  // Enter looks up the code without submitting the food form.
  input.onkeydown = event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    hits.querySelector('[data-barcode]')?.click();
  };
  on(sheet,'click','[data-barcode]',async ()=>{
    const code = normalizeGTIN(input.value);
    if (!code || !valid()) return;
    cancelLookup();
    const own=saved?.(code);
    const showSaved = message=>{ select(own); render(hits,html``); status.textContent=message; };
    if (own && own.source!=='Open Food Facts') { showSaved(tr('Your saved food for this barcode.','Dein gespeicherter Eintrag für diesen Barcode.')); return; }
    if (own?.packAmount) {
      showSaved(tr('Saved product · check the amount against the pack.','Gespeichert · Menge mit der Packung abgleichen.'));
      return;
    }
    const request = new AbortController();
    pending = request;
    status.textContent=tr('Looking up product…','Produkt wird gesucht…');
    let reached=false;
    try {
      const url='https://world.openfoodfacts.org/api/v3/product/'+code+'.json?fields=product_name,product_name_de,product_name_en,nutriments,nutrition_data_per,last_modified_t,brands,countries_tags,quantity,product_quantity,product_quantity_unit,serving_quantity,serving_quantity_unit,drained_weight,drained_weight_unit';
      const signal=AbortSignal.any([request.signal,AbortSignal.timeout(8000)]);
      const response=await fetch(url,{signal,credentials:'omit'});
      reached=true;
      // Open Food Facts answers an unknown product with 404.
      if (response.status===404) throw Object.assign(Error('missing'),{missing:true});
      if (response.status===429) throw Error(tr('Try again in a minute or enter values manually.','Versuche es gleich erneut oder gib die Werte selbst ein.'));
      if (!response.ok) throw Error(tr('The product database isn’t answering. Try again or enter values manually.','Die Datenbank antwortet nicht. Erneut versuchen oder Werte selbst eingeben.'));
      const {product}=await response.json();
      if (pending!==request || !valid()) return;
      if (!product) throw Object.assign(Error('missing'),{missing:true});
      let row;
      try { row=labelProduct(product,code); } catch { throw Object.assign(Error('incomplete'),{missing:true,partial:product}); }
      select(row);
      render(hits,html``);
      status.textContent=(row.kcalCorrected!=null?tr('Based on kJ, corrected '+row.kcalCorrected+' to '+row.kcal+' kcal. ','Nach kJ von '+row.kcalCorrected+' auf '+row.kcal+' kcal korrigiert. '):'')+
        'Open Food Facts · ODbL · '+tr('Check against the pack.','Mit der Packung abgleichen.');
    } catch(error) {
      if(pending!==request || !valid())return;
      if(own) { showSaved(tr('Saved product · enter the amount from the pack.','Gespeichert · Menge von der Packung eingeben.')); return; }
      if(error.missing){
        render(hits,html``);
        const name=tr(error.partial?.product_name_en,error.partial?.product_name_de)||error.partial?.product_name||error.partial?.product_name_de||error.partial?.product_name_en||'';
        status.textContent=tr('No nutrition data. Scan the label or enter the values.','Keine Nährwerte gefunden. Etikett scannen oder Werte eingeben.');
        missing?.(code,name,error.partial);
        return;
      }
      status.textContent=reached?error.message:tr('No connection. Retry or enter values manually.','Keine Verbindung. Erneut versuchen oder Werte eingeben.');
    } finally {
      if(pending===request)pending=null;
    }
  });
  return cancelLookup;
}
