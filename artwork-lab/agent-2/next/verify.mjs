import {studyCamera} from '../../studies/build.mjs'
import {render} from '../../renderer/ink.mjs'
import {studies,dir,digest} from './render.mjs'
import path from 'node:path'
import {readFile,writeFile,readdir} from 'node:fs/promises'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const app=process.env.PREVIEW_ART_TREE||path.join(dir,'../../../../preview-art-2')
const git=(...args)=>execFileSync('git',args,{cwd:app,windowsHide:true,encoding:'utf8'}).trim()
const file=f=>path.join(dir,f),json=async p=>JSON.parse(await readFile(file(p),'utf8'))
const qa=await json('geometry.json'),phone=await json('phones/checks.json')
const base='3f979edb7c27f686df04e986e62803755a24ee84',assign='4f6288fedb779ab2cb9f4776ec422cba1616e0d2',art='8af0de4587c4c40d8bf7eacecdf596fac1f793db'
assert.equal(git('rev-parse','HEAD'),base)
assert.equal(phone.head,base)
assert.equal(phone.results.length,12)
const tasks=git('show',assign+':art-team/agent-2.csv').split(/\r?\n/).slice(1).map(l=>l.split(',').map(p=>p.replaceAll('"','')))
const outputs=[], records=[], visibility=await json('visibility.json')
const include=async f=>{
 const item={file:f,sha256:await digest(file(f))};outputs.push(item);return item
}
for(const f of ['README.md','visibility.json','render.mjs','review.mjs','review-template.html','geometry.mjs','clearance.mjs','dev-arms/contacts.mjs','dev-dbbench/check.mjs','bar.mjs','weights.mjs','geometry.json','phones.cjs','phones/checks.json','verify.mjs'])await include(f)
for(const f of await readdir(file('approval')))await include('approval/'+f)
for(const test of phone.results){
 assert(test.glass&&Object.keys(test.thumbs).length===6)
 for(const name of ['plan','guide']){
  const ss=test[name],i=await include('phones/'+ss.file)
  assert.equal(i.sha256,ss.sha256)
  assert(ss.overflow<=1)
 }
 for(const thumb of [...Object.values(test.thumbs),test.start,test.finish])assert(thumb.visible&&thumb.transparentPixels>0)
}
for(const [key,id,lab,title] of studies){
 const tuple=phone.sources[key]
 const row=tasks.find(r=>r[2]===id&&r[4]===''&&r[5]==='')
 assert(row&&['START BASE','REVIEW'].includes(row[1]),'Assignment for '+id)
 assert.equal(tuple.exercise_id,id)
 assert.equal(tuple.attachment,'');assert.equal(tuple.position,'')
 const poseData=await json('renders/'+key+'/scene.json')
 for(const [src,sha] of Object.entries(poseData.sources))assert.equal(await digest(file(src)),sha)
 const {assumptions,references,full,detail,scene}=await import('./'+key+'.mjs')
 assert.deepEqual([full.yaw,full.elevation,full.roll],[65,32,0])
 assert.deepEqual([detail.yaw,detail.elevation,detail.roll],[28,61,0])
 assert([0,1].includes(detail.t))
 const models=[scene(0),scene(1)],fit=[...models]
 if(['curl','hammer'].includes(key)){
   const other=(await import(key==='curl'?'./hammer.mjs':'./curl.mjs')).scene
   fit.push(other(0),other(1))
 }
 const view=studyCamera(full,fit)
 assert.deepEqual(poseData.full,{...full,cx:view.cx,cy:view.cy,size:view.size})
 const close=studyCamera(detail,[models[detail.t]])
 assert.deepEqual(poseData.detail,{...detail,cx:close.cx,cy:close.cy})
 // Compare the exact full-pose fit to the existing lossless thumbnail in memory.
 const expected=await render(models[poseData.thumb],view,1090,'ink',true).resize(160).webp({lossless:true,effort:4}).toBuffer()
 assert(expected.equals(await readFile(file('renders/'+key+'/thumb.webp'))))
 assert.equal(qa[key].samples,101)
 assert(visibility[key])
 await include(key+'.mjs')
 await include('renders/'+key+'/scene.json')
 const frames=[]
 for(const f of ['start.webp','finish.webp','contact.webp','thumb.webp','40.png','start-master.webp','finish-master.webp','contact-master.webp']){
   const record=await include('renders/'+key+'/'+f)
   const im=sharp(file(record.file)),{width:w,height:h,hasAlpha}=await im.metadata()
   assert(w===h&&hasAlpha)
   assert.equal(w,f.includes('master')?1440:f==='thumb.webp'?160:f==='40.png'?40:480)
   const data=await im.extractChannel('alpha').raw().toBuffer()
   let xmin=w,xmax=0,ymin=h,ymax=0,clear=0
   for(let i=0;i<data.length;i++){
    if(data[i]===0)clear++
    if(data[i]<12)continue
    const x=i%w,y=Math.floor(i/w)
    xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y)
   }
   assert(clear>0&&clear<w*h)
   record.alphaBounds=[xmin,ymin,xmax,ymax]
   record.pixels=[w,h]
   if(!f.includes('contact')&&w>40)assert(xmin>0&&xmax<w-1&&ymin>0&&ymax<h-1,record.file+' clipped')
   const source=tuple[f.split('.')[0]]
   if(source){
    assert.equal(source.sha256,record.sha256)
    assert.equal(source.originalSHA256,await digest(path.join(app,source.request)))
   }
   frames.push(record.file)
 }
 assert.equal(qa[key].samples,101)
 const guides=phone.results.filter(x=>x.guideKey===key).map(x=>x.guide.file)
 assert.equal(guides.length,2)
 records.push({name:title,exercise_id:id,attachment:'',position:'',wave:row[0],action:row[1],role:'base',model:key==='dbbench'?'Technogym PG04, flat position':key==='squat'||key==='rdl'?'Generic 2.2 m Olympic bar with 450 mm discs':'Pair of fixed dumbbells',review:'Pending visual approval',obstruction:visibility[key],proof:'approval/'+key+'.png',assumptions,references,summary:qa[key],framing:poseData,files:frames,originalAndPreview:tuple,guideShots:guides,sharedFile:tuple.start.consumers.length>1?'Dedicated artwork path required before binding. Preserve existing file.':'Single consumer on checked base.'})
}
const doc={status:'Six private review studies. No app or artwork binding changes.',base,assign,art,coverage:{samples:606,profiles:phone.results.length,phoneWidths:[320,375,390,430],screenshots:24,conditions:phone.mode,interactiveGallery:'approval/Free-weights.html'},notes:['The two full poses share one orthographic framing per exercise. Thumbnails use the full-pose framing. The two standing curl variants share a joint fit. Close-ups intentionally crop forearms and long weights.','Standing barbell and dumbbell dimensions are modeling choices. The PG04 silhouette follows the official photo. Fitting to a specific athlete and physical device testing are outside this review.','The Romanian Deadlift keeps the standing-first illustration order even though introductory text mentions picking up the bar. No existing text was changed.'],records,outputs}
await writeFile(file('manifest.json'),JSON.stringify(doc,null,2))
console.log('Verified '+outputs.length+' files for '+records.length+' exercises, 12 Plan screenshots and 12 guides.')

