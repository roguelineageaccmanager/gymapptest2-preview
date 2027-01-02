import sharp from 'sharp'
import {dir,json,jobs,names} from './jobs.mjs'
import {existsSync} from 'node:fs'
const specific=process.argv.slice(2)
const records=jobs.filter(j=>(!specific.length||specific.includes(j.family))&&existsSync(dir('rendered/'+j.family+'/manifest.json'))).map(j=>[j,json('rendered/'+j.family+'/manifest.json').variants[j.variant]]).filter(([,v])=>v)
const n=133,cols=3,cell=n*3,h=n+21
for(let page=0;page*18<records.length;page++){
 const part=records.slice(18*page,18*(page+1)),images=[]
 for(const [i,[j,r]] of part.entries()){
  const x=i%cols*cell,y=Math.floor(i/cols)*h
  for(const [k,v] of ['start','finish','detail'].entries())if(r.files[v])images.push({input:await sharp(dir(r.files[v].file)).resize(n).png().toBuffer(),left:x+k*n,top:y})
  if(!r.files.detail)images.push({input:await sharp(dir(r.files.thumb.file)).resize(40).png().toBuffer(),left:x+2*n+40,top:y+48})
  const title=j.family+' · '+j.variant
  images.push({input:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="395" height="19"><rect width="100%" height="100%" fill="#dde7ea"/><text x="6" y="14" font-family="Arial" font-size="12">'+title+'</text></svg>'),left:x,top:y+n})
 }
 await sharp({create:{width:cols*cell,height:Math.ceil(part.length/cols)*h,channels:3,background:'#fafcfd'}}).composite(images).png().toFile(dir((specific.length?'test':'check')+page+'.png'))
}
console.log(records.length,'pairs')
