/* global document, fetch, location, Image, URLSearchParams */
import {stations} from './stations.js'
const tracks=await fetch('../comparisons/travel/tracks.json').then(r=>r.json())
const path=(id,v,role)=>role==='travel'?'../comparisons/travel/'+v+'.webp':'../exports/'+id+'/'+v+'-'+role+'.webp'
const $=q=>document.querySelector(q)
const params=new URLSearchParams(location.search)
let id=params.get('station'),v=params.get('variant')
if(!Object.hasOwn(stations,id))id='mg25'
if(!Object.hasOwn(stations[id].options,v))v=Object.keys(stations[id].options)[0]
const labels={
  mnhc:['Pulling hand','Parked grip','Fixed brace','Pivot'],
  mg25:['Grip','Working plate','Stored plate','Pivot'],
  mg75:['Sole','Working plate','Fixed grip'],
}
const colors=['#007269','#c14c0c','#6855b0','#234663']
const lines={
  mnhc:'Follow the right arm from the lower pivot. The opposite lever and the brace stay still.',
  mg25:'The upper lever rotates about its pivot. The lower storage pin stays fixed.',
  mg75:'The footplate and loaded horns travel together along the 40° rails.',
}
const cache=new Map()
function plot(){
  const n=Number($('#range').value),samples=tracks[v]
  $('#percent').textContent=Math.round(100*n/12)+'%'
  const img=cache.get(v)
  const ctx=$('#box canvas').getContext('2d')
  ctx.clearRect(0,0,480,480)
  if(img?.naturalWidth)ctx.drawImage(img,n*480,0,480,480,0,0,480,480)
  $('#trace').innerHTML=labels[id].map((label,i)=>{
    const points=samples.map(p=>p[i].join(',')).join(' '),[x,y]=samples[n][i]
    return '<g fill="'+colors[i]+'"><polyline points="'+points+'" fill="none" stroke="white" stroke-width="5"/><polyline points="'+points+'" fill="none" stroke="'+colors[i]+'" stroke-width="2.75"/><circle cx="'+x+'" cy="'+y+'" r="6" stroke="white" stroke-width="2"/></g>'
  }).join('')
}
function switchSetup(){
  const s=stations[id]
  $('#title').textContent=s.title+' · '+s.options[v]
  $('#status').textContent=lines[id]
  $('#heading').textContent=id==='mg75'?'Foot placement':'Hand contact'
  $('#note').textContent=s.note
  for(const node of document.querySelectorAll('nav button'))node.setAttribute('aria-pressed',String(node.dataset.id===id))
  $('#keys').innerHTML=labels[id].map((t,i)=>'<span><b style="background:'+colors[i]+'"></b>'+t+'</span>').join('')
  $('#variants').replaceChildren()
  for(const [key,name] of Object.entries(s.options)){
    const b=document.createElement('button')
    b.textContent=name
    b.dataset.variant=key
    b.setAttribute('aria-pressed',String(v===key))
    b.onclick=()=>{v=key;switchSetup();$('#variants button[aria-pressed=true]').focus({preventScroll:true})}
    $('#variants').append(b)
  }
  for(const role of ['start','finish','detail'])$('#'+role).src=path(id,v,role)
  if(!cache.has(v)){
    const img=new Image()
    cache.set(v,img)
    img.onload=plot
    img.src=path(id,v,'travel')
  }
  plot()
}
for(const key of Object.keys(stations)){
  const b=document.createElement('button')
  b.textContent=key.toUpperCase()
  b.dataset.id=key
  b.onclick=()=>{id=key;v=Object.keys(stations[id].options)[0];switchSetup()}
  $('nav').append(b)
}
$('#guides').onchange=()=>{
  $('#trace').style.visibility=$('#guides').checked?'visible':'hidden'
  $('#keys').hidden=!$('#guides').checked
}
$('#range').oninput=plot
switchSetup()
