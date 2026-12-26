// Sample intermediate travel without touching the application or any shared sheet.
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {preflight,assignmentHash} from './agent3-guard.mjs'
import {checkBody} from './athlete.mjs'
import {studyCamera} from '../studies/build.mjs'
import {render} from '../renderer/ink.mjs'
import sharp from 'sharp'
const root=fileURLToPath(new URL('../comparisons/library/',import.meta.url))
const batches=await preflight(process.argv.slice(2))
for(const {family,entries,scene} of batches){
 const tiles=[],records=[]
 for(const [i,e] of entries.entries()){
   const pair=[scene(e,0),scene(e,1)],cam=studyCamera(e.view,pair)
   const record={id:e.id,framing:[cam.cx,cam.cy,cam.size],samples:17,smallestMargin:480,maxFlex:{elbow:0,knee:0,wrist:0},contacts:[]}
   for(let j=0;j<=16;j++){
     const m=j%16?scene(e,j/16):pair[j/16]
     checkBody(m)
     for(const a of m.pose.arms){
       record.maxFlex.elbow=Math.max(record.maxFlex.elbow,a.flex)
       record.maxFlex.wrist=Math.max(record.maxFlex.wrist,a.bend)
     }
     for(const l of m.pose.legs)record.maxFlex.knee=Math.max(record.maxFlex.knee,l.flex)
     for(const o of m.meshes)if(cam.show(o.group))for(const p of o.verts){
       const [x,y]=cam.project(p)
       const gap=240-Math.max(Math.abs(x-cam.cx),Math.abs(y-cam.cy))*480/cam.size
       record.smallestMargin=Math.min(record.smallestMargin,gap)
     }
     if(e.kind==='ball')assert.equal(m.audit.gaps.length,6)
     if(e.id==='band assisted pull up'&&j)for(const [z,line] of m.audit.lines.entries()){
        assert.deepEqual(line.anchor,record.contacts[0].lines[z].anchor)
        assert.ok(line.span<record.contacts[j-1].lines[z].span)
     }
     if(e.id==='lateral raise with bands'){
        const {lines}=m.audit
        for(const [z,line] of lines.entries()){
          assert.ok(Math.abs(line.anchor[0])===209&&line.anchor[1]===54&&line.anchor[2]===10)
          if(j)assert.ok(line.span>record.contacts[j-1].lines[z].span)
        }
     }
     record.contacts.push({t:j/16,...m.audit})
     if(j%4===0){
        const input=await render(m,cam,720,'ink').resize(234).png().toBuffer()
        tiles.push({input,top:i*238,left:j/4*234})
     }
   }
   records.push(record)
   console.log(e.id,'minimum projected margin',record.smallestMargin.toFixed(2))
 }
 const dest=root+family+'/'
 await sharp({create:{width:1170,height:238*entries.length,channels:3,background:'#f7f9fa'}})
 .composite(tiles).png().toFile(dest+'motion.png')
 await writeFile(dest+'motion.json',JSON.stringify({family,assignmentHash,records},(k,n)=>typeof n==='number'?+n.toFixed(5):n,2)+'\n')
 assert.ok(records.every(r=>r.smallestMargin>=2),'Review travel fit for '+family)
}
