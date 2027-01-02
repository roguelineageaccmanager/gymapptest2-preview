import {add,sub,X,Y,Z,spline,mix,len,unit} from '../../renderer/geometry.mjs'
import {rail,sides,bearing,barCenter} from './motion.mjs'

const disc=(m,c,w,r,tone)=>m.rod(add(c,X,-w),add(c,X,w),r,tone)
const bend=(m,path,r,tone)=>m.tube(spline(path,5),r,tone)
const across=(m,y,z,x,r,c)=>disc(m,[0,y,z],x,r,c)
function shroud(m){
  m.group='stack'
  // Selector window facing into the station. The weight plates and slide rods
  // stay entirely behind the shroud, including on the assisted return.
  const c=[714,89,770]
  const profile=[[0,247],[29,310],[83,337],[166,352],[1195,352],[1288,337],[1343,301],[1370,228]]
  for(const [x,w,dr,tone] of [[43,87,0,124],[-39,63,-7,181],[-91,23,-25,146]]){
    const rows=profile.map(([z,d])=>[c[0]+x,c[1],z+92,d+dr,w])
    m.skin(spline(rows,3),Y,X,tone,.37)
  }
  m.block([596,91,707],[13,77,1026],64,6,.45)
  for(let i=0;i<17;i++)m.block([585,96,226+i*53],[8,27,6],137,3)
  m.rod([595,98,385],[570,98,385],15,162)
  m.block([590,248,1138],[17,176,112],103,8)
  m.block([587,95,1325],[13,146,40],116,6)
  m.rod([717,-181,84],[717,-181,173],41,120)
  m.rod([717,343,84],[717,343,173],41,120)
  m.tube([[717,-234,82],[717,404,82]],[62,47],137,X,.54)
  for(const y of [-182,341])disc(m,[510,y,95],209,31,143)
}
function frame(m){
  m.group='frame'
  for(const s of sides){
    const x=s*302
    for(const y of [-710,-104,521]){
      m.rod([x,y,1],[x,y,85],43,103)
      m.rod([x,y,17],[x,y,57],48,132)
    }
    m.rod([x,-709,76],[x,543,76],37,158)
    bend(m,[[x,526,71],[x,526,2041],[x,519,2144],[x,488,2216],[x,427,2260],[x,345,2272],barCenter(s)],36,159)
    bend(m,[[x,526,1941],[x,454,1948],[x,373,1992],[x,183,2241],[x,141,2272]],30,139)
    m.rod([x,206,81],[x,206,1375],34,151)
    m.rod([x,526,1375],[x,184,1375],39,157)
    for(const [y,h] of [[-704,235],[-414,475]]){
      const stepX=s*352
      m.rod([x,y,80],[stepX,y,h-12],33,148)
      m.block([stepX,y,h-19],[212,207,36],129,14)
      m.block([stepX,y,h],[200,191,9],98,4)
      for(let j=-2;j<=2;j++)m.rod([stepX-74,y+j*30,h+6],[stepX+74,y+j*30,h+6],3,116)
    }
  }
  for(const z of [75,1140,1957]){
    const back=z===75?740:636
    bend(m,[[-302,505,z],[-302,back-89,z],[-284,back-32,z],[-211,back,z],[211,back,z],[284,back-32,z],[302,back-89,z],[302,505,z]],31,159)
  }
  m.rod([0,736,75],[0,636,1957],31,150)
  across(m,651,826,243,38,127)
  for(const s of sides)m.rod([s*209,651,826],[s*302,526,649],30,144)
}
function grips(m){
  for(const s of sides){
    const x=s*302
    m.group='bar'
    const center=barCenter(s)
    m.rod(add(center,Y,-57),add(center,Y,153),37,128)
    m.rod(add(center,Y,-62),add(center,Y,-47),38,169)
    m.rod(add(center,Y,61),add(center,Y,80),45,121)
    const outer=rail('overhand',s),inner=rail('neutral',s),dip=rail('dip',s)
    const contact=({hand,rail,span})=>{
      const a=add(hand,rail,-span),b=add(hand,rail,span)
      m.rod(a,b,16.5,72,'rail-grip')
      return [a,b]
    }
    const wide=contact(outer)
    const tip=wide[s>0?1:0]
    m.rod(center,wide[s>0?0:1],17,136)
    m.rod(tip,add(tip,outer.rail,s*11),18,99)
    const [a,b]=contact(inner)
    bend(m,[[x,103,2272],[x,51,2345],[s*268,37,2400],[s*198,42,2411],a],17,128)
    m.rod(b,add(b,Y,10),18,97)
    m.group='dipbar'
    const [r,t]=contact(dip)
    m.rod([x,175,1375],[x,224,1375],45,119)
    bend(m,[[x,206,1375],[x,112,1375],[s*321,62,1375],t],18,134)
    m.rod(r,add(r,Y,-14),23,129)
  }
}
function lift(m,{pad,axle}){
  m.group='pad'
  m.block(add(pad,Z,-35),[483,339,70],86,29,.46)
  m.block(add(pad,Z,-78),[426,315,28],129,11)
  disc(m,axle,188,33,125)
  for(const s of sides){
    const x=s*132
    m.rod(add(axle,X,x),add(pad,[x,0,-81]),25,147)
    m.tube([add(bearing,X,x),add(axle,X,x)],[24,28],173,X,.46)
    disc(m,add(axle,X,x*1.35),8,26,103)
    const low=add(bearing,[0,0,-69])
    m.rod(add(low,X,x),add(add(axle,X,x),Z,-69),15,119)
    m.rod(add(add(axle,X,x),Z,-69),add(axle,X,x),16,139)
  }
  m.group='frame'
  across(m,651,757,161,22,132)
  for(const s of sides)m.rod(add(bearing,X,s*132),add(bearing,[s*132,0,-69]),23,116)
  const eye=add(mix(bearing,axle,.43),X,162)
  m.group='pad'
  disc(m,eye,43,21,121)
  const hub=[162,522,1145],guide=[162,522,187],r=72
  const d=sub(eye,hub),u=unit(d),v=[0,u[2],-u[1]]
  const a=r/len(d),touch=add(add(hub,u,r*a),v,r*Math.sqrt(1-a*a))
  m.group='lead'
  m.rod(eye,touch,4.2,46)
  m.rod(add(hub,Y,r),add(guide,Y,r),4.2,46)
  m.rod([162,522,115],[643,370,116],4.2,46)
  for(const c of [hub,guide]){
    m.group='frame'
    disc(m,c,21,r,92)
    disc(m,c,32,r+5,128)
    disc(m,c,34,19,100)
    m.rod(c,[302,526,c[2]],23,134)
  }
}
export function equipment(m,q){
  frame(m)
  shroud(m)
  grips(m)
  lift(m,q)
}
