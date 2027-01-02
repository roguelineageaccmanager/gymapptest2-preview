// Run from the private lab only. Uses a fresh, isolated Preview demo profile.
// The app's server remains unchanged. Only the three exact bench images are fulfilled in memory.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const work = path.resolve(__dirname, '../../..');
const app = process.env.PREVIEW_ART_TREE || path.join(work,'preview-art-2');
const {chromium} = require(require.resolve('playwright', {paths:[__dirname, path.join(work,'row-art-b855e19f')]}));
const smoke = process.argv.includes('--test-routes');
const out = path.join(__dirname, 'phones', ...(smoke ? ['test-routes'] : []));
const id = 'barbell bench press';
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
  const [{getGuideMedia},{CATALOG},{exerciseId}] = await Promise.all(['guide-media.js','catalog.js','exercises.js'].map(mod));
  const list = m => [m?.thumbnail,...(m?.images || [])];
  const files = list(getGuideMedia('exercise',id));
  const routes = new Map(), report = {};
  for(const [i,[name,suffix]] of [['thumb','t'],['start','1'],['finish','2']].entries()){
    const request = '/assets/guide/figures/barbell-bench-press-'+suffix+'.webp';
    assert.equal(files[i],pathToFileURL(path.join(app,request)).href);
    const consumers = CATALOG.map(e=>exerciseId(e.name)).filter(key=>list(getGuideMedia('exercise',key)).includes(files[i]));
    assert.deepEqual(consumers,[id]);
    const src = smoke ? path.join(__dirname,'../exports/mg25','overhand-'+name+'.webp') : path.join(__dirname,'renders',name+'.webp');
    const buf = fs.readFileSync(src);
    const meta = {request,file:path.relative(__dirname,src).split(path.sep).join('/'),consumers,sha256:sha256(buf)};
    routes.set(request,{name,buf});
    report[name] = meta;
  }
  assert.notEqual(report.start.sha256,report.finish.sha256);
  return {routes,report};
}

async function evidence(locator,request) {
  const img = locator.locator('img[data-guide-source][data-cutout="ready"]');
  await img.waitFor({state:'attached'});
  assert.equal(new URL(await img.evaluate(el=>el.currentSrc)).pathname, request);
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
  assert(data.padding.every(n=>n>0 && n<data.image[0]),JSON.stringify(data));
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
      const artFile = art.routes.get(u.pathname);
      if(!artFile) return r.continue();
      intercepted.add(artFile.name);
      return r.fulfill({contentType:'image/webp',body:artFile.buf});
    });
    await context.routeWebSocket(/.*/,s=>s.close());
    await page.goto(url+'/index.html');
    await page.getByRole('button',{name:theme,exact:true}).click();
    await page.locator('[data-entry-glass]').check();
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo=lab]').click();
    await page.locator('.nav-btn[data-page=plan]').click();
    await page.locator('[data-plan-pane=workouts]').click();
    await page.locator('[data-edit="Logging sampler"]').click();
    const icon = page.locator('.plan-summary-row [data-exercise-guide="Barbell Bench Press"]');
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
      const record = {width,height,palette,...actual};
      const snapshot = async (screen,locator)=>{
        const overflow = await locator.evaluate(el=>{
          const box = el.getBoundingClientRect();
          return Math.max(el.scrollWidth-el.clientWidth,document.documentElement.scrollWidth-innerWidth,-box.left,box.right-innerWidth);
        });
        assert(overflow<=1,stem+' '+screen+' overflow '+overflow);
        const file = stem+'-'+screen+'.png';
        const bytes = await page.screenshot({path:path.join(out,file),scale:'css',animations:'disabled'});
        record[screen]={file,sha256:sha256(bytes),overflow};
      };
      await icon.scrollIntoViewIfNeeded();
      await settle();
      record.thumb = await evidence(icon,art.report.thumb.request);
      await snapshot('plan',page.locator('.plan-summary-row').filter({has:icon.page().locator('[data-exercise-guide="Barbell Bench Press"]')}));
      await icon.click();
      await guide.waitFor();
      await settle();
      const frames = guide.locator('[data-guide-frame]');
      record.start = await evidence(frames.first(),art.report.start.request);
      record.finish = await evidence(frames.last(),art.report.finish.request);
      await snapshot('guide',guide.locator('.sheet-body'));
      await guide.locator('[data-sheet-close]').click();
      await guide.waitFor({state:'hidden'});
      records.push(record);
      console.log(stem,'ok');
    }
    assert.equal(intercepted.size,3);
    assert.deepEqual(errors,[]);
    return records;
  } finally {await context.close();}
}
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const art=await sources();
  const head=execFileSync('git',['rev-parse','HEAD'],{cwd:app,encoding:'utf8',windowsHide:true}).trim();
  const server = await serve();
  let browser;
  try{
    const url = 'http://127.0.0.1:'+server.address().port;
    browser = await chromium.launch({channel:'chrome',headless:true});
    const results = [];
    for(let i=0;i<themes.length;i++)results.push(...await capture(browser,url,art,i));
    const proof = {status:smoke?'TEST ROUTES ONLY, MG25 placeholder':'Bench Press study for visual approval',
      head,exercise_id:id,attachment:'',position:'',mode:'Fresh local lab demo, exact memory-only artwork substitution, emulated Chrome, Glass, Reduce Motion, no service worker or external requests.',
      chrome:browser.version(),screenshots:'CSS pixels, DPR 2',sources:art.report,results};
    fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(proof,null,2)+'\n');
    console.log(results.length,'states,',results.length*2,'screenshots in',out);
  } finally {await browser?.close();server.closeAllConnections();server.close();}
})().catch(err=>{console.error(err); process.exitCode=1;});
