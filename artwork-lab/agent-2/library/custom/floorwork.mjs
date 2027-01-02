// Gym Tracker Preview · articulated floor, hanging and bench movements. World distances in mm.
import { Model, X, Y, Z, add, sub, dot, unit, len, mix, mul, cross, ortho, spline, rad } from '../../../renderer/geometry.mjs'
import { figure } from './pose.mjs'
import { dumbbell } from '../../next/weights.mjs'
export const ids = [5,9,11,13,14,24,25,28,30,33,36,37,39,41,42,47,51,54,63,64,76,82,94,96,98,100,102,111,114,117,118,120,123]
export const notes = {
  5:'The knees pivot on the seat. A cross roller holds the ankles over its back edge, as in the written setup.',
  9:'No written steps. Opposite hands and feet alternate with the knees hovering above the floor.',
  11:'No written steps. The paired views alternate elbow and opposite knee while the long leg stays clear of the floor.',
  13:'The floor burpee and two-foot landing on the box are shown. The descent beyond the box follows the second view.',
  14:'No written steps. A low burpee leads to a two-foot broad-jump landing.',
  24:'The hands share the upper end of a broad upright dumbbell. The chest covers the grip at the bottom, so the detail isolates the hands and forearms.',
  25:'The upper ankle bears on the pad and the lower forearm stays down as the bent lower leg rises clear of the pad.',
  28:'No written steps. The hands brace around the end grips and the upper back stays supported on the bench.',
  30:'The written guide specifies prone kicks off the edge of a bench. The earlier picture used a supine floor exercise.',
  33:'The toes start together behind the shoulders. Both feet jump up outside the planted hands. The near shin partly overlaps the hand from the approved angle.',
  36:'Wall-assisted inversion. The heels slide along the wall as the elbows flex and the head approaches the floor.',
  37:'From a balanced handstand, the near palm moves forward as the weight shifts to the far arm.',
  39:'A partner holds the ankles against a flat bench, following the guide. The hip hinge stops before the head reaches the floor.',
  41:'The feet stay together as the hand position moves from a forward fold to a high plank.',
  42:'The written setup has a 305 mm foot box. The hands move from the floor onto two separate low steps.',
  47:'The left heel and right knee stay down while the arms reverse through a running swing.',
  51:'The written guide describes a supported standing leg curl. This study uses a fixed post and no ankle weight.',
  54:'The feet pivot on the secure box option. The hands descend a climbing rope fixed to a high crossmember.',
  63:'Both heels rest on the pad. One shoulder rotates up towards the opposite knee while the free hand braces.',
  64:'The athlete lies on the right side with bent, stacked knees and raises the left elbow.',
  76:'The left palm bears the side plank as the right hand opens towards the ceiling.',
  82:'No written steps. The thighs and trunk incline back together around the knees.',
  94:'Both hands brace at the bench edges while the torso and raised knees draw together, following the guide.',
  96:'A light hand contact supports the standing leg. The other leg swings straight out to the side.',
  98:'No written steps. The lower forearm supports a hip lift with the feet stacked.',
  100:'The guide describes a supported step onto the box with an overhead rope. The trailing foot remains unsupported at the top.',
  102:'A low push-up holds steady while the near knee drives towards the outside of its elbow.',
  111:'The feet climb as the hands travel back. The wall masks the start contact. The detail retains a cross strip at the toes.',
  114:'The written version is a hanging knee drive with an overhand grip. The floor sprint in the old art differs.',
  117:'The written direction takes the right ankle away from a low left anchor. This is abduction despite the saved exercise name. Review the guide.',
  118:'No written steps. The upper knee opens while the feet remain together and the hips stay stacked.',
  120:'The near hand holds the bar underhand. The head masks the far grip in the high pose. The other hand grips the folded towel as specified in the guide.',
  123:'The guide specifies a dumbbell across the thighs, heels on a second pad and hands on the rear edge. The earlier picture used a plate.'
}
const pair=[-1,1], neg=v=>mul(v,-1), D=neg(Z), B=neg(Y)
const sin=a=>Math.sin(rad*a),cos=a=>Math.cos(rad*a)
const lean=a=>[0,sin(a),cos(a)], pitch=a=>[0,cos(a),sin(a)]
const hand=(to,pole,fingers=Y,handNormal=Z)=>({to,pole,open:true,fingers,handNormal})
const free=(s,upper=[s*.2,-.08,-1],fore=[s*.02,.27,-1])=>({upper,fore,rail:Y,palm:-s})
const foot=(x,y,z=0,pole=[x,530,600])=>({sole:[x,y,z],pole})
function detail(m,center,size,label,t=1){m.detail={center,size,label};m.detailT=t
  if(['Dumbbell end','Partner support','Rope grip','Hand support','Front edge','Bench edge','Supporting forearm'].includes(label))
    m.detail.groups=['arm','hand','pad','frame','link','bar','support',...(label==='Partner support'?['leg','shin']:[])]
  if(label==='Lap load and hands')m.detail.groups=['pad','hand','bar','arm','shorts','leg']
  if(label==='Wall contact')m.detail.groups=['shin','wallrim']
  if(['Dumbbell end','Lap load and hands'].includes(label)){
    // Retain the distal forearm with the palm even where an upper arm fills the close-up.
    for(let i=0;i<m.meshes.length;i++)if(m.meshes[i].group==='hand'&&m.meshes[i-1]?.group==='arm'){
      m.meshes[i-2].group='forearm'
      m.meshes[i-1].group='forearm'
    }
    m.detail.groups=[...m.detail.groups.filter(g=>g!=='arm'),'forearm']
  }
}
function ground(m,h=0,groups=['hand','shorts','body','arm','leg','shin'],filter=()=>true){
  for(const item of [...m.meshes,...m.lines])if(groups.includes(item.group))
    for(const p of item.verts||item.path)if(p[2]<h&&filter(p))p[2]=h
}
// Bend the distal digits over a padded edge, leaving the planted palm and wrist unchanged.
function hookEdge(m,axis,edge){
  for(const item of [...m.meshes,...m.lines])if(item.group==='hand'){
    for(const p of item.verts||item.path){
      const d=(axis===0?Math.abs(p[axis]):p[axis])-edge
      if(d<=0)continue
      const a=Math.min(Math.PI/2,d/29)
      const radius=29+p[2]-468
      p[axis]=Math.sign(p[axis])*(edge+Math.sin(a)*radius)
      p[2]=439+Math.cos(a)*radius-Math.max(0,d-29*Math.PI/2)
    }
  }
}
function bench(m,center,length=1100,height=450,width=326,across=false){
  const pt=(x,y,z)=>add(center,across?[y,-x,z]:[x,y,z])
  const part=(x,y,z,w,d,h,k,r=5,tag='')=>m.block(pt(x,y,z),across?[d,w,h]:[w,d,h],k,r,.27,tag)
  const half=length/2-132
  m.group='frame'
  part(0,0,height-108,86,length-108,78,145)
  for(const s of pair){
    const y=s*half
    part(0,y,32,width+94,78,58,136)
    part(0,y,(height-79)/2,80,74,height-135,138)
    part(0,y,height-103,102,105,82,113)
    for(const q of pair){
      part((width/2+18)*q,y,32,63,91,64,60,8)
      m.rod(pt(q*51,y,height-106),pt(q*56,y,height-106),12,192)
      m.rod(pt(q*56,y,height-106),pt(q*57,y,height-106),5,66)
    }
  }
  m.group='pad'
  part(0,0,height-64,width-16,length-18,22,58)
  part(0,0,height-28,width,length,56,104,17,'pad')
}
function box(m,y,z,w=640,d=480,x=0){
  m.group='support'
  m.block([x,y,z/2],[w,d,z-8],149,13,.16)
  m.block([x,y,z-12],[w+3,d+3,24],84,9)
  m.block([x,y,13],[w+2,d+2,26],65,9)
  for(const s of pair){
    m.block([x+s*w/2,y,z*.66],[6,154,42],72,3,.65)
    m.block([x+s*(w/2+3),y,z*.66],[5,128,26],39,2,.63)
    for(const q of pair)for(const h of [.16,.84])
      m.rod([x+s*(w/2-9),y+q*(d/2-41),h*z],[x+s*(w/2+2),y+q*(d/2-41),h*z],6,76)
  }
}
function upright(m,x,y,h){
  m.group='frame'
  m.block([x,y,h/2],[73,74,h],126)
  m.block([x,y,h],[75,76,14],59)
  m.block([x,y,16],[182,342,32],99)
  m.block([x,y,60],[89,91,76],91)
  for(const s of pair)for(const q of pair)m.rod([x+s*61,y+q*141,30],[x+s*61,y+q*141,40],12,177)
  for(let z=215;z<h-80;z+=102)m.rod([x+35,y,z],[x+38,y,z],10,54)
}
function rope(m,top,bottom,r=16){
  const v=unit(sub(bottom,top))
  m.group='link'
  m.rod(top,bottom,r,164,'rope')
  for(let i=8;i<len(sub(bottom,top));i+=34)m.rod(add(top,v,i),add(top,v,i+4),r+.9,129)
  m.rod(add(bottom,v,-50),bottom,r+2,60)
}
function mount(m,x,y,h){
  upright(m,-566,y,h+60)
  m.block([-232,y,h+17],[678,76,76],141)
  m.tube([[-566,y,h-315],[-245,y,h+4]],[29,27],125,Y,.3)
  m.rod([x,y,h+10],[x,y,h-60],24,76)
  m.rod([x-21,y,h-57],[x+21,y,h-57],14,187)
  return [x,y,h-60]
}
function folded(s,S,u){
  const f=cross(u,X)
  return {to:add(add(add(S,X,-s*272),f,160),u,7+s*42),pole:add(add(add(S,X,s*95),u,-370),f,166),rail:u,palm:s}
}
function kneel(m,n,t){
  const nordic=n===5, sprint=n===47, h=nordic?450:0
  const up=lean(nordic?76*t:sprint?5:-51*t)
  const k=[0,0,h+59],hip=add(k,sprint?lean(6):up,434)
  if(nordic){
    bench(m,[0,-82,0],865,h,497,true)
    m.group='frame'
    m.block([0,-426,347],[66,67,570],117)
    m.block([0,-220,103],[68,426,75],124)
    m.rod([-212,-423,626],[212,-423,626],27,146)
    m.group='pad'
    for(const s of pair){
      m.rod([s*33,-423,626],[s*198,-423,626],68,81,'roller')
      m.rod([s*198,-423,626],[s*206,-423,626],53,48)
      m.rod([s*207,-423,626],[s*213,-423,626],17,199)
    }
  }
  const p=figure(m,{hip,up,legs:s=>sprint&&s<0?foot(-130,490):{
    thigh:neg(sprint?lean(6):up),shin:nordic?B:[0,-435,-32],normal:nordic?Y:D,toe:nordic?D:B},
    arms:(s,S)=>sprint?free(s,[s*.17,s*(1-2*t)*.92,-.59],[s*-.11,.58,s*(1-2*t)*.89]):folded(s,S,up)})
  ground(m,h,['leg','shin'],p=>p[1]>-285||!nordic)
  detail(m,nordic?p.legs[1].ankle:sprint?p.arms[1].elbow:p.legs[1].knee,nordic?488:577,nordic?'Ankle restraint':sprint?'Arm swing':'Knee pivot')
}

