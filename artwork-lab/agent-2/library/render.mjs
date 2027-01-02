import sharp from 'sharp'
import {mkdir,writeFile,rename,readFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {render} from '../../renderer/ink.mjs'
import {checkBody} from '../../library/athlete.mjs'
import {dir,jobs,full,framing,shot,json} from './models.mjs'
import assert from 'node:assert/strict'
sharp.cache(false);sharp.concurrency(1)
const options=process.argv.slice(2)
const hash=v=>createHash('sha256').update(v).digest('hex')
const exportOne=async j=>{
 const out=dir+'renders/'+j.key+'/'
 const detailOnly=options.includes('--details')
 if(existsSync(out+'scene.json')&&!options.includes('--force')&&!detailOnly)return
 await mkdir(out,{recursive:true})
 const pair=[j.model(0),j.model(1)]
 const {thumb,t,side,label,spec,detail}=shot(j,pair)
 const old=detailOnly?json('renders/'+j.key+'/scene.json'):null
 if(old&&JSON.stringify(old.detail)===JSON.stringify({...spec,label,t,side}))return
 const {camera,fit}=old?{camera:old.full,fit:old.fit}:framing(j)
 if(old)assert.equal(thumb,old.thumb)
 for(let i=0;i<=8;i++)checkBody(i===0?pair[0]:i===8?pair[1]:j.model(i/8))
 const files=old?.files||{}
 for(const [role,m,cam,size] of [['start',pair[0],camera,480],['finish',pair[1],camera,480],['contact',pair[t],detail,j.focus?480:320],['thumb',pair[thumb],camera,160]]){
   if(old&&role!=='contact')continue
   const tiny=role==='thumb'
   const px=j.focus?(tiny?1090:1800):(tiny?680:960)
   const buf=await render(m,cam,px,'ink',tiny).resize(size).webp({lossless:true,effort:2}).toBuffer()
   const file=role+'.webp'
   files[file]=hash(buf)
   await writeFile(out+file,buf)
   if(tiny){
     const png=await sharp(buf).resize(40).png().toBuffer()
     await writeFile(out+'40.png',png);files['40.png']=hash(png)
   }
   if(j.focus&&!tiny){
     const hd=await render(m,cam,2420).resize(1440).webp({lossless:true,effort:4}).toBuffer()
     await writeFile(out+role+'-master.webp',hd);files[role+'-master.webp']=hash(hd)
   }
 }
 assert.notEqual(files['start.webp'],files['finish.webp'])
 const {cx,cy,size}=camera
 await writeFile(out+'scene.tmp',JSON.stringify({id:j.id,slug:j.key,family:j.family,fit,group:j.group,full:{...full,cx,cy,size},detail:{...spec,label,t,side},thumb,files},null,2))
 await rename(out+'scene.tmp',out+'scene.json')
 console.log(j.i+1,j.key)
}
for(const j of jobs){
 if(!j.model||!(options.includes(j.key)||options.includes(j.family)||options.includes('--all')||options.includes('--focus')&&j.focus))continue
 try{await exportOne(j)}catch(e){console.error('FAILED',j.id,e.message);process.exitCode=1}
}
