import {readFileSync as read, writeFileSync as write,existsSync,mkdirSync} from 'node:fs'
import {resolve,relative} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {dir,json,hash,sha,jobs,scope,record,key} from './jobs.mjs'
const app=resolve(process.argv[2])
const commit=execFileSync('git',['rev-parse','origin/main'],{cwd:app,encoding:'utf8'}).trim()
assert.equal(commit,'3f979edb7c27f686df04e986e62803755a24ee84')
assert.equal(sha('agent-1.csv'),hash(read(resolve(app,'art-team/agent-1.csv'))))
const {getGuideMedia}=await import(pathToFileURL(resolve(app,'js/domain/guide-media.js')))
const {GRIPS}=await import(pathToFileURL(resolve(app,'js/domain/attachments.js')))
const product=json('stations.json')
const insets=json('supplement/manifest.json')
const manifests=new Map()
const index=new Map(),assets=new Map(),records=[],families={},cases=[]
const occupied=new Set(),pairs=new Map()
const safeNum=(x)=>Number.isFinite(x)?x:0
const add=(m,files,tuples,root,f,variant,extra={})=>{
 assert(!assets.has(m),m)
 const paths={}
 for(const [role,o] of Object.entries(files)){
  const file=root+o.file
  assert(!occupied.has(file),file);occupied.add(file)
  assert.equal(sha(file),o.sha256,file)
  paths[role]={file,sha256:o.sha256,px:o.px}
 }
 for(const k of ['start','finish','thumb'])assert(paths[k],m)
 assert.notEqual(paths.start.sha256,paths.finish.sha256,'Still pair '+m)
 const sig=paths.start.sha256+paths.finish.sha256
 if(pairs.has(sig))cases.push([m,pairs.get(sig)])
 else pairs.set(sig,m)
 const obj={model:m,family:f,variant,files:paths,...extra}
 assets.set(m,obj)
 for(const x of tuples){
  const k=key(x.id,x.attachment,x.position)
  assert(!index.has(k),'Repeated key '+k)
  assert(scope.some(r=>record(r)===k&&!['ALIAS','KEEP','HOLD WIDTH'].includes(r.action)),'Unexpected ownership '+k)
  index.set(k,{model:m,status:x.status||'study'})
 }
}
const missing=[]
for(const j of jobs){
 const name='rendered/'+j.family+'/manifest.json'
 if(!existsSync(dir(name))){missing.push(j.model);continue}
 if(!manifests.has(name))manifests.set(name,json(name))
 const m=manifests.get(name)
 assert.deepEqual([m.camera.yaw,m.camera.elevation,m.camera.roll],[65,32,0])
 assert.equal(m.sha256,sha(m.source),'Rebuild '+j.family)
 const r=m.variants[j.variant]
 if(!r){missing.push(j.model);continue}
 assert.deepEqual(r.tuples,j.tuples)
 const extra=insets[j.model]
 if(!r.files.detail&&extra){
  assert.equal(extra.source,m.sha256)
  r.files.detail=extra.asset
  r.detail=extra.detail
 }
 if(r.detail)assert.deepEqual([r.detail.yaw,r.detail.elevation,r.detail.roll],[28,61,0])
 families[j.family]={manifest:name,hash:sha(name),camera:m.camera}
 const info=r.audit[0]
 add(j.model,r.files,r.tuples,'',j.family,j.variant,{fit:r.fit,detail:r.detail,stationYaw:info.stationYaw??info.turnDeg??m.camera.stationYaw,machine:info.machine})
}
// The unpositioned single-arm guide explicitly points to the one-rail IL-HR.
// Reference that study in the viewer only. Its tuple retains the blank position.
const guide=read(resolve(app,'js/domain/exercise-guide-data.js'),'utf8')
if(guide.includes("reviewSteps('Single-Arm Machine High Row','https://shop.lifefitness.com/products/hammer-strength-iso-lateral-high-row'")&&assets.has('highrow/overhand')){
 const k=key('single arm machine high row','','')
 assert(scope.some(r=>record(r)===k&&r.role==='base'&&r.action==='REVIEW')&&!index.has(k))
 index.set(k,{model:'highrow/overhand',status:'provisional'})
}
const mnac=json('../mnac/manifest.json')
add('mnac/base',mnac.assets,[{id:'leg press',status:'approved example'}],'../mnac/','mnac','base',{camera:mnac.camera})
const examples=[]
for(const x of json('../rows/manifest.json').bundles){
 const m=json('../'+x.code+'/manifest.json')
 for(const [v,files] of Object.entries(m.variants)){
  const code=x.code+'/'+v
  add(code,files,[],'../'+x.code+'/',x.code,v,{camera:m.camera})
  examples.push({id:x.exercise_id,model:code,name:x.name,label:x.names[v],source:x.model,url:x.link,example:true})
 }
}
function why(r){
 if(r.action==='KEEP')return 'Preserved approved artwork'
 if(r.action==='ALIAS')return 'Historical shortcut preserved'
 const id=r.exercise_id
 if(r.action==='HOLD WIDTH'||r.position&&/low row/.test(id))return 'No verified width pair. Preserve the stored width without assigning palm direction.'
 if(/^(single arm )?plate loaded row$/.test(id)&&r.position)return 'MG30 has two physical rails. The combination of width and palm angle is unresolved.'
 if(/single arm plate loaded (low )?row/.test(id))return 'Two physical examples in viewer. The saved blank setup has no designated grip.'
 if(/^(single arm )?iso lateral row machine$/.test(id))return 'No default rail confirmed for the blank setup.'
 if(id==='leg curl')return 'Seated and prone reference conflict.'
 if(id==='machine high row')return 'Two physical rails on the referenced Panatta. No confirmed base grip.'
 if(id==='machine biceps curl')return 'No confirmed model. Keep the two preacher stations distinct.'
 if(id==='machine crunch')return 'The old files are shared. The base ID has no confirmed station.'
 if(id==='total abdominal machine')return 'MNZP needs an independent leg-drive study.'
 if(id==='wide row machine kelso shrug')return 'Requires two loaded horns. Do not reuse the selectorized MN1P.'
 if(id==='viking press'&&r.position==='angled')return 'A separate angled grip is unconfirmed on the Watson PL press.'
 if(id==='machine incline chest press')return 'M965 is a legacy reference pending confirmation of the model and handles.'
 if(id==='leverage shrug')return 'The reviewed deadlift model does not confirm this shrug setup.'
 if(id==='seated triceps dip machine')return 'Needs a seated stack and backrest. The plate and assisted frames do not match.'
 if(id==='plate loaded triceps dip'&&r.position)return 'The MG55 reference does not confirm this width selection.'
 if(/^(lying t bar row|t bar row kelso shrug)$/.test(id)&&r.position==='close')return 'Parallel grips in the older Close detail are unconfirmed on PG12.'
 if(['hack squat','kneeling machine leg curl'].includes(id))return 'The loading mechanism is unconfirmed for this ID.'
 if(/^(machine shoulder press|chest press machine|machine lat pulldown|vertical traction machine|plate loaded pulldown)$/.test(id)&&r.position==='neutral')return 'A neutral handle on the exact reference is unverified.'
 if(/plate loaded (decline |incline )?(chest|shoulder) press/.test(id)&&r.position)return 'No distinct verified rail for this exact position on the reference press.'
 if(/assisted (triceps )?dip/.test(id)&&r.position)return 'No verified spacing adjustment on this dip rail.'
 if(r.action==='VERIFY FRAME')return 'Standing landmine and supported frames must stay distinct.'
 if(r.action==='COLLISION')return 'Shared fallback. Exact physical grip still needs verification.'
 if(r.position)return 'Exact setup needs a verified grip or position.'
 return 'No verified new study yet.'
}
function station(a,r){
 const names={ilrow:'Hammer Strength IL-ROW',highrow:'Hammer Strength IL-HR',panatta:'Panatta 1FO003',legstances:'MNAC',mnac:'MNAC',mnhcboth:'MNHC',smith:'MB82',mg75:'MG75',mnfc:a.variant==='shoulder'?'MNEC':'MNFC',pendulum:'Atlantis PW212',pressvariants:'MG75',axiom:'Life Fitness Axiom',sled:'Sled',bilateral:a.variant.startsWith('mg25')?'MG25':'MG30'}
 let code=names[a.family]||String(a.machine||a.family).toUpperCase()
 if(a.family==='pure')code=a.variant.slice(0,4)
 if(a.family==='extra')code=a.variant.slice(0,4).toUpperCase()
 if(a.family==='laterals')code='MNKC'
 if(a.family==='upper')code='MN1P'
 if(a.family==='glute')code='MN4P'
 if(a.family==='chair')return {source:'Vertical knee raise station',url:'https://bodysolid.com/content/GVKR60B_PDS_0724.pdf'}
 if(a.family==='cycling')return {source:'Road bicycle',url:'https://static.giant-bicycles.com/pdf/giant-contend-ar-1-en-gb-3400.pdf'}
 if(a.family==='chinbar')return {source:'Straight pull-up bar',url:'https://www.roguefitness.com/rogue-mil-pull-up-station'}
 if(a.family==='viking')return {source:'Watson PL Viking Press',url:'https://watsongym.co.uk/product/viking-press/'}
 if(a.family==='dips')code='MG55'
 if(a.family==='pullover')code='MG90'
 if(a.family==='landmine')return {source:'Standing landmine',url:'https://kensui.com/products/landmine-row-handle'}
 if(a.family==='tbar')code='PG12'
 if(a.family==='armcurl'&&/plate loaded/.test(r.exercise_id))code='MG60'
 if(a.family==='armcurl'&&r.exercise_id==='machine preacher curls')code='MN6P'
 if(a.family==='rear'&&r.exercise_id==='plate loaded rear kick')code='MG40'
 if(a.family==='rear'&&r.exercise_id==='glute press machine')code='MN4P'
 if(a.family==='lowerextra'&&a.variant!=='selectorized-squat')return {source:'Equipment study',url:''}
 let spec=product.find(s=>s.code===code)
 if(!spec&&!names[a.family])spec=product.find(s=>s.exercises?.includes(r.stored_label))
 const urls={highrow:'https://shop.lifefitness.com/products/hammer-strength-iso-lateral-high-row',ilrow:'https://shop.lifefitness.com/products/hammer-strength-plate-loaded-iso-lateral-row',panatta:'https://panattasport.com/en/free-weight-special/high-row/',pendulum:'https://atlantisstrength.com/gym-equipment/pw212',axiom:'https://www.lifefitness.com/en-us/catalog/strength-training/selectorized/axiom-series-chest-press'}
 return {source:spec?(spec.code.startsWith('OTHER-')?spec.name:'Technogym '+spec.code):names[a.family]||'Equipment study',url:urls[a.family]||spec?.url||''}
}
const oldCache=new Map(),list=[]
for(const r of scope){
 const k=record(r),entry=index.get(k),id=r.exercise_id,media=getGuideMedia('exercise',id,r.attachment||undefined,r.position||undefined)
 const original=[media?.thumbnail,...(media?.images||[]),media?.closeup].filter(Boolean).map(url=>{
   const file=fileURLToPath(url)
   if(!oldCache.has(file))oldCache.set(file,{file:relative(app,file).replaceAll('\\','/'),sha256:hash(read(file))})
   return oldCache.get(file)
 })
 const old=[r.thumbnail,r.start,r.finish,r.detail].filter(Boolean)
 assert.deepEqual(old,original.map(o=>o.file),'Preview paths changed '+k)
 const x={exercise_id:id,attachment:r.attachment,position:r.position,action:r.action,wave:r.wave,original,model:entry?.model||'',status:entry?.status||why(r)}
 records.push(x)
 if(entry){
   const a=assets.get(entry.model)
   const ref=station(a,r)
   Object.assign(x,ref)
   const detail=a.detail?.label||({rear:'Foot placement',glute:'Foot placement',chair:'Forearm supports',cycling:'Handlebar',core:a.variant==='MNBC'?'Shoulder straps':'Back roller',laterals:'Elbow support',pullover:'Elbow support'}[a.family])||(a.family==='lowerextra'&&a.variant.includes('curl')?'Roller contact':/leg press/.test(id)?'Foot placement':'Grip')
   list.push({id,name:r.stored_label,model:a.model,position:r.position,label:GRIPS?.[r.position]||r.attachment||r.position||'Base',...ref,detail,provisional:entry.status==='provisional',approved:entry.status==='approved example'})
 }
}
const stats={scope:scope.length,review:300,protected:9,alias:1,studyKeys:index.size,distinctIDs:new Set(list.map(x=>x.id)).size,base:list.filter(x=>x.label==='Base').length,
  pending:300-index.size,models:assets.size-examples.length,unboundExamples:examples.length,files:occupied.size,
  collisionStudies:records.filter(r=>r.model&&r.action==='COLLISION').length}
