'use strict'
const $=q=>document.querySelector(q)
const groups={'All studies':()=>true,'Floor and strength':e=>e.family==='floorwork','Mobility':e=>e.family==='mobility','Implements':e=>e.family==='implements','Balls and rollers':e=>e.family==='supports','Setup and hold':e=>e.frameType==='setup and position','Check guide':e=>e.guideIssue,'No guide steps':e=>e.stepCount===0,'Camera notes':e=>e.obscured,'Phone captures':e=>e.phones.length}
const choices=Object.keys(groups)
let list=window.exercises,at=0
const dialog=$('dialog')
const element=(tag,txt,cls)=>{const a=document.createElement(tag);if(txt)a.textContent=txt;if(cls)a.className=cls;return a}
const swap=(query,...kids)=>$(query).replaceChildren(...kids)
const text=(q,value)=>$(q).textContent=value
function image(src,alt){const a=element('img');a.src=src;a.alt=alt;return a}
function zoom(url,label){
 dialog.querySelector('img').src=url
 dialog.querySelector('img').alt=label
 text('dialog span',label)
 dialog.showModal()
}
function frame(url,label,hd=url){
 const b=element('button','','frame')
 b.setAttribute('aria-label','Enlarge '+label.toLowerCase())
 b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6m0 6 7-7"/></svg>'
 b.prepend(image(url,label))
 b.onclick=()=>zoom(hd,label)
 return b
}
function panel(url,label,sub,hd){
 const f=element('figure'),caption=element('figcaption',label)
 caption.append(element('small',sub))
 f.append(frame(url,label,hd),caption)
 return f
}
function show(index){
 if(index<0||index>=list.length)return
 at=index
 const e=list[index],folder='renders/'+e.key+'/'
 $('#pick').value=e.key
 text('h1',e.name)
 document.title=e.name+' · Gym Tracker'
 text('#gear',e.equipment.slice(0,1).toUpperCase()+e.equipment.slice(1))
 text('#kind','Custom study')
 text('#count',(index+1)+' / '+list.length)
 $('#next').disabled=index===list.length-1
 $('#prev').disabled=!index
 $('#more').open=false
 const captions=e.frameType==='setup and position'?['Setup','Position']:['Start','Finish']
 swap('#stage',...['start','finish','contact'].map((key,i)=>panel(folder+key+'.webp',i===2?e.detail:captions[i],i===2?'Detail':'Full pose',undefined)))
 swap('.miniatures',...[frame(e.old.start,'Previous '+captions[0]),frame(e.old.finish,'Previous '+captions[1])])
 swap('#thumb',...[0,1].map(n=>{const s=element('div','','sample'),img=image(folder+'40.png',n?'':e.name);img.height=img.width=40;s.append(img);return s}))
 text('#subtitle',e.guideIssue?'Guide discrepancy':e.obscured?'Camera notes':e.model)
 const labels=e.notes.slice()
 
 if(e.shared)labels.push('Other IDs use these originals. Keep their files intact.')
 if(e.crop)labels.push('The original touches a canvas edge. Both new poses have a clear margin.')
 
 
 swap('#notes',...labels.map(n=>element('p',n)))
 const links=[]
 if(e.phones.length){
   links.push(element('span','Preview on phone','muted'))
   for(const p of e.phones)for(const mode of ['guide','plan']){
      const title=p.width+' px · '+p.palette+' · '+(p.clear?'Clear':'Filled')+' · '+(p.outlines?'Outlines':'No outlines')
      const b=element('button',p.width+' px '+(mode==='guide'?'guide':'plan'),'phone')
      b.title=title
      b.onclick=()=>zoom('phones/'+p[mode],title)
      links.push(b)
   }
 }
 $('#phones').hidden=!links.length;swap('#phones',...links)
 const extra=element('ul')
 const add=v=>extra.append(element('li',v))
 add(e.exercise_id+' · Base setup with no attachment or position override')
 {
   for(const v of e.previous)add('Previous artwork — '+v)
   add('Full pose and thumbnail at +65° yaw, +32° elevation. Detail at +28° yaw, +61° elevation. Both use zero roll.')
   add(e.model+' · '+e.checked+' · Thumbnail from the '+captions[e.thumb].toLowerCase())
   if(e.detailGroups)add('Isolated detail showing '+e.detailGroups.join(', ')+'. The camera angle stays fixed.')
   if(e.fit.length>1)add('Framing shared with '+e.fit.filter(v=>v!==e.name).join(' and ')+'.')
 }
 for(const v of e.flags)add(v)
 
 const seen=new Set()
 for(const href of e.references){
   const u=new URL(href),title=u.hostname.includes('github.com')?'Pinned guide source':u.hostname.includes('eleiko')?'Plate dimensions':u.hostname.includes('technogym')||u.hostname.includes('roguefitness')?'Equipment reference':'Movement reference'
   if(seen.has(title))continue
   const li=element('li'),a=element('a',title);a.href=href;a.target='_blank';a.rel='noopener noreferrer';li.append(a);extra.append(li);seen.add(title)
 }
 swap('#extra',extra)
 if(location.hash!=='#'+e.key)location.replace('#'+e.key)
}
function selectGroup(id,key){
 $('#filter').value=id
 list=window.exercises.filter(groups[id])
 swap('#pick',...list.map(e=>new Option(e.name,e.key)))
 show(Math.max(0,list.findIndex(e=>e.key===key)))
}
for(const v of choices)$('#filter').add(new Option(v+' ('+window.exercises.filter(groups[v]).length+')',v))
$('#filter').onchange=e=>selectGroup(e.target.value,list[at].key)
$('#pick').onchange=e=>show(e.target.selectedIndex)
$('#next').onclick=()=>show(at+1)
$('#prev').onclick=()=>show(at-1)
$('#switch').onclick=()=>$('#switch').setAttribute('aria-pressed',String(document.body.classList.toggle('dark')))
$('dialog button').onclick=()=>dialog.close()
dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
window.onkeydown=e=>{
 if(dialog.open||e.target.tagName==='SELECT'||e.metaKey||e.ctrlKey||e.altKey)return
 if(e.key==='ArrowRight')show(at+1)
 if(e.key==='ArrowLeft')show(at-1)
}
window.onhashchange=()=>{
 const key=location.hash.slice(1)
 if(key!==list[at].key)selectGroup(choices[0],key)
}
selectGroup(choices[0],location.hash.slice(1))

