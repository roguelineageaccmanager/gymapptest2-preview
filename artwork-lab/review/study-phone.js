/* global document, URLSearchParams, location, fetch */
// Visual fixture only. Use actual app CSS, theme tokens and cutout implementation.
// Inject candidate URLs here without modifying media keys or saved workouts.
import {wireGuideArt} from '../../js/ui/exercise-guide.js'
import {THEME_SETS} from '../../js/domain/appearance.js'
import {applyTheme} from '../../js/ui/theme.js'
import {stations} from './stations.js'

const params=new URLSearchParams(location.search)
const path=params.get('art')
let id=params.get('station'),station=stations[id],v=params.get('variant'),detail='detail',feet=id==='mg75'
if(path){
 const data=await (await fetch('../comparisons/library/catalog.json')).json()
 const meta=data.art[path]
 if(!meta)throw Error('Unknown art')
 const exercise=data.inventory.find(e=>e.setups.some(s=>s.candidate===path))||data.inventory.find(e=>e.id===data.unmapped.find(u=>u.candidate===path)?.id)
 const parts=path.split('/')
 v=parts.pop()
 id=parts.slice(1).join('/')
 detail=meta.detail
 const s=exercise.setups.find(s=>s.candidate===path)
 feet=['mnac','mg75','mg50'].includes(id)
 const choice=s?.position||s?.attachment||v
 const names={neutralhandle:'Close',mediumhandle:'Medium',widehandle:'Wide',ergowideover:'Wide palm',handle:'D-handle',softhandle:'Soft',vbar:'V-bar',ezbar:'EZ bar',bar:'Bar'}
 const word=names[choice]||choice.replace(/^feet/,'')
 station={title:exercise.name,options:{[v]:word[0].toUpperCase()+word.slice(1)}}
}
if(!station||!Object.hasOwn(station.options,v))throw Error('Unknown setup')
const theme={dark:'graphite',light:'ultra-white',glass:'ultra-white-glass',custom:'custom'}[params.get('theme')]
const snapshot=id=>THEME_SETS.find(t=>t.id===id).appearance
applyTheme(theme==='custom'?{
  ...snapshot('graphite'),theme:{base:'dark',preset:'custom',color:'#62e4b7'},
  surfaceColor:'#0c2d34',backgroundColor:'#071b21',buttonColor:'#164044',
  textColor:'#e1fff5',selectedColor:'#62e4b7',borderColor:'#62e4b7',
}:snapshot(theme))
const $=q=>document.querySelector(q)
const image=(key,kind,attrs='')=>'<img data-guide-source '+attrs+' alt="" src="../exports/'+(id?id+'/':'')+key+'-'+kind+'.webp">'
$('#title').textContent=station.title+(!path||detail?' · '+station.options[v]:'')
$('#pair').innerHTML=['start','finish'].map((role,i)=>
  '<button class="btn exercise-guide-photo" type="button" data-guide-frame>'+image(v,role,'width="360" height="300"')+
  '<span class="exercise-guide-caption">'+(i?'Finish':'Start')+'</span></button>').join('')
$('#details').innerHTML=Object.entries(detail?station.options:{}).map(([key,label])=>
  '<label class="setup-attachment"><input type="radio" name="setup-grip" value="'+key+'" '+(v===key?'checked':'')+'>'+
  '<span class="setup-art'+(feet?'':' setup-hand-detail')+'">'+image(key,detail,'data-setup-art')+'</span><span>'+label+'</span></label>').join('')
$('#sample').innerHTML=image(v,'thumb','class="guide-list-thumb"')+'48 px thumbnail'
$('#details').onchange=e=>{
  params.set('variant',e.target.value)
  location.replace(location.pathname+'?'+params)
}
if(params.get('fit')==='whole')document.documentElement.dataset.labGrip='whole'
await Promise.all([...document.images].map(img=>img.decode()))
wireGuideArt(document.body)
document.body.dataset.ready='true'
