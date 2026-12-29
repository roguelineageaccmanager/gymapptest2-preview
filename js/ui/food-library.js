import {html, render, on} from '../core/dom.js';
import {normalizeGTIN, labelProduct} from '../domain/food-diary.js';

let catalog;
const searchPhrases = new Map([['oats','oat flakes'],['haferflocken','hafer flocken']]);
const synonyms = {erdapfel:'kartoffel', erdäpfel:'kartoffel', paradeiser:'tomate', topfen:'quark', marille:'aprikose', faschiertes:'hackfleisch', karfiol:'blumenkohl'};
export function libraryFields(searchLabel, placeholder) {
  return html`<div class="food-barcode-lookup">
    <label class="field"><span>${searchLabel || 'Barcode number'}</span><input class="input" type="search" data-food-query ${searchLabel ? html`data-offline-only` : ''} placeholder="${placeholder || 'Enter barcode digits'}"></label>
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
export function mountLibrary(sheet, select, valid, {saved, missing} = {}) {
  const input = sheet.querySelector('[data-food-query]');
  if (!input) return;
  const hits = sheet.querySelector('[data-food-hits]'), status = sheet.querySelector('[data-food-source]');
  let found = [], generation = 0, searchTimer;
  input.oninput = () => {
    clearTimeout(searchTimer);
    const current = ++generation, query = input.value.trim().toLowerCase();
    render(hits,html``); status.textContent = ''; found = [];
    if (!query) return;
    if (!input.hasAttribute('data-offline-only') && /^\d+$/.test(query)) {
      if (normalizeGTIN(query)) render(hits,html`<button type="button" class="btn btn-soft" data-barcode>Look up barcode</button>`);
      else status.textContent = 'Enter a complete EAN or UPC.';
      return;
    }
    if (query.length < 2) return;
    searchTimer = setTimeout(()=>searchFoods(searchPhrases.get(query) || query,current),120);
  };
  async function searchFoods(query,current) {
    if (!valid() || generation !== current) return;
    try {
      catalog ||= fetch(new URL('../../vendor/bls-foods.json',import.meta.url))
        .then(r => {if (!r.ok) throw Error(); return r.json();})
        .then(rows => rows.map(row=>{
          const names=[row[1],row[2]].map(name=>name.toLowerCase());
          return {row,names,words:names.flatMap(name=>name.split(/[^\p{L}\p{N}]+/u))};
        }))
        .catch(error=>{catalog=null;throw error;});
      const rows = await catalog;
      if (!valid() || generation !== current) return;
      const terms = query.split(/\s+/).map(t=>synonyms[t] || t);
      const ranked=[];
      for(const {row,names,words} of rows){
        if(!terms.every(term=>words.some(word=>word.startsWith(term)) || term.length>=3 && names.some(name=>name.includes(term))))continue;
        const score=Math.max(...names.map(name=>name===query?5:name.startsWith(query)?4:0),
          terms.every(term=>words.includes(term))?3:terms.every(term=>words.some(word=>word.startsWith(term)))?2:1);
        ranked.push({row,score,english:names[1].startsWith(query)&&!names[0].startsWith(query)});
      }
      const top=ranked.sort((a,b)=>b.score-a.score || Math.min(a.row[1].length,a.row[2].length)-Math.min(b.row[1].length,b.row[2].length)).slice(0,20);
      found=top;
      render(hits,html`${top.map(({row:[,de,en,kcal],english},i)=>html`<button type="button" class="row row-btn" data-food-hit="${i}"><span class="row-main"><b>${english?en:de}</b><small>${english?de:en}</small></span>${typeof kcal==='number'?html`<span class="food-hit-kcal">${Math.round(kcal)}<small>kcal/100 g</small></span>`:''}</button>`)}`);
      const german = document.documentElement.lang.startsWith('de');
      status.textContent = found.length ? 'BLS 4.0 · Max Rubner-Institut · CC BY 4.0 · '+(german?'pro':'per')+' 100 g' :
        german ? 'Keine Treffer. Versuche einen anderen Namen.' : 'No matches. Try another name.';
    } catch { if (valid() && current === generation) status.textContent = 'Food catalogue unavailable. Enter the food below.'; }
  }
  // Enter in the search box looks the barcode up (or does nothing) instead of submitting the half-filled form.
  input.onkeydown = event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    sheet.querySelector('[data-barcode]')?.click();
  };
  on(sheet,'click','[data-food-hit]',(_,btn)=>{
    const {row,english}=found[Number(btn.dataset.foodHit)];
    const food=blsFood(row);
    if (english) food.name=row[2].slice(0,100);
    select(food);
    render(hits,html``); input.value='';
  });
  on(sheet,'click','[data-barcode]',async ()=>{
    const code = normalizeGTIN(input.value), current=++generation;
    if (!code) return;
    const own=saved?.(code);
    const showSaved = message=>{ select(own); render(hits,html``); status.textContent=message; };
    if (own && own.source!=='Open Food Facts') { showSaved('Your saved food for this barcode.'); return; }
    if (own?.packAmount) {
      showSaved('Saved product · check the amount against the pack.');
      return;
    }
    status.textContent='Looking up product…';
    let reached=false;
    try {
      const url='https://world.openfoodfacts.org/api/v3/product/'+code+'.json?fields=product_name,product_name_de,product_name_en,nutriments,nutrition_data_per,last_modified_t,brands,countries_tags,quantity,product_quantity,product_quantity_unit,serving_quantity,serving_quantity_unit,drained_weight,drained_weight_unit';
      const response=await fetch(url,{signal:AbortSignal.timeout(8000),credentials:'omit'});
      reached=true;
      // Open Food Facts answers an unknown product with 404.
      if (response.status===404) throw Object.assign(Error('missing'),{missing:true});
      if (response.status===429) throw Error('Too many product lookups right now. Try again in a minute, or enter the values below.');
      if (!response.ok) throw Error('The product database isn’t answering. Try again, or enter the values below.');
      const {product}=await response.json();
      if (!product) throw Object.assign(Error('missing'),{missing:true});
      let row;
      try { row=labelProduct(product,code); } catch { throw Object.assign(Error('incomplete'),{missing:true,partial:product}); }
      if (valid() && current===generation) {select(row);render(hits,html``);status.textContent=(row.kcalCorrected!=null?'Calories corrected from '+row.kcalCorrected+' to '+row.kcal+' kcal: the database entry didn’t match its own kJ value. ':'')+'Open Food Facts · ODbL · check against the pack.';}
    } catch(error) {
      if(!valid() || current!==generation)return;
      if(own) { showSaved('Saved product · enter the amount from the pack.'); return; }
      if(error.missing){
        const name=error.partial?.product_name_de||error.partial?.product_name||'';
        status.textContent=(error.partial?'Barcode '+code+' found, but without nutrition values.':'Barcode '+code+' read, but this product isn’t in Open Food Facts yet.')+' Scan its nutrition label or enter the values. It’s saved for next time.';
        missing?.(code,name,error.partial);
        return;
      }
      status.textContent=reached||error.message.startsWith('Too many')?error.message:'No connection to the product database. Check your internet and try again, or enter the values below.';
    }
  });
}
