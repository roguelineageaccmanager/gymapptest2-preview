import { add, sub, unit, mix, X, Z, rad } from '../../renderer/geometry.mjs'

const sides = [-1, 1]
const specs = {
  run: { code: 'DFK-DGE', width: 560, length: 1570, height: 240 },
  skillrun: { code: 'DJJ-SKR', width: 550, length: 1730, height: 320 },
  skillmill: { code: 'DJK0', width: 480, length: 1680, height: 310 },
  manual: { code: 'OTHER-MANUAL-TREADMILL', width: 451, length: 1295, height: 205 }
}

// Millimetres. Rotate the powered machine about the rear lift point.
// Both the runner's contacts and the slat path use the resulting surface.
export function setup(variant) {
  const uphill = variant.startsWith('incline-')
  const downhill = variant.startsWith('decline-')
  const curved = variant.startsWith('curved-')
  const manual = variant.startsWith('manual-')
  const harness = variant === 'parachute'
  const push = variant.endsWith('sled')
  const type = curved ? 'skillmill' : manual ? 'manual' : downhill || push || harness ? 'skillrun' : 'run'
  const {code, width, length, height} = specs[type]
  const grade = uphill ? .13 : downhill ? -.03 : manual ? Math.tan(6 * rad) : 0
  const pitch = Math.atan(grade)
  const dy = Math.cos(pitch), dz = Math.sin(pitch)
  const level = height + (uphill ? 628 * grade : 0)
  const rise = y => curved ? .000204 * (y + 136) ** 2 : 0
  const point = (x, y, z = 0) => [x, dy*y - dz*z, level + dz*y + dy*z]
  const surface = y => level + grade*y + rise(y)
  const slope = y => grade + (curved ? .000408*(y+136) : 0)
  const rails = sides.map(s => {
    const x = s*(curved ? 285 : 304)
    const start = curved ? point(x,720,968) : point(x,742,934)
    const end = curved ? point(x,925,1220) : point(x,895,1264)
    return {start, end, rail:unit(sub(end,start)), hand:mix(start,end,curved?.55:.49)}
  })
  const hooks = sides.map(s => point(386*s,-322,1025))
  return {variant,code,type,uphill,downhill,curved,manual,push,harness,width,length,pitch,dy,grade,point,rise,surface,slope,rails,hooks}
}

function deck(m, b) {
  const {length:L, width:W, point:P, rise:R, curved, manual} = b
  const skill = b.type==='skillrun' || curved
  const span = (a,b,n) => Array.from({length:n+1},(_,i) => a+(b-a)*i/n)
  const path = span(-L/2,L/2,curved?56:2)
  const joint = manual ? 33 : skill ? 98 : 65
  const margin = manual ? 50 : skill ? 111 : 100
  const sideWidth = (manual ? 62 : curved ? 151 : skill ? 134 : 115) / 2
  m.group = 'base'
  // Continuous top surface and returned ends are a single belt section.
  const roll = (s,a) => {
    const y = s*L/2
    const row = [...P(0,y+s*(joint-10)*Math.sin(a),R(y)-joint+(joint-10)*Math.cos(a)),W/2,10]
    const normal = [0,Math.sin(s*a-b.pitch),Math.cos(s*a-b.pitch)]
    return {row,normal}
  }
  const cap = s => span(.13,Math.PI,12).map(a => roll(s,a))
  const top = path.map(y=>({row:[...P(0,y,R(y)-10),W/2,10],normal:[0,-Math.sin(b.pitch),b.dy]}))
  const belt = [...cap(-1).reverse(),...top,...cap(1)]
  m.skin(belt.map(k=>k.row),X,i=>belt[i].normal,skill?96:91,.12,24,'belt')
  m.tube(path.map(y=>P(0,y,R(y)-joint)),[W/2+8,joint-15],69,X,.16,20)
  if (skill) {
    // Widely spaced grooves survive the 48 px picker reduction.
    for(const y of span(-L/2+27,L/2-27,24))m.line([-.5,0,.5].map(k=>P(k*W,y,R(y)+1)),6,45,2)
  }
  for(const s of sides){
    const x=s*(W/2+sideWidth)
    const railHeight = manual ? 44 : skill ? 110 : 92
    const end = Math.min(margin,railHeight)
    const transition = (sign,alpha) => {
      const y=sign*L/2
      return [...P(x,y+sign*end*Math.sin(alpha),R(y)-railHeight),sideWidth,railHeight*Math.cos(alpha)]
    }
    const ends = s => span(.15,Math.PI/2-.001,10).map(a=>transition(s,a))
    const shell = [...ends(-1).reverse(),...path.map(y=>[...P(x,y,R(y)-railHeight),sideWidth,railHeight]),...ends(1)]
    m.skin(shell,X,[0,-Math.sin(b.pitch),b.dy],skill?152:138,.37)
    const trim = (z,w,h,tone)=>m.skin(path.map(y=>[...P(x,y,R(y)+z),w,h]),X,[0,-Math.sin(b.pitch),b.dy],tone,.25)
    trim(0,sideWidth*.83,6,skill ? 126 : 153)
    if(skill){
      const offset=x+s*sideWidth
      m.skin(shell.slice(1,-1).map(([,y,z])=>[offset,y,z,3.8,7.2]),X,Z,214,.5,12)
    }else if(!manual){
      m.skin(path.map(y=>[...P(x+s*sideWidth,y,-60),4,5]),X,[0,-Math.sin(b.pitch),b.dy],92,.5,12)
    }
  }
}

