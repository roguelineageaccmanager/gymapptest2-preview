// Run after agent3-verify.mjs. Only reads signed exports and writes scoped review files.
import {readFileSync as read, writeFileSync as write} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {validate} from './agent3-guard.mjs'
const lab=new URL('../',import.meta.url),out=new URL('comparisons/library/agent3-essentials/',lab)
const {records,totals}=JSON.parse(read(new URL('manifest.json',out)))
for(const r of records){
 validate(r.id,r.attachment,r.position)
 for(const f of r.files){
   const b=read(new URL(f.path,lab))
   assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256)
   f.uri='data:image/webp;base64,'+b.toString('base64')
 }
}
const sample=[
 ['single leg hip thrust','PG04','Upper back on bench, one foot planted'],
 ['single leg romanian deadlift','BARBELL','Fixed grip, free leg extends behind'],
 ['heels elevated goblet squat','KETTLEBELL','Both heels on wedges'],
 ['ab wheel rollout','WHEEL','Knees stay down as the axle rolls forward'],
 ['side plank','FLOOR','Forearm and stacked feet'],
 ['dips','PA11','Fixed parallel rails'],
 ['burpee','FLOOR','Plank to vertical jump'],
 ['jump rope','ROPE','Underfoot and overhead']
]
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const width=1500,height=1996
const tiles=[],svg=[]
function rect(x,y,w,h,fill,r=0){svg.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" rx="${r}"/>`)}
function label(x,y,size,fill,weight,text,anchor='start'){
 svg.push(`<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Arial" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(text)}</text>`)
}
rect(0,0,width,height,'#eaf0ef')
rect(0,0,width,157,'#0c3737')
label(50,49,20,'#84e2c7',700,'GYM TRACKER     /     LIBRARY')
label(48,115,53,'#ffffff',700,'Gym essentials')
label(1452,70,26,'#ffffff',700,totals.reviewed+' exercises   /   '+totals.files+' WebPs','end')
label(1452,113,22,'#b1d6cc',400,'38 selected from 392 exercises','end')
for(const [i,[id,station,detail]] of sample.entries()){
 const r=records.find(r=>r.id===id)
 assert.ok(r)
 const x=32+i%2*730,y=183+Math.floor(i/2)*444
 rect(x,y,706,426,'#ffffff',17)
 label(x+26,y+43,id==='heels elevated goblet squat'?24:27,'#0e3336',700,r.name)
 label(x+677,y+42,21,'#096855',700,station,'end')
 label(x+26,y+75,20,'#53716f',400,detail)
 rect(x+25,y+92,656,1,'#e3edeb')
 for(const [a,f] of r.files.slice(0,2).entries()){
   const input=await sharp(read(new URL(f.path,lab))).resize(278).png().toBuffer()
   tiles.push({input,top:y+99,left:x+36+a*352})
   label(x+175+a*352,y+404,18,'#426865',700,a?'FINISH':'START','middle')
 }
 svg.push(`<path d="M${x+342} ${y+238}h22m-8 -8 8 8 -8 8" stroke="#7ea59e" stroke-width="3" fill="none" stroke-linecap="round"/>`)
}
label(42,1973,18,'#416262',400,'Eight selected pairs    /    CPU Ink    /    Shared framing within each pair')
label(1455,1973,18,'#416262',700,'GYM TRACKER','end')
tiles.unshift({input:Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${svg.join('')}</svg>`),left:0,top:0})
const overview=await sharp({create:{width,height,channels:3,background:'#fff'}}).composite(tiles).png().toBuffer()
write(new URL('overview.png',out),overview)
const rows=records
const data=rows.map(({name,id,group,contacts,files,review,source,still})=>({name,id,family:group,contacts,note:review.note,still,
 model:source.reference.technogym[0]?.model||'',link:source.reference.technogym[0]?.source||'',images:files.map(f=>f.uri)}))
const html=`<!DOCTYPE html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Gym Tracker · Essentials</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#edf3f2;color:#123534;font:16px/1.5 system-ui,sans-serif}
header{background:#0d3737;color:white;padding:18px 4vw;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
h1,h2,p{margin:0}h1{font-size:21px}header b{color:#8de2c6;font-size:13px;letter-spacing:1.6px}
main{max-width:1450px;margin:24px auto;display:grid;grid-template-columns:310px minmax(0,1fr);gap:22px;padding:0 20px}
aside,article{background:white;border-radius:16px;padding:17px}aside{min-width:0}article{padding:clamp(16px,2.5vw,36px);align-self:start}
input,select,button{font:inherit;color:inherit;background:white;border:1px solid #bcd1cc;border-radius:8px;cursor:pointer;padding:9px}
input,select{width:100%;margin-bottom:10px;font-size:16px}nav{max-height:68vh;overflow-y:auto}
nav button{display:flex;width:100%;gap:10px;text-align:left;align-items:center;border:0;padding:8px;font-size:14px;font-weight:600}
nav button:hover{background:#edf5f2}button[aria-current=true]{background:#dcf4ea;color:#075b4e}
img{display:block}nav img{background:#f4f7f7;border-radius:6px;flex-shrink:0}
small,a{color:#0a7060;font-weight:600}h2{font-size:clamp(22px,2.3vw,34px);line-height:1.2;margin:.35em 0}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:20px auto;text-align:center;max-width:970px;font-weight:600}
.pair img{width:100%;max-width:min(480px,45vh);aspect-ratio:1;cursor:zoom-in;margin:0 auto 10px}
.pair figure{margin:0;background:#f6f9fa;padding:0 0 12px;border-radius:10px;overflow:hidden}
body.dark dialog{background:#171d20}body.dark figure{background:#171d20;color:#fff}body.glass figure{background:linear-gradient(137deg,#e1edf6,#f5f8fe 55%,#c9dce6);box-shadow:inset 0 0 0 2px #e1edf6}body.grid figure{background:repeating-conic-gradient(#fff 0 25%,#dce4e4 0 50%) 0/24px 24px}
.top{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap}.top select{width:auto;margin:0;font-size:14px}
#note{margin-top:16px;border-left:3px solid #e6a84b;padding:10px 14px;background:#fff8e9;font-size:15px}
footer{display:flex;justify-content:space-between;align-items:center;margin-top:22px;gap:12px}
footer span{white-space:nowrap;font-size:14px;color:#516766}dialog{border:none;border-radius:18px;padding:12px;background:#eef5f4;cursor:zoom-out;max-width:95vw}
dialog img{width:min(85vw,74vh,720px);display:block}dialog::backdrop{background:#092327ab}
@media(max-width:800px){main{grid-template-columns:1fr;margin:12px auto;gap:12px;padding:0 10px}aside{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px}nav{grid-column:span 2;display:flex;max-height:100px;overflow:auto}nav button{min-width:170px;font-size:13px}input,select{margin:0}header{padding:12px 18px;font-size:13px}header b{display:none}footer button{font-size:14px;padding:7px}.pair{font-size:14px}.top select{padding:6px}}
</style>
<header><div><b>GYM TRACKER &nbsp; / &nbsp; LIBRARY</b><h1>Gym essentials</h1></div><div>${totals.reviewed} exercises &nbsp; · &nbsp; ${totals.files} WebPs</div></header>
<main><aside><input type="search" placeholder="Search" aria-label="Find an exercise" id="search"><select id="family" aria-label="Exercise group"><option value="">All groups</option></select><nav aria-label="Exercises"></nav></aside>
<article><div class="top"><small id="meta"></small><select id="bg" aria-label="Art background"><option value="">Light</option><option value="dark">Dark</option><option value="glass">Glass</option><option value="grid">Alpha grid</option></select></div>
<h2></h2><p id="contacts"></p>
<div class="pair"><figure><img id="start" alt="Start"><span id="aLabel">Start</span></figure><figure><img id="finish" alt="Finish"><span id="bLabel">Finish</span></figure></div>
<a id="ref" target="_blank" rel="noopener noreferrer"></a><p id="note"></p>
<footer><button id="prev">← Previous</button><span></span><button id="next">Next →</button></footer></article></main>
<dialog aria-label="Enlarged exercise image"><img alt="Enlarged view"></dialog>
<script>
const data=${JSON.stringify(data).replaceAll('<','\\u003c')}
const $=q=>document.querySelector(q),el=t=>document.createElement(t)
let list=[],index=0
for(const f of [...new Set(data.map(r=>r.family))].sort())$('#family').add(new Option(f,f))
function show(i,scroll=true){
 if(!list.length)return
 index=(i+list.length)%list.length
 const r=list[index]
 $('h2').textContent=r.name
 $('#contacts').textContent=r.contacts
 $('#aLabel').textContent=r.still?'Setup':'Start'
 $('#bLabel').textContent=r.still?'Hold':'Finish'
 $('#meta').textContent=r.family+(r.still?'  /  Static hold':'')
 $('#start').src=r.images[0];$('#finish').src=r.images[1]
 $('#note').hidden=!r.note;$('#note').textContent=r.note||''
 $('#ref').hidden=!r.model;$('#ref').textContent='Technogym '+r.model+' reference ↗';$('#ref').href=r.link
 $('footer span').textContent=(index+1)+' of '+list.length
 Array.from($('nav').children).forEach((b,j)=>b.setAttribute('aria-current',j===index))
 if(scroll){const n=$('nav'),b=n.children[index];if(innerWidth>800)n.scrollTop+=b.getBoundingClientRect().top-n.getBoundingClientRect().top-n.clientHeight/2+30;else n.scrollLeft+=b.getBoundingClientRect().left-n.getBoundingClientRect().left}
}
function filter(){
 const q=$('#search').value.toLowerCase(),f=$('#family').value
 list=data.filter(r=>(!f||r.family===f)&&[r.name,r.id,r.model,r.family].some(v=>v.toLowerCase().includes(q)))
 $('nav').replaceChildren();$('article').hidden=!list.length
 if(!list.length)$('nav').textContent='No matching exercises'
 list.forEach((r,j)=>{
  const b=el('button'),pic=new Image(48,48);pic.src=r.images[2];pic.alt=''
  b.append(pic,r.name);b.onclick=()=>show(j);$('nav').append(b)
 })
 show(0,false)
}
$('#search').oninput=filter;$('#family').onchange=filter;$('#bg').onchange=e=>document.body.className=e.target.value
$('#next').onclick=()=>show(index+1);$('#prev').onclick=()=>show(index-1)
document.onkeydown=e=>{if(['INPUT','SELECT'].includes(e.target.tagName)||$('dialog').open)return
 if(e.key==='ArrowRight')show(index+1);if(e.key==='ArrowLeft')show(index-1)}
document.querySelectorAll('figure img').forEach(im=>im.onclick=()=>{$('dialog img').src=im.src;$('dialog').showModal()})
$('dialog').onclick=()=>$('dialog').close()
filter()
</script></html>`
write(new URL('review.html',out),html)
console.log(data.length,'records in offline gallery')
