// Run from the private lab only. Uses a fresh, isolated Preview demo profile.
// The app's server remains unchanged. Only the exact, tagged synthetic images are fulfilled in memory.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const work = path.resolve(__dirname, '../../../../..');
const app = process.env.PREVIEW_ART_TREE || path.join(work,'preview-art-2');
const {chromium} = require(require.resolve('playwright', {paths:[__dirname, path.join(work,'row-art-b855e19f')]}));
const smoke = process.argv.includes('--test-routes');
const out = path.join(__dirname, 'phones');
const pinned = '3f979edb7c27f686df04e986e62803755a24ee84';
const git = (...args) => execFileSync('git',args,{cwd:app,windowsHide:true});
const slug = id => id.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const assigned = require('../assignment.json');
const queue = require('./queue.json');
const targets = [1,11,34,58,69,123].map(n=>{
  const {id,key} = queue.find(r => r.n===n);
  assert.equal(slug(id),key);
  const rows=assigned.filter(r=>r.exercise_id===id && r.attachment==='' && r.position==='' && r.role==='base');
  assert.equal(rows.length,1,id+' base tuple');
  return [slug(id),rows[0].stored_label,rows[0]];
});
const screenshots = new Map();
// One guide at each width in each palette. Each study is seen at two widths and in two palettes.
const guideCases = [[0,1,2,3],[4,5,0,1],[2,3,4,5]].map(row=>row.map(i=>targets[i][0]));
const sha256 = buf => createHash('sha256').update(buf).digest('hex');
const sizes = [[320,680],[375,812],[390,844],[430,932]];
const themes = [['ultra-white','White'],['graphite','Gray'],['midnight','Purple']];
const states = [[true,true],[false,true],[true,false],[false,false]];
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.webp':'image/webp','.png':'image/png','.gif':'image/gif','.woff':'font/woff','.woff2':'font/woff2','.svg':'image/svg+xml'};
function serve(){
  const server = http.createServer(async(req,res)=>{
    const file = new URL(req.url,'http://127.0.0.1').pathname.slice(1) || 'index.html';
    if (!/^(?:index\.html|Version|cloud-config\.js|manifest\.json|dev-panel\.(?:css|js)|[\w.-]+\.(?:png|webp|gif)|(?:js|css|fonts|vendor|assets)\/[\w./-]+)$/.test(file) || file.includes('..') || req.method!=='GET') return res.writeHead(404).end();
    try {
      const buf = await fs.promises.readFile(path.join(app,file));
      res.writeHead(200,{'content-type':mime[path.extname(file)] || 'application/json','cache-control':'no-store'}).end(buf);
    } catch { res.writeHead(404).end(); }
  });
  return new Promise((ok,fail)=>server.on('error',fail).listen(0,'127.0.0.1',()=>ok(server)));
}


