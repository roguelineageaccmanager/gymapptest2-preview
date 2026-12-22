import { X,Y,Z,add,sub,unit,len,spline } from '../../renderer/geometry.mjs'

const sides=[-1,1]
export const seatZ=450
const toe=unit([0,.52,.86]),normal=[0,-toe[2],toe[1]]
export const feet=sides.map(s=>({sole:[s*194,815,174],toe,normal,kneePole:[s*216,412,815]}))
const axle=[0,1070,495],radius=67
const at=a=>add(axle,[0,radius*Math.cos(a),radius*Math.sin(a)])
const upper=[944,425,1670]

export function route(c) {
  const v=sub(c,axle),span=Math.hypot(v[1],v[2])
  const a=Math.atan2(v[2],v[1])-Math.acos(radius/span)
  const contact=at(a),free=len(sub(c,contact)),up=unit(sub(contact,c))
  const sweep=Array.from({length:25},(_,i)=>at(a*i/24))
  const lift=free+a*radius-232
  const head=[944,353,715+lift]
  const top=Array.from({length:33},(_,i)=>add(upper,[0,-72*Math.cos(i*Math.PI/32),72*Math.sin(i*Math.PI/32)]))
  // Return behind the shroud and inside the lower frame. Concealed bends
  // are simplified. Only the free tangent and the stack end vary in length.
  const path=[head,...top,[944,497,192],[944,501,146],[944,516,114],[944,550,93],[944,590,89],
    [944,676,89],[936,712,89],[919,733,89],[893,743,89],[859,744,89],
    [105,744,89],[62,749,89],[24,768,89],[5,801,89],[0,834,89],
    [0,1051,89],[0,1094,98],[0,1121,118],[0,1134,154],[0,1137,195],...sweep]
  const joint=add(c,up,Math.min(free,272))
  return {a,contact,axle,lift,head,path,joint,free,up,lead:add(c,up,141),radius}
}

function pad(m,c,width,height,thickness,u,v,n,tone,tag) {
  const contours=[[-1,.94],[-.65,1],[.5,1],[.88,.97],[1,.90]]
  m.skin(contours.map(([q,r])=>[...add(c,n,q*thickness/2),r*width/2,r*height/2]),u,v,tone,.27,44,tag)
}
function board(m,p,w,h,grooves,top=false) {
  const u=top?unit([0,.66,.76]):toe,n=[0,-u[2],u[1]]
  const pile=f=>add(p,n,f)
  pad(m,pile(-31),w-4,h-4,38,X,u,n,120)
  pad(m,pile(-8),w,h,16,X,u,n,79,top?'guard':'footplate')
  for(let i=0;i<grooves;i++) {
    const mid=add(pile(-2),u,(i/(grooves-1)-.5)*(h-54))
    m.rod(add(mid,X,-w*.355),add(mid,X,w*.355),2,119)
  }
}
function bench(m) {
  m.group='base'
  m.tube([[0,-499,90],[0,1137,90]],[68,58],158,X,.64)
  for(const yy of [-465,744]) {
    m.tube([[0,yy,90],[944,yy,90]],[59,57],154,Y,.64)
    m.block([0,yy,14],[132,115,28],58,8,.50)
  }
  m.rod([0,-465,16],[0,-465,351],53,172)
  m.rod([0,744,16],[0,744,363],48,167)
  m.tube([[0,-582,356],[0,876,356]],[48,33],179,X,.67)
  for(const [y,l] of [[-347,584],[211,523]]) {
    pad(m,[0,y,386],271,l-11,48,X,Y,Z,106)
    pad(m,[0,y,420],317,l,60,X,Y,Z,144)
    for(const s of sides) {
      m.rod([s*125,y,383],[s*136,y,383],9,165)
    }
  }
  m.rod([0,-587,356],[0,-602,356],22,74)
  m.tube(spline([[0,744,90],[0,1009,90],[0,1090,131],[0,1117,219],[0,1117,376],[0,1070,495]]),[46,48],147,X,.75)
  m.rod([-264,859,204],[264,859,204],46,164)
  m.group='board'
  for(const s of sides) {
    const f=feet[(s+1)/2]
    const p=add(f.sole,toe,68)
    board(m,p,170,347,10)
    m.rod([s*257,859,204],[s*273,859,204],48,68)
    m.rod([s*273,859,204],[s*277,859,204],30,101)
    board(m,[s*108,955,569],119,329,8,true)
    m.tube(spline([[s*110,872,201],[s*110,929,295],[s*110,1032,437],[s*110,1070,495]]),27,163,X,.74)
  }
  // Upper grip cradle straddles the open cable slot and joins the cheeks.
  const u=unit([0,.66,.76]),n=[0,-u[2],u[1]]
  pad(m,add([0,955,569],u,163),334,60,32,X,u,n,97)
  m.tube(spline([[-105,685,358],[-105,687,498],[-102,694,529],[-87,696,537],[87,696,537],
    [102,694,529],[105,687,498],[105,685,358]]),13,86)
  m.rod(add(axle,X,-117),add(axle,X,117),20,134)
  m.rod(add(axle,X,-30),add(axle,X,30),67,61)
  for(const s of sides) {
    m.rod(add(axle,X,s*30),add(axle,X,s*43),79,112)
    m.rod(add(axle,X,s*43),add(axle,X,s*49),16,178)
  }
}
function tower(m,lift) {
  m.group='frame'
  m.tube([[944,-444,90],[944,748,90]],[70,55],154,X,.66)
  m.block([944,353,814],[222,626,1430],127,34,.33)
  m.block([851,353,810],[74,87,1366],48,17,.47)
  m.block([812,353,440+lift],[14,52,408],87,4,.46,'load')
  for(let i=0;i<7;i++)m.block([802,353,269+i*56+lift],[6,52,8],132,2,.48,'load')
  m.rod([781,353,289+lift],[814,353,289+lift],20,188,'load')
  m.oval([780,353,289+lift],[15,20,20],206,'load')
  for(const s of sides) {
    m.block([944,353+s*172,813],[275,284,1431],160,36,.37)
    m.block([829,353+s*278,813],[20,23,1371],138,8,.44)
    const outer=[[396,11],[396,560],[388,999],[371,1276],[341,1510],[315,1675],[288,1725],[236,1749],[180,1754],[67,1754]]
    m.tube(spline(outer.map(([d,z])=>[944,353+s*d,z])),[58,31],203,X,.72)
    m.block([944,353+s*396,9],[134,84,18],60,7,.6)
  }
  m.block([944,353,1632],[264,340,330],148,59,.55)
  m.rod(add(upper,X,-26),add(upper,X,26),73,55)
}
export function machine(m,r) {
  bench(m)
  tower(m,r.lift)
  m.group='cable'
  m.tube(r.free>272?[...r.path,r.joint]:r.path,3.8,37,X,1,16)
  m.group='lead'
  m.rod(r.lead,r.joint,3.8,37)
  m.cable=r
}
