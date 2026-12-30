import {html, on, render} from '../core/dom.js';
import {analyzeFood,checkFoodVision} from '../cloud/food-vision.js';
import {icons} from './icons.js';
import {tr} from './preferences.js';
import {packageCanvas} from './package-scan.js';

// The global toast waits behind a modal. Announce failed taps in the active sheet.
export function foodUnavailable(sheet){
  const message=navigator.onLine===false ? tr('No internet connection','Keine Internetverbindung')
    : tr('This is unavailable right now','Derzeit nicht verfügbar');
  const old=sheet.querySelector('[data-food-toast]');
  old?.remove();
  const notice=document.createElement('div');
  notice.className='food-toast';
  notice.dataset.foodToast='';
  notice.setAttribute('role','status');
  sheet.append(notice);
  notice.textContent=message;
  setTimeout(()=>notice.remove(),2400);
}

function prompt(kind){
  if(kind==='meal')return tr('Show your meal or drink, including the portion size.','Zeige dein Essen oder Getränk und die Portionsgröße.');
  if(kind==='label')return tr('Keep the full nutrition table in frame.','Zeige die gesamte Nährwerttabelle.');
  return tr('Include the numbers below the barcode.','Zeige auch die Ziffern unter dem Barcode.');
}

export function scanFields(kind){
  return html`<section class="food-scan-panel">
    <div class="food-scan-intro"><span class="food-scan-mark">${icons[kind==='meal'?'mealLens':kind]}</span>
      <p data-scan-prompt>${prompt(kind)}</p></div>
    <div class="package-preview" data-package-preview hidden>
      <canvas class="package-crop-photo" aria-label="${tr('Selected photo','Ausgewähltes Foto')}"></canvas>
      <div class="scan-tools">
        <button type="button" class="link-btn" data-rotate-package>${icons.rotate}${tr('Rotate','Drehen')}</button>
        <button type="button" class="link-btn" data-crop-package>${icons.crop}${tr('Crop','Zuschneiden')}</button>
        <button type="button" class="link-btn" data-reset-package>${tr('Reset','Zurücksetzen')}</button>
      </div>
      <p data-crop-hint hidden></p>
    </div>
    <input hidden type="file" accept="image/*" data-package-file>
    <div class="food-scan-actions">
      <button type="button" class="btn btn-soft" data-package-camera>${icons.camera} ${tr('Take photo','Kamera')}</button>
      <button type="button" class="btn btn-soft" data-package-choose>${icons.image} ${tr('Choose photo','Mediathek')}</button>
    </div>
    <div data-scan-send hidden>
      ${kind==='meal'?html`<label class="field"><span>${tr('Meal notes','Notizen')}</span><input class="input" data-scan-note maxlength="300" placeholder="${tr('e.g. 250 ml from a 1 L carton','z. B. 250 ml aus einer 1-L-Packung')}"></label>`:''}
      <small class="muted">${tr('Scanning sends this photo to Gemini.','Beim Scannen wird dieses Foto an Gemini gesendet.')}</small>
      <button type="button" class="btn btn-primary btn-block" data-read-gemini>${icons.send} ${tr('Scan','Scannen')}</button>
    </div>
    <p class="muted small" role="status" data-package-status></p>
    <button type="button" class="link-btn" data-scan-retry hidden>${icons.rotate}${tr('Retry','Erneut versuchen')}</button>
  </section>`;
}