async function sources(){
  const mod = file => import(pathToFileURL(path.join(app,'js/domain', file)).href);
  const [{getGuideMedia},{CATALOG},{exerciseId},{getExerciseGuide},{setupPositions,setupAttachments}] =
    await Promise.all(['guide-media.js','catalog.js','exercises.js','exercise-guide-data.js','attachments.js'].map(mod));
  const list = m => [m?.thumbnail,...(m?.images || [])];
  const routes = new Map(), report = {};
  const consumers = new Map();
  for (const e of CATALOG){
    const id=exerciseId(e.name);
    const mediaKey=getExerciseGuide(id)?.mediaKey || id;
    for(const att of new Set([undefined,...setupAttachments(e.name,e.unilateral)])){
      for(const grip of new Set([undefined,...setupPositions(e.name,att,e.unilateral)])){
        const key = [id,att,grip].filter(Boolean).join('/');
        for(const file of list(getGuideMedia('exercise',mediaKey,att,grip)).filter(Boolean)){
          if(!consumers.has(file)) consumers.set(file,new Set());
          consumers.get(file).add(key);
        }
      }
    }
  }
  for(const [key,label,row] of targets){
    const id = exerciseId(label);
    assert.equal(id,row.exercise_id);
    assert.equal(getExerciseGuide(id)?.name,label);
    const files = list(getGuideMedia('exercise',getExerciseGuide(id).mediaKey||id));
    const meta = {exercise_id:id,stored_label:label,attachment:'',position:''};
    for (const [i,name] of ['thumb','start','finish'].entries()){
      const request = '/'+row[name==='thumb'?'thumbnail':name];
      assert.match(request,/^\/assets\/guide\/figures\/[\w-]+\.webp$/);
      const originalFile = path.join(app,request);
      assert.equal(files[i],pathToFileURL(originalFile).href);
      const uses = [...consumers.get(files[i])].sort();
      const expected = [id];
      assert.deepEqual(uses,expected);
      assert.equal(uses.length, Number(row.max_consumers));
      const originalSHA256=sha256(git('show',pinned+':'+request.slice(1)));
      assert.equal(sha256(fs.readFileSync(originalFile)),originalSHA256,request);
      // A route-only test uses the original in memory and never emits screenshots or reports.
      const src = smoke ? originalFile : path.join(__dirname,'renders',key,name+'.webp');
      const buf = fs.readFileSync(src);
      const proofRequest = request+'?agent2='+key+'-'+name;
      meta[name] = {request,proofRequest,file:path.relative(__dirname,src).split(path.sep).join('/'),consumers:uses,sha256:sha256(buf),originalSHA256};
      if (!smoke) assert.notEqual(meta[name].sha256,originalSHA256);
      routes.set(proofRequest,{key,name,buf});
    }
    assert.notEqual(meta.start.sha256,meta.finish.sha256);
    report[key] = meta;
  }
  assert.equal(routes.size,18);
  if (!smoke) for (const field of ['thumb','start','finish']) assert.equal(new Set(Object.values(report).map(v=>v[field].sha256)).size,6);
  return {routes,report};
}

// Only reroute an image that came from the exact selected row or the guide that it just opened.
// The untagged URL (including any other IDs pointing to the same file) keeps its original bytes.
async function studyImage(locator,source) {
  const img = locator.locator('img[data-guide-source]');
  await img.waitFor({state:'attached'});
  await img.evaluate(async (el,{request,proofRequest})=>{
    if (el.getAttribute('data-guide-fallback')) throw new Error('Unexpected artwork fallback');
    const before = new URL(el.src);
    if(before.origin!==location.origin || before.pathname!==request || (before.search && before.pathname+before.search!==proofRequest)) throw new Error('Unexpected path '+el.src);
    if(before.pathname+before.search===proofRequest) return;
    await el.decode();
    const old = el.nextElementSibling;
    if (!old?.matches('canvas.guide-cutout')) throw new Error('Original art unavailable');
    el.src=location.origin+proofRequest;
    await el.decode();
    for(let i=0;i<60;i++){
      if(el.dataset.cutout==='ready' && el.nextElementSibling!==old && el.nextElementSibling?.matches('canvas.guide-cutout')) return;
      await new Promise(ok=>requestAnimationFrame(ok));
    }
    throw new Error('App did not create an image for '+proofRequest);
  },source);
  return evidence(locator,source.proofRequest);
}
async function evidence(locator,request) {
  const img = locator.locator('img[data-guide-source][data-cutout="ready"]');
  await img.waitFor({state:'attached'});
  const url = new URL(await img.evaluate(el=>el.currentSrc));
  assert.equal(url.pathname+url.search, request);
  const ink = locator.locator('canvas.guide-cutout');
  await ink.waitFor({state:'visible'});
  const data = await ink.evaluate(c=>{
    const img = c.previousElementSibling;
    const rect = c.getBoundingClientRect();
    const pix = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let x0=c.width, y0=c.height, x1=-1, y1=-1, transparent=0;
    for(let i=0;i<c.width*c.height;i++){
      const a = pix[4*i+3];
      if(a===0) transparent++;
      if(a<64) continue;
      const x=i%c.width, y=Math.floor(i/c.width);
      x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);
    }
    return {image:[img.naturalWidth,img.naturalHeight],displayCSS:[rect.width,rect.height],
      visible:rect.top>=0 && rect.left>=0 && rect.bottom<=innerHeight+1 && rect.right<=innerWidth+1,
      transparentPixels:transparent, padding:[x0,y0,c.width-1-x1,c.height-1-y1]};
  });
  assert(data.visible && data.image[0]===data.image[1] && data.image[0]<=480 && data.transparentPixels>0, JSON.stringify(data));
  // The pinned Adductor images touch both horizontal edges. Compare
  // only this original-route control against its known defect. Require all
  // four margins on every custom frame and thumbnail, including Adductor.
  if(smoke && request.includes('?agent2=adductor-')){
    assert.deepEqual([data.padding[0],data.padding[2]],[0,0],JSON.stringify(data));
    assert(data.padding[1]>0 && data.padding[3]>0,JSON.stringify(data));
  } else assert(data.padding.every(n=>n>0 && n<data.image[0]),JSON.stringify(data));
  return data;
}