function plank(m,n,t){
  const close=n===24, depth=n===42, spider=n===102, boxJump=n===13
  const jump=boxJump||n===14, crawl=n===9, fold=n===41, groiner=n===33
  if(depth){box(m,-1540,305,457,374);for(const s of pair)box(m,24,123,204,385,s*411)}
  if(close){
    m.group='bar'
    for(const s of pair){
      const p=z=>[0,0,168+s*z]
      m.skin([[76,92],[86,111],[153,111],[168,105]].map(([z,r])=>[...p(z),r]),X,Y,77,.83,8,'weight')
      m.rod(p(59),p(87),23,120)
      m.rod(p(168),p(168.4),80,117)
    }
    m.rod([0,0,90],[0,0,246],16,193)
  }
  if(boxJump)box(m,712,476,664,518)
  const contact=close?336:depth?t*123:0
  const sh=close?906-377*t:depth?598-52*t:spider?306:jump?245:crawl?536:fold?599-7*(1-t):598
  const az=depth?510:205
  const up=pitch(Math.asin((sh-az)/1417)/rad)
  const base=[0,-1380,az],hip=add(base,up,869)
  const handY=depth?45:close?-41:spider?-120:jump?-127:24
  let c={hip,up,head:-9,legs:s=>({thigh:neg(up),normal:Y,toe:D}),
    arms:s=>hand([s*(close?66:depth?217+193*t:spider?314:jump?330:237),handY,contact+18],[s*(close?253:495),-520,398],close?[-s*.18,1,0]:Y)}
  if(spider)c.legs=s=>s<0?{thigh:neg(up),normal:Y,toe:D}:{
    thigh:mix(neg(up),[.96,.29,-.06],t),shin:mix(neg(up),[.04,-1,.11],t),normal:Y,toe:D}
  if(crawl){
    c.hip=[0,-526,611];c.up=pitch(-9)
    c.legs=s=>({sole:[s*202,-821+s*(1-2*t)*116,205],normal:Y,toe:D,pole:[s*270,-154,0]})
    c.arms=s=>hand([s*226,68-s*(1-2*t)*130,18],[s*400,-104,324])
  }
  if(fold){
    
    const ankle=add([0,-1380-76*t,205*t],lean(90*t),76)
    c.hip=add(ankle,lean(75*t),866)
    const shMax=18+Math.sqrt(579**2-(276*(1-t))**2)
    c.up=pitch(Math.min(-51+66*t,Math.asin((shMax-c.hip[2])/548)/rad))
    c.legs=s=>({sole:[s*91,-1380-76*t,205*t],toe:pitch(-90*t),normal:lean(90*t),pole:[s*94,-751,566]})
    const S=add(c.hip,c.up,548)
    c.arms=s=>hand([s*223,S[1]+66-276*(1-t),18],[s*288,S[1]-450,204])
  }
  if(groiner){
    c.hip=mix(hip,[0,-496,367],t)
    c.up=pitch(16-1*t)
    c.legs=s=>({sole:[s*(94+304*t),-1456+1390*t,205*(1-t)],normal:mix(Y,Z,t),toe:mix(D,Y,t),pole:[s*739,242,660]})
  }
  if(jump&&t>0){
    const h=boxJump?476:0,y=boxJump?640:525
    c.hip=mix(hip,[0,y-248,h+597],t)
    c.up=unit(mix(up,lean(38),t))
    c.legs=s=>({sole:mix([s*94,-1456,205],[s*194,y,h],t),normal:mix(Y,Z,t),toe:mix(D,Y,t),pole:[s*270,y+247,h+512]})
    c.arms=s=>({upper:[s*.31,1,.04],fore:[-s*.032,.94,.33],open:true,handNormal:Z})
  }
  if(n===76&&t>0){
    const a=90*t,u=pitch(15+11.1*t)
    c.up=u;c.right=add(mul(X,cos(a)),cross(u,X),-sin(a))
    c.hip=mix(hip,[0,-535,524],t)
    c.legs=s=>({thigh:neg(u),normal:Y,toe:cross(u,c.right)})
    c.arms=s=>s<0?hand([-237+231*t,24,18],[-364,-322,459],[t,1-t,0]):{upper:Z,fore:Z,open:true,handNormal:B}
  }
  const p=figure(m,c)
  ground(m)
  const target=jump?p.legs[1].sole:spider?p.legs[1].knee:n===76?p.arms[0].hand:p.arms[1].hand
  if(crawl){detail(m,p.legs[1].knee,726,'Knee clearance',0);m.detail.groups=['shorts','leg','shin'];return}
  if(groiner||fold){
    const side=groiner?0:1
    detail(m,mix(p.legs[side].sole,p.arms[side].hand,.58),545,'Hand and foot',groiner?1:0)
    m.detail.groups=groiner?['arm','hand','shin']:['arm','hand','shin','leg']
    
    return
  }
  detail(m,close?[0,0,334]:target,close?432:jump?580:spider?715:505,close?'Dumbbell end':depth?'Landing step':jump?'Landing stance':spider?'Knee drive':'Hand support')
}
function invert(m,n,t){
  const walk=n===37,climb=n===111
  if(!walk){
    m.group='support'
    const y=climb?-27:96
    m.block([0,y,1080],[492,54,2160],207,5)
    m.group='wallrim';if(climb){for(const z of [8,2000])m.block([0,y,z],[493,55,14],173)}
    m.block([0,y,31],[518,65,62],151)
    for(const s of pair)m.block([s*232,y,1080],[27,58,2160],166)
  }
  const u=climb?pitch(16.1-101.1*t):D
  const shoulder=climb?[0,76+129*t+u[1]*1417,598-4*t]:[walk?-75*t:0,walk?-63*t:0,walk?590-20*t:600-278*t]
  const hip=add(shoulder,u,-548)
  const p=figure(m,{hip,up:u,head:climb?-20:-17,
    legs:s=>climb?{thigh:neg(u),toe:pitch(-90-90*t),normal:pitch(-90*t)}:{thigh:Z,normal:D,toe:B},
    arms:s=>hand([s*238,climb?shoulder[1]+67:walk?-70-(s>0?218*t:0):-71,18+(walk&&s>0?93*t:0)],[s*435,shoulder[1]+402,280],climb?Y:B)})
  ground(m)
  detail(m,climb?p.legs[1].tip:p.arms[1].hand,524,climb?'Wall contact':walk?'Advancing hand':'Palm support')
}
function stand(m,n,t){
  const band=n===117,curl=n===51,x=-498
  upright(m,x,478,1322)
  m.group='link';m.rod([x+32,478,1175],[x+164,478,1175],15,187,'grip')
  m.rod([x+149,478,1175],[x+164,478,1175],19,95)
  const angle=t*(band?40:54)
  const p=figure(m,{hip:[0,0,944],legs:s=>s<0?foot(-132,0):curl?{thigh:[.043,-.055,-1],shin:[0,-sin(100*t),-cos(100*t)],normal:lean(100*t),toe:pitch(-100*t)}:
      {thigh:[sin(angle),band?-.15:.025,-cos(angle)],normal:[-sin(angle),0,cos(angle)],toe:Y},
    arms:s=>s<0?{to:[x+96,478,1175],pole:[-550,-116,1165],rail:X}:free(s,[.48,-.03,-1],[.35,.49,-.69])})
  if(band){
    const a=p.legs[1].ankle
    const l=add(a,[0,-19,46])
    m.group='link'
    // Low anchor leads behind the standing heel, keeping the working strand clear of the support leg.
    m.block([x,-72,23],[75,1165,46],120)
    m.block([x,-618,79],[75,73,125],129)
    for(const s of pair){
      const f=add(l,[s*25,-28,0])
      m.rod([x+s*29,-617,93],f,8,66,'band')
    }
    m.tube(Array.from({length:25},(_,i)=>add(l,[42*cos(15*i),47*sin(15*i),0])),[19,8],78,Z,.55)
  }
  ground(m)
  detail(m,band?p.legs[1].ankle:p.legs[1].knee,band?429:647,band?'Ankle loop':curl?'Bent knee':'Raised leg')
  if(!band)m.fit='floor-support-post'
}
function hang(m,n,t){
  const chin=n===120,z=2300
  m.group='frame'
  upright(m,-528,0,z+58)
  m.block([-537,0,z],[105,108,170],83)
  m.tube([[-525,0,z-269],[-324,0,z]],[25,24],141,Y,.31)
  m.group='bar'
  m.rod([-509,0,z],[491,0,z],16,176,'grip')
  m.rod([473,0,z],[496,0,z],19,74)
  if(chin){
    m.group='link'
    m.tube(spline([[-246,-21,z-408,42,11],[-246,-19,z-213,22,10],[-246,-27,z-56,26,10],[-246,-23,z+16,31,9],[-246,0,z+27,37,11],[-246,23,z+16,31,9],[-246,25,z-37,25,11],[-246,9,z-177,18,11],[-246,17,z-393,43,11]]),11,143,X,.7)
    for(const y of [-20,17])m.block([-246,y,z-374],[76,23,14],93)
  }
  const up=chin?lean(-19):Z
  const shoulder=chin?[0,-178+63*t-16*sin(180*t),z-617+658*t]:[0,-27,z-649]
  const hip=add(shoulder,up,-548)
  const p=figure(m,{hip,up,head:chin?16:0,legs:s=>{
    const a=chin?0:s>0?119*t:0
    return {thigh:[s*.03,sin(a),-cos(a)],shin:[0,-.21,-1],normal:lean(35),toe:pitch(-35)}
  },arms:s=>chin&&s<0?{to:[-246,-4,z-209],pole:[-417,-293,z-514],rail:Z,palm:1}:
      {to:[s*(chin?303:262),0,z],pole:[s*416,-236,z-432],rail:X,palm:chin?-1:1}})
  m.fit='floor-pullup-station'
  detail(m,chin?p.arms[0].hand:p.arms[1].hand,chin?591:373,chin?'Towel grip':'Overhand grip',0)
}