function wheel(m,p,r){
  const half = .46*r
  m.rod(add(p,X,-half),add(p,X,half),r,59)
  m.rod(add(p,X,-half-1),add(p,X,half+1),.43*r,149)
}
function screen(m,p,w,h,slant) {
  const up=[0,Math.sin(slant*rad),Math.cos(slant*rad)]
  const back=[0,up[2],-up[1]]
  const slab=(offset,height,halfwidth,thick,tone) => {
    const start=add(p,back,offset)
    const f=height/2
    m.skin([[-f,halfwidth*.9],[-f+9,halfwidth], [f-9,halfwidth], [f,halfwidth*.9]].map(([k,a])=>
      [...add(start,up,k),a,thick]), X,back,tone,.3)
  }
  slab(0,h,w/2,20,102)
  slab(-21,h-46,w/2-25,3,69)
  m.rod(add(p,up,-h/2-71),add(p,up,-h/2+62),43,126)
}
function run(m,b){
  const P=b.point
  m.group='frame'
  for(const s of sides){
    const x = s*386
    const rear = P(s*331,-628,-178)
    m.block([rear[0],rear[1],19],[95,125,38],60,9)
    m.rod([rear[0],rear[1],29],rear,38,116)
    const lift=P(s*325,669,-131)
    const roller=[lift[0],lift[1]-72,32]
    m.tube([lift,roller],[43,37],128,X,.45)
    if(b.uphill)m.tube([P(s*325,477,-150),roller],[29,27],95,X,.55)
    wheel(m,roller,32)
    // Rearward swept silver stanchions with the rounded nose of the DFK console.
    m.tube([P(x,791,-165),P(x,789,-100),P(x,641,772),P(x,624,844),P(x,608,868)],[65,79],195,X,.58)
    m.skin([[612,53],[574,50],[335,47],[0,42],[-41,35],[-50,9]].map(([y,h])=>[...P(x,y,847),46,h]),X,[0,-Math.sin(b.pitch),b.dy],102,.49)
    m.rod(P(x,474,880),P(x,486,948),13,62)
  }
  m.tube([P(-381,602,855),P(381,602,855)],[64,48],145,Z,.47)
  m.rod(P(-288,563,840),P(288,563,840),25,95)
  m.rod(P(0,563,842),P(0,600,860),52,119)
  screen(m,P(0,750,1110),566,480,28-b.pitch/rad)
}

