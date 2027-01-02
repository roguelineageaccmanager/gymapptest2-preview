import assert from 'node:assert/strict'
import {readFile,writeFile,readdir} from 'node:fs/promises'
import path from 'node:path'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {fileURLToPath} from 'node:url'
import {pose,scene,pad,footZ} from './scene.mjs'
import {poses,view,full,detail} from './build.mjs'
import {len,dot,sub,add} from '../renderer/geometry.mjs'
const here=fileURLToPath(new URL('.',import.meta.url))
const read=rel=>readFile(path.join(here,rel))
const hash=async rel=>createHash('sha256').update(await read(rel)).digest('hex')
const close=(v,n,tol=.001)=>assert(Math.abs(v-n)<=tol,'Value '+v+' vs expected '+n)
const dist=(a,b)=>len(sub(a,b))
const round=x=>Number(x.toFixed(3))
const extents=arr=>[0,1,2].map(i=>Math.max(...arr.map(p=>p[i]))-Math.min(...arr.map(p=>p[i])))
const low=arr=>Math.min(...arr.map(p=>p[2]))
const screen=p=>view.project(p).slice(0,2)
const geometric=[]
// Distance between shaft and thorax along the anterior surface, perpendicular to shaft.
function chestGap(m){
 const [x,y,z]=m.bar,front=m.meshes[0]
 let nearest=Infinity
 for(let k=0;k<front.faces.length;k+=3){
  const tri=front.faces.slice(k,k+3).map(i=>front.verts[i].slice(1))
  for(let j=0;j<3;j++){
   const a=tri[j],b=tri[(j+1)%3],ab=sub(b,a),d=sub([y,z],a)
   const t=Math.max(0,Math.min(1,(ab[0]*d[0]+ab[1]*d[1])/(ab[0]**2+ab[1]**2||1)))
   nearest=Math.min(nearest,len(add(d,ab,-t)))
  }
 }
 return nearest-14.5
}
let minClear=Infinity,maxBend=0,previous=Infinity,largestStep=0,elbow
for(let k=0;k<=100;k++){
 const t=k/100,{b,arms,bar}=pose(t)
 assert(bar[2]<previous)
 previous=bar[2]
 for(const a of arms){
  close(dist(a.S,a.elbow),322)
  close(dist(a.wrist,a.elbow),267)
  close(dist(a.wrist,a.hand),67)
  close(dist(a.hand,add(bar,[a.s*360,0,0])),0)
  assert.equal(a.palm,1)
  maxBend=Math.max(maxBend,a.bend)
  if(k===100)close(dist(a.hand.slice(0,2),a.elbow.slice(0,2)),0)
 }
 if(elbow)largestStep=Math.max(largestStep,dist(elbow,arms[0].elbow))
 elbow=arms[0].elbow
 for(const l of b.legs){
  close(dist(l.hip,l.knee),434);close(dist(l.knee,l.ankle),435)
  close(l.heel[2],footZ);close(l.tip[2],footZ)
 }
 for(const s of [-1,1]){
  const pl=screen([s*681,bar[1],bar[2]])
  const bound=Math.hypot(225,26)
  const gap=Math.min(...poses[0].meshes[1].verts.map(p=>dist(screen(p),pl)))-bound
  minClear=Math.min(minClear,gap/view.size*40)
 }
}
assert(maxBend<16.01&&minClear>2)
for(const m of poses){
 const grp=g=>m.meshes.filter(o=>o.group===g)
 const frame=extents(m.meshes.filter(o=>['base','frame','pad'].includes(o.group)).flatMap(o=>o.verts))
 assert.deepEqual(frame.map(Math.round),[1254,1645,1358])
 const head=low(grp('body')[1].verts)
 const back=low(grp('body')[0].verts.filter(([x,y])=>Math.abs(x)<140&&y>-580&&y< -379))
 const pelvis=low(grp('shorts')[0].verts)
 for(const z of [head,back,pelvis])close(z,pad,1)
 const shoes=grp('shin').filter(o=>Math.abs(low(o.verts)-footZ)<.01)
 assert.equal(shoes.length,2)
 for(const o of shoes)for(const [x,y,z] of o.verts){
  assert(Math.abs(Math.abs(x)-270)<=103&&y>=176.5&&y<=565.5&&z>=footZ-.01)
 }
 for(const s of [-1,1]){
  const disc=grp('load').filter(o=>o.tag==='disc'+s).flatMap(o=>o.verts)
  close(2*Math.max(...disc.map(([x,y,z])=>Math.hypot(y-m.bar[1],z-m.bar[2]))),450)
 }
 close(extents(grp('bar').flatMap(o=>o.verts))[0],2200)
 const digits=grp('hand').filter(o=>o.tag==='finger')
 assert.equal(digits.length,10)
 for(const finger of digits)close(Math.min(...finger.verts.map(([x,y,z])=>Math.hypot(y-m.bar[1],z-m.bar[2]))),14.5,.4)
 geometric.push({shaftCenterMm:m.bar.map(round),gapAtChestMm:round(chestGap(m)),padOffsetMm:[head,back,pelvis].map(z=>round(z-pad)),digits:digits.length,shoes:shoes.length,elbowFlexionDeg:round(m.pose.arms[1].flex),wristDeflectionDeg:round(m.pose.arms[1].bend)})
}
console.log(geometric,{minClear,maxBend,largestStep})
close(geometric[1].gapAtChestMm,0,.1)
const phone=JSON.parse(await read('phones/checks.json'))
assert.equal(phone.results.length,12)
for(const v of Object.values(phone.sources)){
 assert.equal(v.sha256,await hash(v.file))
 assert.deepEqual(v.consumers,['barbell bench press'])
}
for(const v of phone.results){
 assert(v.glass)
 for(const surface of ['plan','guide']){
  const ss=v[surface]
  assert.equal(await hash('phones/'+ss.file),ss.sha256)
  assert(ss.overflow<=1)
 }
}
const outputs=[]
const paths=['scene.mjs','build.mjs','phones.cjs','verify.mjs','proof.mjs','README.md','phones/checks.json']
for(const dir of ['renders','phones','proofs']){
 for(const file of (await readdir(path.join(here,dir))).sort()){
  if(dir==='proofs'?!['Bench-Press.png','Phone-widths.png','Full-proof.png'].includes(file):!file.match(/\.(png|webp)$/)) continue
  paths.push(dir+'/'+file)
 }
}
for(const file of paths){
 const entry={file,sha256:await hash(file)}
 if(file.match(/\.(png|webp)$/)){
  const image=sharp(await read(file))
  const {width:w,height:h,hasAlpha}=await image.metadata()
  entry.pixels=[w,h]
  if(file.startsWith('renders/')){
   assert(hasAlpha&&w===h)
   const mask=await image.extractChannel('alpha').raw().toBuffer()
   let xmin=w,xmax=0,ymin=h,ymax=0,clear=0
   for(let i=0;i<mask.length;i++){
    if(!mask[i])clear++
    if(mask[i]<10)continue
    const x=i%w,y=Math.floor(i/w)
    xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y)
   }
   entry.alphaBounds=[xmin,ymin,xmax,ymax]
   entry.transparentFraction=round(clear/(w*h))
   assert(clear>0&&clear<w*h)
   if(!file.includes('contact')&&w>40)assert(xmin>0&&ymin>0&&xmax<w-1&&ymax<h-1,file+' clipped')
  }
 }
 outputs.push(entry)
}
const manifest={
 status:'One study awaiting visual approval. No assets installed or bound.',
 task:{exercise_id:'barbell bench press',stored_label:'Barbell Bench Press',attachment:'',position:'',role:'base',display_label:'Bench Press',wave:1,action:'START BASE',model:'Technogym Olympic Flat Bench Pure PG07'},
 source:{app:phone.head,assignments:'4f6288fedb779ab2cb9f4776ec422cba1616e0d2',artLab:'8af0de4587c4c40d8bf7eacecdf596fac1f793db',reviewTarget:'mg25/overhand',protectedTuples:467,appPaths:phone.sources},
 references:{
  product:'https://www.technogym.com/en-GB/product/olympic-flat-bench_PG07.html',
  dimensions:'https://www.technogym.com/en-INT/product/olympic-flat-bench_PG07.html',
  photo:'https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dw91f11dd1/product/PG07-NBV000/PG07_purestrength_olympicflatbench_related_01_4.jpg',
  motion:'https://www.strengthlog.com/bench-press/',
  barReference:'https://media.eleiko.com/admin/download-product-sheet.aspx?articlecode=3061173&language=en-us',
  overview:'https://roguelineageaccmanager.github.io/gymapptest2-preview/machine-types.html',
  briefs:'https://roguelineageaccmanager.github.io/gymapptest2-preview/icon-briefs.html',
  preview:'https://roguelineageaccmanager.github.io/gymapptest2-preview/phone.html'
 },
 geometry:{units:'mm',stationLWH:[1645,1254,1358],barLength:2200,shaftDiameter:29,sleeveDiameter:50,plateDiameter:450,gripCenters:720,padTop:450,footplateTop:76,fullOrthographic:{...full,cx:view.cx,cy:view.cy,size:view.size},contact:{...detail,pose:'start',hand:'positive X',cropping:'Intentional shaft ends and lower forearm only'},frames:geometric,samples:101,smallestConservativeHeadToDiscGapAt40px:round(minClear),maxWristDeflectionDeg:round(maxBend),largestElbowStepMm:round(largestStep)},
 verification:{phoneCases:12,widths:[320,375,390,430],screenshots:24,conditions:phone.mode,checks:'phones/checks.json',approved:false},
 unresolved:['Rack details, hook and pad heights, plate design, bar, grip width and footplate setting use modeled dimensions. Actual station fit and PG07-specific motion footage remain unverified.','The far wrist partly crosses a rack upright in projection. The thumbnail conveys the lift. Inspect finger placement at full size.','Phone screenshots use emulated Chrome on local demo data. No physical device or APK check.','The grip close-up is review evidence only. There is no detail binding on this base exercise.'],
 outputs
}
await writeFile(path.join(here,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')
console.log('Verified',outputs.length,'files and',phone.results.length,'phone cases')

