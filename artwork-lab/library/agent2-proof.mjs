import sharp from 'sharp'
import fs from 'node:fs'
import {lab,guard} from './agent2-gate.mjs'
for(const family of process.argv.slice(2)){
 const dir=lab+'comparisons/library/agent2-'+family+'/'
 const {records}=JSON.parse(fs.readFileSync(dir+'index.json'))
 guard(records)
 const tiles=[]
 for(const [i,r] of records.entries()){
   for(const [j,f] of r.files.entries()){
     const img=sharp(lab+f.asset)
     if(j===2){
       for(const [k,bg] of ['#f5f6f7','#23252a','#526471'].entries()){
         tiles.push({left:i%7*165+k*54,top:Math.floor(i/7)*54,input:await img.clone().resize(48).flatten({background:bg}).png().toBuffer()})
       }
     }
   }
 }
 await sharp({create:{width:Math.min(7,records.length)*165,height:Math.ceil(records.length/7)*54,channels:3,background:'#adb7ba'}}).composite(tiles).png().toFile(dir+'thumbs.png')
}