const study={stats,preview:commit,lab:'8af0de4587c4c40d8bf7eacecdf596fac1f793db',assignment:sha('agent-1.csv'),status:'Local art review only. No app installation or saved setup changes.',families,records,art:[...assets.values()],examples,duplicatePairs:cases,unrendered:missing}
const combined=assets.get('bilateral/mg25Base')?.fit
if(combined)for(const e of examples.filter(o=>o.model.startsWith('mg25single/'))){
 const old=assets.get(e.model).camera[0].fit
 e.adjust=[100*(old[0]-combined[0])/combined[2],100*(old[1]-combined[1])/combined[2],old[2]/combined[2]]
}
write(dir('coverage.json'),JSON.stringify(study,null,2))
const cols=['exercise_id','attachment','position','action','wave','status','model','thumb','start','finish','detail','source','url']
const csvCell=s=>'"'+String(s??'').replaceAll('"','""')+'"'
write(dir('coverage.csv'),[cols.join(','),...records.map(o=>cols.map(c=>csvCell(o[c]??assets.get(o.model)?.files[c]?.file)).join(','))].join('\r\n'))
const ui=read(resolve(app,'js/ui/exercise-guide.js'),'utf8')
const cut=ui.slice(ui.indexOf('function cutout(img)'),ui.indexOf('export function wireGuideArt(root)'))
assert(cut.startsWith('function cutout(img)')&&cut.length<9000)
const files={}
for(const [id,a] of assets)files[id]=Object.fromEntries(Object.entries(a.files).map(([k,o])=>[k,'data:image/webp;base64,'+read(dir(o.file)).toString('base64')]))
const data={list:list.concat(examples),files,stats}
const markup=read(dir('review.html'),'utf8').replace('/*DATA*/',()=>JSON.stringify(data)).replace('/*CUTOUT*/',()=>cut)
write(dir('index.html'),markup)
console.log(stats,'repeated pairs',cases,'missing',missing.slice(0,5))
