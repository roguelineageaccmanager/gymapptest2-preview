import {chromium} from 'playwright'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
const here=fileURLToPath(new URL('.',import.meta.url)), proof=path.join(here,'proofs')
const app=process.env.PREVIEW_ART_TREE||path.join(here,'../../../preview-art-2')
await mkdir(proof,{recursive:true})
const phone=JSON.parse(await readFile(path.join(here,'phones/checks.json')))
const src=p=>pathToFileURL(p).href
const view=(name,alt,w)=>'<img src="'+src(path.join(here,'renders',name))+'" alt="'+alt+'" width="'+w+'">'
const old=(id,w)=>'<img alt="Previous '+id+'" width="'+w+'" src="'+src(path.join(app,'assets/guide/figures/barbell-bench-press-'+id+'.webp'))+'">'
const selected=[[320,'ultra-white','guide'],[375,'graphite','plan'],[390,'midnight','guide'],[430,'graphite','guide']]
const strip=selected.map(([width,theme,screen])=>{
 const test=phone.results.find(r=>r.width===width&&r.palette===theme)
 return '<section><h3>'+width+' px <span>'+({graphite:'Graphite',midnight:'Midnight','ultra-white':'Ultra White'})[theme]+'</span></h3><img width="'+width+'" src="'+src(path.join(here,'phones',test[screen].file))+'"></section>'
}).join('')
const doc=`<!doctype html><meta charset="utf-8"><title>Bench Press · Review</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#142332;background:#eef2f5;font-family:"Segoe UI",Arial,sans-serif}
main{width:1640px}article{padding:0 32px 32px}
header{height:119px;display:flex;align-items:center;justify-content:space-between}
h1,h2,h3,p{margin:0}h1{font-size:52px;font-weight:720;letter-spacing:-2.3px;line-height:1.04}
.e{color:#2d6d66;font-weight:700;font-size:16px;letter-spacing:2.2px;text-transform:uppercase}
.right{text-align:right;font-size:23px;font-weight:600;letter-spacing:-.4px}.right p{margin-bottom:4px}
.row{display:grid;grid-template-columns:232px 1fr 1fr 306px;gap:14px}
.box{border-radius:18px;background:#fff;overflow:hidden;padding-bottom:7px;display:flex;flex-direction:column;align-items:center;justify-content:space-between}
.previous{background:#e1e7eb;padding-bottom:16px}.previous img{margin:3px 0}
h2{font-size:24px;line-height:1.2;font-weight:650;letter-spacing:-.7px;padding:18px 22px 4px;align-self:start}
.box h2 span{color:#2c776d;margin-right:8px;font-size:17px;font-weight:700}
.stack{display:grid;grid-template-rows:1fr 178px;gap:14px}
.thumbs{display:flex;align-items:center;justify-content:center;gap:37px;width:100%;margin-bottom:11px}
.thumbs figure{margin:0;display:grid;justify-items:center;gap:5px;font-weight:600;font-size:16px;color:#51616d}
.tile{width:63px;height:63px;background:#eff3f6;display:grid;place-items:center;border-radius:12px}
#phones{padding:20px 32px 32px;background:#19212b;color:white}
.strip{display:flex;gap:20px;align-items:start}
.strip img{display:block;border-radius:18px}
h3{font-size:23px;font-weight:650;padding:4px 0 15px;display:flex;align-items:center;justify-content:space-between}
h3 span{color:#cfdae3;font-size:17px;font-weight:500;letter-spacing:.1px}
</style><main><article id="poses">
<header><h1>Bench Press</h1><div class="right"><p class="e">Gym Tracker &nbsp; / &nbsp; Artwork study</p>Olympic Flat Bench &nbsp;·&nbsp; PG07</div></header>
<div class="row"><div class="box previous"><h2>Previous</h2>${old('1',212)}${old('2',212)}</div>
<div class="box"><h2><span>01</span> Start</h2>${view('start-master.webp','Bar above the shoulders',484)}</div>
<div class="box"><h2><span>02</span> At the chest</h2>${view('finish-master.webp','Bar at the chest',484)}</div>
<div class="stack"><div class="box"><h2>Overhand grip</h2>${view('contact-master.webp','Wrist and bar at the start',287)}</div>
<div class="box"><h2>Picker at 40 px</h2><div class="thumbs"><figure><div class="tile">${old('t',40)}</div>Previous</figure><figure><div class="tile">${view('40.png','New 40 pixel image',40)}</div>Study</figure></div></div></div>
</div></article><div id="phones"><div class="strip">${strip}</div></div></main>`
const file=path.join(proof,'proof.local.html')
await writeFile(file,doc)
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({viewport:{width:1640,height:1780}})
 await page.goto(src(file))
 await page.evaluate(async()=>{await Promise.all([...document.images].map(im=>im.decode()));await document.fonts.ready})
 for(const [selector,name] of [['#poses','Bench-Press'],['#phones','Phone-widths'],['main','Full-proof']])await page.locator(selector).screenshot({path:path.join(proof,name+'.png')})
}finally{await browser.close()}