// Decoding and framing are local. Only the Scan button uploads the photo.
export function mountScanner(sheet,{mode,signal,valid,camera,context,onScan,clearResult}){
  const find=name=>sheet.querySelector('['+name+']');
  const panel=find('data-package-preview'), canvas=panel.querySelector('canvas'), status=find('data-package-status');
  const hint=find('data-crop-hint'), retry=find('data-scan-retry'), send=find('data-read-gemini');
  const section=panel.closest('section'), tools=section.querySelector('.food-scan-actions');
  let kind=mode, file, crop, first, turns=0, generation=0, request;
  const active=()=>!signal.aborted && !section.hidden && sheet.isConnected && valid();
  function invalidate(){
    request?.abort();
    request=null;
    generation++;
    send.disabled=true;
    first=null;
    hint.hidden=true;
    retry.hidden=true;
    status.textContent='';
  }
  signal.addEventListener('abort',invalidate,{once:true});
  async function connect(force=false){
    const state=await checkFoodVision(force);
    if(!active())return;
    const ready=state==='ready';
    tools.hidden=!ready;
    retry.hidden=ready || state==='signedOut' || state==='disabled';
    find('data-scan-send').hidden=!ready||panel.hidden;
    status.textContent=ready?'':state==='signedOut'?tr('Sign in to scan with Gemini.','Zum Scannen mit Gemini anmelden.'):
      state==='offline'?tr('Go online to scan with Gemini.','Zum Scannen brauchst du Internet.'):
      tr('Gemini isn’t connected.','Gemini ist nicht verbunden.');
  }
  tools.hidden=true;
  void connect();
  retry.onclick=()=>connect(true);
  async function draw(){
    invalidate();
    const id=generation;
    try{
      const source=await packageCanvas(file,crop,turns,720);
      if(!active() || generation!==id)return;
      canvas.width=source.width;canvas.height=source.height;
      canvas.getContext('2d').drawImage(source,0,0);
      panel.hidden=false;
      find('data-scan-send').hidden=false;
      send.disabled=false;
    }catch(error){
      if(active() && generation===id){
        panel.hidden=true;
        find('data-scan-send').hidden=true;
        status.textContent=error.message;
      }
    }
  }
  function select(photo){
    if(!photo || !active())return;
    clearResult(kind);
    file=photo;crop=null;turns=0;
    void draw();
  }
  find('data-package-camera').onclick=async()=>select(await camera(kind));
  const input=find('data-package-file');
  find('data-package-choose').onclick=()=>input.click();
  input.onchange=()=>{select(input.files[0]);input.value='';};
  find('data-rotate-package').onclick=()=>{turns=(turns+1)%4;void draw();};
  find('data-reset-package').onclick=()=>{turns=0;crop=null;void draw();};
  find('data-crop-package').onclick=()=>{
    if(!hint.hidden){void draw();return;}
    invalidate();
    hint.textContent=tr('Tap two opposite corners.','Tippe auf zwei gegenüberliegende Ecken.');
    hint.hidden=false;
  };
  canvas.onclick=event=>{
    if(hint.hidden)return;
    const rect=canvas.getBoundingClientRect();
    let x=(event.clientX-rect.left)/rect.width,y=(event.clientY-rect.top)/rect.height;
    for(let i=0;i<turns;i++)[x,y]=[y,1-x];
    const parent=crop||{x:0,y:0,w:1,h:1};
    x=parent.x+x*parent.w;y=parent.y+y*parent.h;
    if(!first){first={x,y};hint.textContent=tr('Tap the opposite corner.','Tippe auf die gegenüberliegende Ecke.');return;}
    const w=Math.abs(x-first.x),h=Math.abs(y-first.y);
    if(w<.01||h<.01)return;
    crop={x:Math.min(x,first.x),y:Math.min(y,first.y),w,h};
    void draw();
  };
  // Unknown barcode. Let the user photograph the table on the same product.
  on(sheet,'click','[data-barcode-label]',()=>{
    invalidate();
    kind='label';file=null;
    panel.hidden=true;find('data-scan-send').hidden=true;
    find('data-scan-prompt').textContent=prompt(kind);
    render(section.querySelector('.food-scan-mark'),icons.label);
    clearResult(kind);
    section.scrollIntoView({block:'start'});
    void connect(true);
  });
  send.onclick=async()=>{
    if(!file || !active() || send.disabled || !hint.hidden)return;
    if(!navigator.onLine){foodUnavailable(sheet);return;}
    clearResult(kind);
    retry.hidden=true;
    const id=++generation, controller=new AbortController();
    request=controller;send.disabled=true;
    const current=()=>active() && id===generation && !controller.signal.aborted;
    status.textContent=tr('Reading photo…','Foto wird gelesen…');
    try{
      if(await checkFoodVision()!=='ready')throw Error(tr('Gemini isn’t connected.','Gemini ist nicht verbunden.'));
      if(!current())return;
      const frame=await packageCanvas(file,crop,turns,1568);
      if(!current())return;
      const note=find('data-scan-note')?.value.trim()||'';
      const result=await analyzeFood(frame,kind,note,controller.signal,kind==='meal'?context(note):'');
      if(!current())return;
      request=null;
      status.textContent=onScan(kind,result)||'';
    }catch(error){
      if(current()){
        if(!navigator.onLine)foodUnavailable(sheet);
        status.textContent=error.message || tr('Try a clearer photo.','Versuche ein schärferes Foto.');
      }
    }finally{
      if(current()){request=null;send.disabled=false;}
    }
  };
}
