import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync as write,existsSync,renameSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {dir,json,sha,hash,jobs,names,load} from './jobs.mjs'
import {studyCamera} from '../../studies/build.mjs'
import {render} from '../../renderer/ink.mjs'
import {checkBody} from '../../library/athlete.mjs'
import {full,detail} from '../rows/camera.mjs'
import {stage,contact,open} from './stage.mjs'
import sharp from 'sharp'
sharp.cache(false);sharp.concurrency(1)
const writeJSON=(p,obj)=>{write(dir(p+'.tmp'),JSON.stringify(obj,null,2));renameSync(dir(p+'.tmp'),dir(p))}
async function output(file,m,camera,role) {
 const px=role==='thumb'?160:role==='detail'?288:480
 const data=await render(m,camera,role==='thumb'?960:1536,'ink',role==='thumb'||role==='detail').resize(px).webp({lossless:true,effort:2}).toBuffer()
 const {data:alpha,info}=await sharp(data).extractChannel(3).raw().toBuffer({resolveWithObject:true})
 assert.equal(px,info.width);assert.equal(px,info.height)
 let left=px,top=px,right=0,bottom=0,ink=0,aa=0
 for(let i=0;i<alpha.length;i++){
  if(alpha[i]<2)continue
  if(alpha[i]<254)aa++
  ink++
  const x=i%px,y=Math.floor(i/px)
  if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;if(y>bottom)bottom=y
 }
 assert(ink>px*px*.008&&ink<px*px*.95&&aa>0&&Math.min(left,top,px-right-1,px-bottom-1)>0,file+' alpha or crop')
 write(dir(file),data)
 return {file,px,sha256:hash(data),bounds:[left,top,right,bottom]}
}
async function run(f){
 const group=jobs.filter(j=>j.family===f)
 if(!group.length)return
 const path='rendered/'+f+'/'
 mkdirSync(dir(path),{recursive:true})
 const mod=await load(group[0]),get=(j,t)=>mod.scene(j.entry||j.variant,t)
 const code=sha(group[0].path)
 const proof={family:f,source:group[0].path,sha256:code,checks:null,camera:{...full,roll:0,stationYaw:open.has(f)?180:0},variants:{}}
 const old=existsSync(dir(path+'manifest.json'))?json(path+'manifest.json'):null
 const configs=group.map(j=>{
  const v=j.variant
  const time=mod.hasDetail===false||f==='pressvariants'||!mod.views?.detail||mod.detailVariants&&!mod.detailVariants.includes(v)?null:(mod.detailTime?.(v)??mod.views.detail.t??.33)
  return {job:j,time,pose:()=>[stage(get(j,0),f),stage(get(j,1),f)],contact:()=>time==null?null:contact(mod.contact?mod.contact(v,time):get(j,time),f)}
 })
 if(f==='sled'){
  for(const j of group)for(let i=0;i<=8;i++)checkBody(get(j,i/8))
  proof.checks={samples:9*group.length}
 }else proof.checks=await mod.validate()
 console.log(f,'geometry passed',group.length)
 const by=new Map()
 for(const c of configs){
  const k=mod.fitGroup?.(c.job.variant)??(f==='sled'||f==='smith'?c.job.variant:f==='cycles'||f==='cardiofive'||f==='seatedcardio'||f==='stairs'?c.job.variant:f==='treadmill'?(/curved/i.test(c.job.variant)?'curved':/manual/i.test(c.job.variant)?'manual':'powered'):f)
  if(!by.has(k))by.set(k,[])
  by.get(k).push(c)
 }
 for(const subset of by.values()){
  const all=subset.map(c=>({...c,models:c.pose(),inset:c.contact()}))
  const cam=studyCamera({...full,pad:1.088},all.flatMap(a=>a.models))
  const contacts=all.map(a=>a.inset).filter(Boolean)
  const dcam=contacts.length?studyCamera({yaw:detail.yaw,elevation:detail.elevation,groups:mod.views.detail.groups,pad:1.096},contacts):null
  for(const [role,view] of [['full',cam],['detail',dcam]]){
   if(!view||!mod.cameraFit)continue
   const fit=mod.cameraFit(all[0].job.variant,role)
   if(!fit)continue
   assert(fit.length===3&&fit.every(Number.isFinite)&&fit[2]>0)
   for(const c of all)assert.deepEqual(mod.cameraFit(c.job.variant,role),fit)
   Object.assign(view,{cx:fit[0],cy:fit[1],size:fit[2]})
  }
  for(const {job:j,time,models,inset} of all){
   const key=j.variant,rec={tuples:j.tuples,fit:[cam.cx,cam.cy,cam.size],files:{},audit:models.map(m=>m.audit||{})}
   if(inset)rec.detail={time,yaw:detail.yaw,elevation:detail.elevation,roll:0,fit:[dcam.cx,dcam.cy,dcam.size]}
   rec.stationYaw=models[0].audit?.stationYaw??proof.camera.stationYaw
   const prev=old?.variants?.[key]
   if(!process.env.REDO&&old?.sha256===code&&prev&&JSON.stringify(prev.fit)===JSON.stringify(rec.fit)&&JSON.stringify(prev.detail)===JSON.stringify(rec.detail)&&Object.values(prev.files).every(a=>existsSync(dir(a.file))&&sha(a.file)===a.sha256)){
    rec.files=prev.files
   }else{
    for(const role of ['start','finish','thumb',...(inset?['detail']:[])]){
     const isDetail=role==='detail'
     rec.files[role]=await output(path+key+'-'+role+'.webp',isDetail?inset:models[+(role==='finish')],isDetail?dcam:cam,role)
    }
   }
   if(!j.entry?.still)assert.notEqual(rec.files.start.sha256,rec.files.finish.sha256,j.model)
   proof.variants[key]=rec
   writeJSON(path+'manifest.json',proof)
  }
 }
 console.log(f,'finished',Object.keys(proof.variants).length)
}
if(process.argv[2]==='--one'){await run(process.argv[3])}
else{
 const queue=process.argv.length>2?process.argv.slice(2):names.slice()
 const errors=[]
 const worker=async()=>{while(queue.length){
   const name=queue.shift()
   const status=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[dir('render.mjs'),'--one',name],{stdio:'inherit',windowsHide:true});child.on('close',resolve);child.on('error',reject)})
   if(status!==0)errors.push(name)
 }}
 await Promise.all(Array.from({length:Math.min(4,queue.length)},worker))
 if(errors.length){console.error('Failed families',errors);process.exitCode=1}
}