async function capture(browser,url,art,themeIndex){
  const [palette,theme] = themes[themeIndex];
  const context = await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
  const intercepted = new Set(), errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(13000);
  page.on('pageerror',e=>errors.push(String(e)));
  const records = [];
  try{
    await context.route('**/*',r=>{
      const u = new URL(r.request().url());
      if(u.origin!==url) return r.abort();
      const artFile = art.routes.get(u.pathname+u.search);
      if(!artFile) return r.continue();
      intercepted.add(artFile.key+'-'+artFile.name);
      return r.fulfill({contentType:'image/webp',body:artFile.buf});
    });
    await context.routeWebSocket(/.*/,s=>s.close());
    await page.goto(url+'/index.html');
    await page.getByRole('button',{name:theme,exact:true}).click();
    await page.locator('[data-entry-glass]').check();
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo=lab]').click();

    await page.locator('#bottomNav').waitFor();
    // In-memory lab profile. The shared consumer checks load the original bytes with no route tag.
    const untagged = Object.values(art.report).flatMap(m=>[m.thumb,m.start,m.finish]);
    const originals = await page.evaluate(async rows=>Promise.all(rows.map(async m=>{
      const response = await fetch(m.request);
      if(!response.ok) throw new Error('Original art unavailable for '+m.request);
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',await response.arrayBuffer()));
      return Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('');
    })),untagged);
    assert.deepEqual(originals,untagged.map(m=>m.originalSHA256));
    await page.evaluate(async labels=>{
      const {state,savePlan}=await import('./js/state.js');
      state.workouts['Full body']=labels.map(name=>({name,sets:3,target:'8–12',rest:90}));
      savePlan({silent:true});
    },targets.map(row=>row[1]));
    await page.locator('.nav-btn[data-page=plan]').click();
    await page.locator('[data-plan-pane=workouts]').click();
    await page.locator('[data-edit="Full body"]').click();
    const summary=page.locator('#page-plan .plan-summary-row');
    const icon=key=>summary.locator('[data-exercise-guide="'+art.report[key].stored_label+'"]');
    await summary.last().waitFor();
    assert.deepEqual(await summary.evaluateAll(rows=>rows.map(r=>r.dataset.ex)),targets.map(row=>row[1]));
    assert.deepEqual(await page.evaluate(async()=>{
      const {state}=await import('./js/state.js');
      return state.workouts['Full body'].map(e=>[e.name,e.attachment||'',e.grip||e.position||'']);
    }),targets.map(row=>[row[1],'','']));
    const guide = page.locator('.exercise-guide-sheet');
    const settle = async ()=>page.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
    });
    for(const [i,[width,height]] of sizes.entries()){
      const [clear,outlines] = states[(i+themeIndex)%states.length];
      await page.setViewportSize({width,height});
      const actual = await page.evaluate(async({palette,clear,outlines})=>{
        const {applyAppearance,withGlass,PALETTES} = await import('./js/domain/appearance.js');
        const {applyTheme} = await import('./js/ui/theme.js');
        const {state} = await import('./js/state.js');
        const preset = PALETTES.find(p=>p.id===palette);
        applyAppearance(state.settings, {...withGlass(preset.appearance,true,outlines),clearBackgrounds:clear});
        applyTheme(state.settings);
        const root = document.documentElement;
        return {glass:root.hasAttribute('data-glass-surfaces'),clear:root.hasAttribute('data-no-backgrounds'),
          outlines:root.hasAttribute('data-keep-outlines'), light:root.dataset.theme==='light'};
      },{palette,clear,outlines});
      assert.deepEqual(actual,{glass:true,clear,outlines,light:theme==='White'});
      const stem = [width,palette,clear?'clear':'filled',outlines?'outlines':'plain'].join('-');
      const key = guideCases[themeIndex][i];
      const record = {width,height,palette,...actual,thumbs:{},guideKey:key};
      const snapshot = async (screen,locator)=>{
        const overflow = await locator.evaluateAll(els=>Math.max(...els.map(el=>{
          const box = el.getBoundingClientRect();
          return Math.max(el.scrollWidth-el.clientWidth,document.documentElement.scrollWidth-innerWidth,-box.left,box.right-innerWidth);
        })));
        assert(overflow<=1,stem+' '+screen+' overflow '+overflow);
        const file = stem+'-'+(screen==='guide'?key+'-':'')+screen+'.png';
        if (smoke) return;
        const bytes = await page.screenshot({scale:'css',animations:'disabled'});
        assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[width,height]);
        screenshots.set(file,bytes);
        record[screen]={file,sha256:sha256(bytes),overflow};
      };
      await settle();
      await Promise.all(targets.map(async ([name])=>{
        record.thumbs[name] = await studyImage(icon(name),art.report[name].thumb);
      }));
      await settle();
      const bounds=await summary.evaluateAll(els=>{
        const nav=document.querySelector('#bottomNav').getBoundingClientRect();
        return els.every(el=>{
          const rect=el.getBoundingClientRect();
          return rect.top>=0 && rect.bottom<=nav.top+1;
        });
      });
      assert(bounds,'Plan rows off screen at '+stem);
      await snapshot('plan',summary);
      await icon(key).click();
      await guide.waitFor();
      await settle();
      const frames=guide.locator('[data-guide-frame]');
      assert.equal(await frames.count(),2);
      assert.equal(await guide.locator('[data-guide-attachment],[data-guide-grip]').count(),0);
      [record.start,record.finish]=await Promise.all([
        studyImage(frames.first(),art.report[key].start),
        studyImage(frames.last(),art.report[key].finish)
      ]);
      await settle();
      await snapshot('guide',guide.locator('.sheet-body'));
      await guide.locator('[data-sheet-close]').click();
      await guide.waitFor({state:'hidden'});
      records.push(record);
      console.log(stem,key,'ok');
    }
    assert.equal(intercepted.size,14);
    assert.deepEqual(errors,[]);
    return records;
  } finally {await context.close();}
}
(async()=>{
  const head=git('rev-parse','HEAD').toString('utf8').trim();
  assert.equal(head,pinned);
  const art=await sources();
  const server = await serve();
  let browser;
  try{
    const url = 'http://127.0.0.1:'+server.address().port;
    browser = await chromium.launch({channel:'chrome',headless:true});
    const results = [];
    for(let i=0;i<themes.length;i++)results.push(...await capture(browser,url,art,i));
    for(const [key] of targets){
      const samples=results.filter(r=>r.guideKey===key);
      assert.equal(samples.length,2);
      assert.equal(new Set(samples.map(r=>r.width)).size,2);
      assert.equal(new Set(samples.map(r=>r.palette)).size,2);
      for (const name of ['thumb','start','finish']){
        const m=art.report[key][name];
        assert.equal(sha256(fs.readFileSync(path.join(app,m.request))),m.originalSHA256);
        assert.equal(sha256(fs.readFileSync(path.join(__dirname,m.file))),m.sha256);
      }
    }
    if(smoke) return console.log('Route-only test complete with original art. No files written.');
    assert.equal(screenshots.size,24);
    const proof = {status:'Six representative custom studies in local Preview. No app changes.',
      head,mode:'Fresh local lab demo, exact image-node request tags for six assigned empty setup tuples only. All 18 original files matched the pinned app and untagged requests in all three palettes. Emulated Chrome, Glass, Reduce Motion, no service workers or external requests.',
      chrome:browser.version(),screenshots:'CSS pixels, DPR 2',sources:art.report,results};
    fs.mkdirSync(out,{recursive:true});
    for (const [file,bytes] of screenshots) fs.writeFileSync(path.join(out,file),bytes);
    fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(proof,null,2)+'\n');
    console.log(results.length,'states,',results.length*2,'screenshots in',out);
  } finally {await browser?.close();server.closeAllConnections();server.close();}
})().catch(err=>{console.error(err); process.exitCode=1;});