function skill(m,b){
  const {curved, point:P, harness}=b
  m.group='frame'
  if(curved){
    m.skin([[-647,126,60],[-560,122,88],[-141,132,100],[410,162,130],[688,193,166],[752,211,118]].map(
      ([y,z,r])=>[0,y,z,338,r]), X,Z,98,.38)
  } else {
    m.skin([[-728,102,23],[-660,97,36],[397,87,51],[741,92,42]].map(
      ([y,z,r])=>[0,y,z,360,r]), X,Z,96,.31)
  }
  for(const [i,s] of sides.entries()){
    const x = s*(curved ? 402 : 403)
    m.block([s*306,-510,22],[92,155,44],59,12)
    m.rod([s*306,-510,30],P(s*306,-510,curved?-158:-166),43,100)
    wheel(m,[s*306,669,40],40)
    m.rod([s*306,669,51],P(s*306,661,curved?-101:-140),43,92)
    const top=curved?978:936,delta=curved?0:30
    const postY=curved?520:582
    m.tube([P(x,95,-240),P(x,121,-168),P(x,postY,top-12)],[32,67],167,X,.38)
    const tubeX=s*384
    const side = [[postY,top],[30,top],[-30,top-7],[-87,top-38],[-125,top-97],[-144,top-151],
      [-141,top-222],[-104,top-274],[-63,top-297],[390+delta,top-462]]
    m.tube(side.map(([y,z])=>P(tubeX,y,z)),23,115,X,.91)
    m.tube([P(tubeX,390,top),P(tubeX,670,top-15),P(tubeX,725,top-12)],[47,51],137,X,.5)
    m.rod(P(tubeX,405,top+9),P(tubeX,430,top+72),16,65)
    const {start,end}=b.rails[i]
    m.group='bar'
    m.rod(start,end,16.5,53,'rail-grip')
    m.rod(mix(start,end,.96),add(end,b.rails[i].rail,5),18.5,107)
    m.group='frame'
    m.rod(P(tubeX,675,top-12),start,32,104)
    if(curved){
      const low=[[706,946],[651,866],[640,822],[651,764],[694,709],[754,692],[934,692]]
      m.tube(low.map(([y,z])=>P(285*s,y,z)),25,95,X)
    }
    if(harness){
      const hook=b.hooks[i]
      m.tube([P(tubeX,-67,640),P(tubeX,-130,907),hook],[18,26],174,X,.52)
      m.rod(hook,P(tubeX,-41,1025),18,99)
      m.oval(hook,[27,27,26],70)
    }
  }
  const y=curved ? 670 : 692, z=curved ? 954 : 915
  m.tube([P(-379,y,z),P(379,y,z)],[47,78],143,Z,.42)
  if(curved){
    m.rod(P(-285,934,692),P(285,934,692),23,92)
    screen(m,P(0,927,760),215,147,31)
  }else{
    m.rod(P(-235,539,980),P(235,539,980),23,90)
    for(const s of sides)m.rod(P(235*s,539,980),P(298*s,y,z),23,90)
    screen(m,P(0,771,1152),465,392,25)
  }
}

function manual(m,b){
  const P=b.point
  m.group='frame'
  for(const s of sides){
    const x=s*309
    m.block([x,336,26],[69,657,52],104,12)
    const seat = P(s*248,-556,-40)
    m.rod(seat, [seat[0],seat[1],18],21,145)
    m.block([seat[0],seat[1],14],[68,102,28],61,11)
    m.tube([[x,48,28],[x,520,260]],[24,34],141,X,.55)
    const post = [[551,33],[549,252],[518,410],[443,630],[399,868],[408,1102],[417,1186]]
    m.tube(post.map(([y,z])=>[x,y,z]),[29,43],185,X,.62)
    const loop = [[405,913],[206,971],[93,1011],[51,1054],[57,1120],[82,1154],[121,1166],[421,1178],[530,1311],[556,1403]]
    m.tube(loop.map(([y,z])=>[x,y,z]),21,93,X)
    m.rod([x,406,1176],[x,553,1177],19,120)
    const axis=P(x,593,-71)
    const pin=d=>add(axis,X,s*d)
    m.rod(pin(-90),pin(65),29,106)
    m.rod(pin(7),pin(53),148,72)
    m.rod(pin(53),pin(57),115,150)
    m.rod(pin(57),pin(66),60,91)
    m.rod(pin(66),pin(73),21,189)
  }
  m.rod([-309,548,1333],[309,548,1333],23,94)
  m.block([0,543,1377],[276,69,117],115,14,.48)
  m.rod([-309,538,1170],[309,538,1170],22,134)
  m.rod([262,538,1182],[262,516,1260],14,58)
  m.oval([262,516,1260],[21,28,21],76)
}

export function station(m,b){
  deck(m,b)
  if(b.manual)manual(m,b)
  else if(b.type==='run')run(m,b)
  else skill(m,b)
}
