/* global document, fetch, localStorage */
import {stations} from './stations.js'
const $=q=>document.querySelector(q)
const sources=await fetch('../references/provenance.json').then(r=>r.json())
const selected=Object.fromEntries(Object.entries(stations).map(([id,s])=>[id,Object.keys(s.options)[0]]))
const rack=$('#rack')
let tab='all'
const dialog=$('#large')
function tile(src,title,master=src,source=false) {
  return '<figure><button class="'+(source?'source':'study')+'" data-large="'+master+'"><img alt="'+title+'" src="'+src+'"></button><figcaption>'+title+'</figcaption></figure>'
}
function group(id) {
  const {title,photo,options,note,base}=stations[id]
  const model=id.toUpperCase(),v=selected[id],row=document.createElement('section')
  row.className='group'
  row.id=id
  const ref=sources.find(r=>r.model===model)
  const src='../references/private/'+id+'/'+photo
  const stem=id+'/'+v+'-'
  const asset=role=>'../exports/'+stem+role+'.webp'
  const drawing=(role,label)=>tile(asset(role),label,'../prototypes/'+stem+role+'.webp')
  const old='../../assets/guide/'+(id==='mg75'?'positions/grips/'+base+'--'+v:'figures/'+base)+'-'
  const buttons=Object.entries(options).map(([key,label])=>'<button data-variant="'+key+'" aria-pressed="'+(v===key)+'">'+label+'</button>').join('')
  const reviewKey='gym-art-v2:'+stem
  row.innerHTML='<div class="titleline"><h2><span>'+model+'</span>'+title+'</h2><div class="row">'+buttons+'</div></div>'+
    '<div class="four">'+tile(src,'Technogym photo',src,true)+drawing('start','Start')+drawing('finish','Finish')+drawing('detail',id==='mg75'?'Foot placement':'Hand contact')+'</div>'+
    '<div class="meta"><img class="miniature" src="'+asset('thumb')+'" alt="48 pixel thumbnail"><p>'+note+' <a href="travel.html?station='+id+'&amp;variant='+v+'">Inspect motion</a> · <a target="_blank" rel="noopener" href="'+ref.source+'">Source ↗</a></p>'+
    '<select aria-label="Local review of '+title+' '+options[v]+'"><option>Unreviewed</option><option>Approved</option><option>Needs changes</option><option>Rejected</option></select></div>'+
    ($('#before').checked?'<div class="extra four"><p>Shipped art · '+(id==='mg75'?options[v]:'base poses')+'</p>'+tile(old+'1.webp','Previous start')+tile(old+'2.webp','Previous finish')+(id==='mg75'?tile(old+'t.webp','Previous placement'):'')+'</div>':'')+
    ($('#phone').checked?'<div class="extra snap">'+['dark','light'].map(theme=>'<figure><figcaption>App tint · '+theme+'</figcaption><iframe title="'+title+' '+theme+'" src="study-phone.html?station='+id+'&amp;variant='+v+'&amp;theme='+theme+'&amp;fit=whole"></iframe></figure>').join('')+'</div>':'')
  const select=row.querySelector('select')
  select.value=localStorage.getItem(reviewKey)||'Unreviewed'
  select.onchange=()=>localStorage.setItem(reviewKey,select.value)
  const photoImg=row.querySelector('.source img')
  photoImg.onerror=()=>{
    const link=document.createElement('a')
    link.href=ref.photo
    link.textContent='Open manufacturer photo ↗'
    link.target='_blank'
    link.rel='noopener'
    photoImg.parentElement.replaceWith(link)
  }
  for(const button of row.querySelectorAll('[data-variant]'))button.onclick=()=>{
    selected[id]=button.dataset.variant
    row.replaceWith(group(id))
    $('#'+id+' button[aria-pressed=true]').focus({preventScroll:true})
  }
  for(const button of row.querySelectorAll('[data-large]'))button.onclick=()=>{
    const img=$('#image')
    img.className=''
    img.src=button.dataset.large
    img.alt=button.firstElementChild.alt
    $('#caption').textContent=model+' · '+options[v]+' · '+img.alt
    $('#native').textContent='Actual pixels'
    dialog.showModal()
  }
  return row
}
function draw(){
  for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(tab===b.dataset.tab))
  rack.replaceChildren(...Object.keys(stations).filter(id=>tab==='all'||tab===id).map(group))
}
for(const [id,title] of Object.entries({all:'All three',mnhc:'MNHC',mg25:'MG25',mg75:'MG75'})){
  const b=document.createElement('button')
  b.dataset.tab=id
  b.textContent=title
  b.onclick=()=>{tab=id;draw()}
  $('nav').append(b)
}
$('#native').onclick=()=>{$('#native').textContent=$('#image').classList.toggle('native')?'Fit to screen':'Actual pixels'}
$('#exit').onclick=()=>dialog.close()
$('#before').onchange=draw
$('#phone').onchange=draw
for(const button of document.querySelectorAll('#surfaces button'))button.onclick=()=>{
  document.documentElement.dataset.surface=button.dataset.surface
  for(const b of document.querySelectorAll('#surfaces button'))b.setAttribute('aria-pressed',String(b===button))
}
draw()