export function scene(n,t){
  const m=new Model()
  const fn=[5,47,82].includes(n)?kneel:[9,13,14,24,33,41,42,76,102].includes(n)?plank:
    [36,37,111].includes(n)?invert:[51,96,117].includes(n)?stand:
    [114,120].includes(n)?hang:[25,64,98,118].includes(n)?lateral:
    [54,100].includes(n)?suspended:[11,63,94].includes(n)?crunch:
    [28,30,39,123].includes(n)?pad:null
  if(!fn)throw Error('Unknown floor movement '+n)
  fn(m,n,t)
  return m
}

function lateral(m,n,t){
  const copen=n===25, plank=n===98, clam=n===118
  if(copen||plank){
    // Solve the side-plank triangle from its fixed elbow and upper foot contacts.
    const a=copen?31-29*t:35-17*t,up=pitch(a),right=lean(-a)
    const hip=add(add([0,0,361],right,197),up,-548)
    const shoe=copen?503:162
    const y=copen?-1414:-1370
    if(copen)bench(m,[0,y-76,0],903,450,235,true)
    const p=figure(m,{hip,up,right,
      legs:s=>({sole:[0,y-76+(copen&&s<0?167:0),s>0?shoe:copen?57+335*t:57],normal:Y,toe:X,pole:[555,-748,367]}),
      arms:(s,S)=>s<0?hand([334,0,19],[0,0,-500],X):{to:add(add(hip,X,124),right,194),pole:add(add(S,right,306),up,-118),rail:up,palm:-1}})
    ground(m)
    detail(m,copen?p.legs[1].ankle:mix(p.arms[0].elbow,p.arms[0].hand,.53),copen?515:484,copen?'Upper leg on pad':'Supporting forearm')
  }else{
    const a=10+(clam?0:26*t),up=[0,-cos(a),sin(a)],right=[0,-sin(a),-cos(a)]
    const hip=[0,0,181]
    const p=figure(m,{hip,up,right,
      legs:s=>({sole:[-66,634,s>0?56:164],normal:B,toe:X,pole:[550,314,s<0?258+(clam?525*t:0):68]}),
      arms:(s,S)=>s<0?{to:add(add(S,up,181),right,103),pole:add(add(S,neg(right),337),X,125),rail:up}:
        clam?hand([0,-1090,52],[-156,-807,43],B):hand([531,-514,19],[125,-704,40],X)})
    ground(m)
    detail(m,clam?p.legs[0].knee:p.arms[0].elbow,736,clam?'Knee opening':'Upper elbow')
  }
}
function suspended(m,n,t){
  const step=n===100
  const top=mount(m,0,step?574:324,step?2640:2560)
  box(m,step?351:63,step?446:407,629,step?453:387)
  const up=step?lean(18-16*t):lean(-8-68*t)
  const hip=step?[0,-29+303*t,905+480*t]:add([0,0,483],up,863)
  const S=add(hip,up,548)
  const near=step?[0,574,S[2]+104]:add(S,[0,325,305])
  const v=unit(sub(near,top))
  rope(m,top,add(near,v,204))
  const p=figure(m,{hip,up,
    legs:s=>step?s>0?foot(133,271,446):{sole:[-111,-92+83*t,511*t],pole:[-128,346,655]}:
      {sole:[s*132,0,0+407],pole:[s*144,122,1052]},
    arms:s=>({to:add(near,v,s*83),pole:[s*363,S[1]-126,S[2]-355],rail:v,palm:s})})
  detail(m,near,532,'Rope grip')
}
function crunch(m,n,t){
  const bicycle=n===11,sit=n===94
  const a=sit?45+18*t:bicycle?35:3+52*t
  const up=[0,-cos(a),sin(a)],f=cross(up,X)
  const r=sit?0:bicycle?35-70*t:36*t
  const right=add(mul(X,cos(r)),f,sin(r))
  const hip=[0,0,sit?553:116]
  if(sit)bench(m,[0,-392,0],1100,450,373)
  else if(!bicycle)bench(m,[0,376,0],918,378,350,true)
  const p=figure(m,{hip,up,right,head:sit?9:bicycle?16:6,
    legs:s=>{
      if(sit)return {thigh:pitch(-9+69*t),shin:pitch(-13-37*t),normal:pitch(-3-15*t),toe:pitch(87-15*t)}
      if(!bicycle)return {sole:[s*112,451,447],normal:B,toe:Z,pole:[s*91,130,608]}
      const k=s<0?1-t:t
      return {thigh:pitch(9+96*k),shin:pitch(2-41*k),normal:B,toe:Z}
    },
    arms:(s,S,legs)=>{
      if(sit)return hand([s*166,-102,468],[s*410,-362,609],[s*.54,.84,0])
      if(!bicycle&&s<0)return hand([-448,-169,18],[-523,-342,21],[0,1,0])
      const drive=bicycle?(s>0?1-t:t):t
      const h=add(add(add(hip,up,722),right,s*102),f,-24)
      const target=add(legs[s>0?0:1].knee,[s*34,92,51])
      const upper=unit(mix(add(mul(right,s),f,.64),unit(sub(target,S)),drive))
      const elbow=add(S,upper,322)
      const aim=unit(sub(h,elbow))
      const fore=dot(aim,upper)<cos(152)?add(mul(upper,cos(152)),ortho(aim,upper),sin(152)):aim
      return {upper,fore,open:true,handNormal:mul(right,s)}
    }})
  if(sit){ground(m,450,['shorts','hand','leg'],p=>p[1]<=154);hookEdge(m,0,186.5)}
  else ground(m)
  detail(m,sit?p.arms[1].hand:p.arms[1].elbow,sit?521:766,sit?'Bench edge':'Shoulder rotation',bicycle?0:sit?0:1)
}
function pad(m,n,t){
  if(n===123){
    const y=152+30*t,z=474-189*t,hip=[0,y,z]
    bench(m,[0,-125,0],925,450,307,true)
    bench(m,[0,1051,0],925,450,312,true)
    const u=lean(-7)
    const p=figure(m,{hip,up:u,legs:s=>({sole:[s*121,1086,519],normal:B,toe:Z,pole:[s*206,714,906]}),
      arms:s=>hand([s*253,14,468],[s*328,-448,734])})
    ground(m,450,['hand'])
    hookEdge(m,1,28.5)
    const thigh=unit(sub(p.legs[1].knee,p.legs[1].hip))
    const load=add(add(hip,thigh,241),unit(cross(X,thigh)),161)
    dumbbell(m,{hand:load,rail:X},'medium')
    detail(m,load,700,'Lap load and hands')
    return
  }
  if(n===28){
    bench(m,[0,173,0],1294,450,325)
    const up=[0,-cos(8+51*t),-sin(8+51*t)]
    const hip=add([0,0,548-1*t],up,-548)
    const p=figure(m,{hip,up,head:3+48*t,
      legs:s=>({thigh:neg(up),normal:up,toe:cross(up,X)}),
      arms:s=>({to:[s*193,-408,453],pole:[s*320,-311,904],rail:Y,palm:-s})})
    m.group='link'
    for(const s of pair){
      m.tube([[s*124,-327,403],[s*193,-327,451],[s*193,-483,451],[s*139,-483,406]],15,172)
      m.rod([s*193,-354,452],[s*193,-464,452],16,79,'grip')
    }
    ground(m,450,['body','arm','shorts'])
    detail(m,p.arms[1].hand,502,'Bench grip',0)
    return
  }
  const flutter=n===30
  if(flutter)bench(m,[0,538,0],1146,450,355)
  else bench(m,[0,-452,0],688,450,358)
  const up=pitch(flutter?0:-29*t),hip=[0,0,flutter?555:543]
  const p=figure(m,{hip,up,head:flutter?-19:0,
    legs:s=>{
      const a=flutter?s*19*t:-3
      return {thigh:[0,-cos(a),sin(a)],normal:Y,toe:D}
    },arms:(s,S)=>flutter?hand([s*134,1054,468],[s*409,742,480]):folded(s,S,up)})
  if(!flutter){
    figure(m,{hip:[0,-1291,802],up:lean(55),head:13,legs:s=>foot(s*254,-1155),
      arms:s=>hand([s*99,-798,553],[s*307,-1111,849])})
    m.pose=p
  }
  ground(m,450,['body','arm','shorts','leg','shin','hand'],p=>flutter?p[1]>-36&&p[1]<1105:Math.abs(p[0])<176&&p[1]<-110&&p[1]>-796)
  if(flutter)hookEdge(m,1,1111)
  detail(m,flutter?p.arms[1].hand:[0,-798,552],flutter?448:555,flutter?'Front edge':'Partner support')
}
