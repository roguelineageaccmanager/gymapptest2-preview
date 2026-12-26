// Lab-only selection sheet. Only existing verified Agent 2 exports are inputs.
import sharp from 'sharp'
import fs from 'node:fs'
import {lab,guard,rows} from './agent2-gate.mjs'
const dir=lab+'comparisons/library/agent2-handoff/'
const records=guard(JSON.parse(fs.readFileSync(dir+'manifest.json')).records)
const selections=[
 [128,'Barbell'],[25,'Adjustable bench'],[177,'Dumbbells'],
 [150,'Scott bench'],[110,'Flat bench'],[133,'Half rack'],
 [24,'Weight plate'],[85,'Kettlebell'],[178,'Barbell'],
 [199,'Close grip','close'],[199,'Wide grip','wide'],[199,'Close and wide','detail']
]
const layers=[],width=1744,height=1502
const canvas=(w,h)=>sharp({create:{width:w,height:h,channels:3,background:'#f4f7f7'}})
const svg=(left,top,w,h,body)=>layers.push({left,top,input:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'">'+body+'</svg>')})
const label=(v,x,y,px,color='#142e32',weight=700,align='start')=>'<text font-family="Arial" font-weight="'+weight+'" font-size="'+px+'" fill="'+color+'" x="'+x+'" y="'+y+'" text-anchor="'+align+'">'+v+'</text>'
svg(0,0,width,122,'<rect width="100%" height="100%" fill="#132f33"/>'+label('GYM TRACKER    /    EXERCISE ARTWORK',32,40,18,'#8ce2ce')+label('Free weights',30,92,42,'white')+label('214 exercises      216 setups',width-32,88,23,'#d7f0eb',600,'end'))
for(const [i,[idx,tag,variant]] of selections.entries()){
  const get=v=>records.find(r=>r.id===rows[idx].id&&r.position===(v||null))
  const detail=variant==='detail',r=get(detail?'close':variant)
  const left=22+(i%3)*570,top=143+Math.floor(i/3)*338,w=558
  const name=detail?'T-Bar Row · Grip views':r.name
  svg(left,top,w,54,label(name,12,30,name.length>25?19:21)+label(tag,w-11,30,17,'#176250',600,'end')+'<path d="M12 46 H546" stroke="#bfd3cf"/>')
  const files=detail?[r.files.grip,get('wide').files.grip]:[r.files.start,r.files.finish]
  for(const [j,f] of files.entries()){
    layers.push({left:left+8+j*275,top:top+53,input:await sharp(lab+'../'+f.path).resize(268).png().toBuffer()})
  }
}
await canvas(width,height).composite(layers).png().toFile(dir+'sampler.png')
