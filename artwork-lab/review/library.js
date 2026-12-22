/* global document, window, localStorage, Blob, URL, fetch, Option, location, history */
const $=q=>document.querySelector(q)
const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el}
const asset=url=>window.artImages?.[url]||url
const image=(src,alt)=>{const img=node('img');img.alt=alt;img.src=asset(src);return img}
const storage='gym.artworkLab.v3'
const labels={pulldowns:'Pulldown handles',mnlc:'Lat bar',m5800:'Kinesis One',flypads:'Dedicated fly stations',mnnc:'Dual fly',cablework:'Two-arm cable',singlecable:'One-arm cable',kneelingcable:'Kneeling cable',curls:'Curls',press:'Chest presses & flyes',shoulders:'Shoulders',hinge:'Deadlifts & rows',squats:'Squats',extensions:'Triceps',treadmill:'Treadmills',cycles:'Cycles',handle:'D-handle',softhandle:'Soft handle',vbar:'V-bar',latbar:'Lat bar',ergowideover:'Wide overhand support',mediumhandle:'Medium parallel',widehandle:'Wide parallel',neutralhandle:'Close parallel',feetStandard:'Standard',feetNarrow:'Narrow',feetWide:'Wide',feetHigh:'High',feetLow:'Low',wide:'Wide',overhand:'Overhand',underhand:'Underhand',neutral:'Neutral',ezbar:'EZ bar',bar:'Straight bar',rope:'Rope'}
const label=k=>labels[k]||k.toUpperCase()
function setup(s){
 if(s.study)return s.study
 if(s.variant)return label(s.variant)+' study'
 if(!s.attachment&&!s.position)return 'Base'
 return [s.attachment,s.position].filter(Boolean).map(label).join(' · ')
}
const link=(text,href)=>{const a=node('a',text);a.href=href;a.target='_blank';a.rel='noopener';return a}
const button=(text,fn,cls)=>{const b=node('button',text,cls);b.onclick=fn;return b}
const hash=()=>decodeURIComponent(location.hash.slice(1)).split('|')
async function init(){
 const data=window.artLibrary||await (await fetch('../comparisons/library/catalog.json')).json()
 const {inventory,totals,source,art,unmapped,hardware}=data
 const portable=!!window.artLibrary
 if(portable){$('nav').hidden=true;$('#group').options[0].text='Studies'}
 const marks=(()=>{try{return JSON.parse(localStorage.getItem(storage)||'{}')}catch{return {}}})()
 const persist=()=>{try{localStorage.setItem(storage,JSON.stringify(marks));$('#hint').textContent='Saved on this device. Decisions apply to this setup only.'}catch{$('#hint').textContent='Local storage unavailable. Export your reviews to keep them.'}}
 const key=(e,i)=>[e.id,setup(e.setups[i])].join('|')
 for(const v of unmapped)inventory.find(e=>e.id===v.id).setups.push(v)
 const proposed=e=>e.setups.find(s=>s.candidate)
 const family=k=>Object.keys(art).filter(stem=>art[stem].family===k).length
 $('#count').textContent=totals.base+' of '+totals.exercises+' exercises · '+totals.choices+' of '+totals.options+' options'
 const types=Object.keys(totals.byFamily).sort((a,b)=>label(a).localeCompare(label(b)))
 for(const k of types)$('#type').add(new Option(label(k)+' ('+family(k)+')',k))
 let active=inventory.find(e=>e.id===hash()[0])||inventory.find(e=>e.id==='single arm lat pulldown')
 let kit=null
 let idx=Number(hash()[1]??(hash()[0]?0:1))
 if(!active.setups[idx])idx=0
 if(!proposed(active))$('#group').value='all'
 const order=inventory.slice().sort((a,b)=>a.name.localeCompare(b.name))
 function matches(e){
   const q=$('#q').value.trim().toLowerCase(),group=$('#group').value
   const words=[e.name,e.id,e.equipment,...e.stations,...e.setups.flatMap(s=>[s.family,s.attachment,s.position,setup(s)])].join(' ').toLowerCase()
   return (!kit||e.setups.some(s=>s.attachment===kit))&&q.split(/\s+/).every(w=>words.includes(w))&&(!$('#type').value||e.setups.some(s=>s.family===$('#type').value))&&
     (group==='all'||group==='drawn'&&proposed(e)||group==='queue'&&e.setups.some(s=>!s.candidate)||group==='marks'&&e.setups.some((s,i)=>marks[key(e,i)]))
 }
 function filter(reset){
   $('#parts').hidden=true
   const list=$('#list'),items=order.filter(matches)
   $('#result').textContent=items.length+' results · '+totals.unique+' distinct studies across all families'
   list.replaceChildren()
   if(!items.length){$('#viewer').hidden=true;list.append(node('p','No matches. Try All exercises or clear a filter.'));return}
   if(reset||!items.includes(active)){
     active=items[0]
     idx=Math.max(0,active.setups.findIndex((s,i)=>kit?s.attachment===kit:$('#group').value==='marks'?marks[key(active,i)]:$('#type').value?s.family===$('#type').value:$('#group').value==='queue'?!s.candidate:s.candidate))
     list.scrollTop=list.scrollLeft=0
   }
   for(const e of items){
     const x=kit?e.setups.find(s=>s.attachment===kit&&s.candidate):proposed(e)
     const el=button('',()=>{
       active=e
       idx=Math.max(0,e.setups.findIndex((s,i)=>kit?s.attachment===kit:$('#group').value==='marks'?marks[key(e,i)]:$('#type').value?s.family===$('#type').value:$('#group').value==='queue'?!s.candidate:s.candidate))
       show()
     },'row')
     el.dataset.id=e.id
     const im=node('img');im.alt='';im.loading='lazy'
     if(x||!portable)im.src=asset(x?'../'+x.candidate+'-thumb.webp':'../../'+e.setups[0].shipped.at(-1))
     else im.hidden=true
     const title=node('span',e.name)
     title.append(node('small',x?label(x.family)+(e.setups.length>1?' · '+(e.setups.length-1)+' options':''):'Original · '+e.equipment))
     el.append(im,title);list.append(el)
   }
   show()
 }
 function picture(src,caption,full=src){
   const btn=button('',()=>{
     const img=$('dialog img')
     img.alt=caption;img.src=asset(full)
     $('.stage').classList.remove('native')
     $('#zoom').textContent='Native size'
     $('dialog').showModal()
   },'pic')
   const tile=node('div','','paper')
   tile.append(image(src,caption))
   btn.append(node('span',caption),tile)
   return btn
 }
 function show(){
   const e=active,s=e.setups[idx],stem=s.candidate,meta=art[stem]
   const detail=meta?.detail,tag=key(e,idx)
   for(const el of $('#list').children)el.classList.toggle('on',el.dataset.id===e.id)
   $('#parts').hidden=true
   $('#viewer').hidden=false
   $('h2').textContent=e.name
   $('#label').textContent=e.equipment+'  /  '+(!meta?'Original only':s.study?'Machine study':meta.approved?'Approved study':'Study · '+label(s.family))
   $('#links').replaceChildren(...e.stations.filter(k=>source[k]).map(k=>link(k,source[k])))
   $('#choices').replaceChildren()
   if(e.setups.length>1)for(const [i,opt] of e.setups.entries())$('#choices').append(button(setup(opt),()=>{idx=i;show()},idx===i?'on':''))
   $('#notice').textContent=e.id==='plate loaded low row'?'Neutral and overhand were approved separately. The existing Close and Wide labels still need a contact mapping.':s.status==='provisional'?'Provisional station match. Manufacturer-specific use is unverified.':!meta?portable?'Awaiting a new drawing. Original artwork is available in the local lab.':'Awaiting a new drawing. Only the original artwork is shown.':s.attachment==='handle'||s.attachment==='softhandle'?'Two drawings share the existing D-handle / Soft Handle control.':''
   $('#old').hidden=portable||!meta||!s.shipped
   const proposed=$('#art'),original=$('#oldart')
   proposed.replaceChildren();original.replaceChildren()
   proposed.classList.toggle('detail',!!detail)
   if(meta){
     for(const role of ['start','finish',...(detail?[detail]:[])]){
       const url='../'+stem+'-'+role+'.webp'
       proposed.append(picture(url,role==='start'?'Start':role==='finish'?'Finish':role==='grip60'?'Grip · 60°':s.position?.startsWith('feet')||['mg50','mnac','mg75'].includes(s.family)?'Foot placement':'Contact',meta.masters?url.replace('/exports/','/prototypes/'):url))
     }
   }
   if(!portable&&s.shipped&&(!meta||$('#before').checked)){
     const a=s.shipped
     original.classList.toggle('detail',a.length===4)
     if(a.length===1)original.append(picture('../../'+a[0],'Original · equipment only'))
     else for(const [j,src] of a.slice(0,-1).entries())original.append(picture('../../'+src,'Original · '+['start','finish','detail'][j]))
   }
   const detailBox=$('#info')
   detailBox.hidden=portable&&!meta
   if(portable&&!meta)detailBox.replaceChildren()
   else detailBox.replaceChildren(image(meta?'../'+stem+'-thumb.webp':'../../'+s.shipped.at(-1),'48 px preview'),node('span','48 px thumbnail · '+(meta?'Select an image to inspect the '+(meta.masters?'1536 px master.':'export.'):'Original Preview file.')))
   if(!portable&&meta)detailBox.append(link('Phone view','study-phone.html?art='+encodeURIComponent(stem)+'&theme=dark&fit=whole'))
   $('#mark').value=marks[tag]?.decision||''
   $('#note').value=marks[tag]?.note||''
   $('#decision').hidden=!meta
   $('#hint').textContent=meta?'Local review only. Changes stay separate from the app.':''
   const update=()=>{
     const decision=$('#mark').value,note=$('#note').value
     if(!decision&&!note)delete marks[tag]
     else marks[tag]={id:e.id,attachment:s.attachment,position:s.position,study:s.variant,asset:stem,decision,note}
     persist()
   }
   $('#mark').onchange=$('#note').oninput=update
   try{history.replaceState(null,'','#'+encodeURIComponent(e.id)+'|'+idx)}catch{/* file preview */}
 }
 $('#q').oninput=$('#type').onchange=$('#group').onchange=()=>{kit=null;filter(true)}
 $('#hardware').onclick=()=>{
   $('#viewer').hidden=true
   $('#parts').hidden=false
   history.replaceState(null,'','#attachments')
 }
 $('#return').onclick=()=>{kit=null;filter(false)}
 for(const h of hardware){
   const el=node('article')
   el.append(picture('../'+h.asset,h.name,'../'+(portable?h.asset:h.master)),button(h.drawn+' / '+h.rows+' setups  ›',()=>{
     kit=h.id
     $('#type').value='';$('#group').value='all';$('#q').value=''
     filter(true)
     $('#result').textContent=h.name+' · '+h.drawn+' of '+h.rows+' options drawn'
   }))
   $('#hardwaregrid').append(el)
 }
 $('#before').onchange=show
 $('#size').onchange=()=>document.body.style.setProperty('--size',$('#size').value?$('#size').value+'px':'100%')
 for(const btn of $('#background').children)btn.onclick=()=>{
   document.body.dataset.mode=btn.dataset.mode
   for(const b of $('#background').children)b.classList.toggle('on',b===btn)
 }
 $('#save').onclick=()=>{
   const uri=URL.createObjectURL(new Blob([JSON.stringify(Object.values(marks),null,2)],{type:'application/json'}))
   const a=node('a');a.href=uri;a.download='exercise-art-reviews.json';a.click();URL.revokeObjectURL(uri)
 }
 $('#dismiss').onclick=()=>$('dialog').close()
 $('#zoom').onclick=()=>{$('#zoom').textContent=$('.stage').classList.toggle('native')?'Fit image':'Native size'}
 const attachments=hash()[0]==='attachments'
 filter(false)
 if(attachments)$('#hardware').click()
 $('#list .on')?.scrollIntoView({block:'nearest',inline:'nearest'})
}
init().catch(e=>{$('#count').textContent='Could not load the catalog. '+e.message;throw e})
