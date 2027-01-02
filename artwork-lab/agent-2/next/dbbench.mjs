// Flat Dumbbell Bench Press. Millimetres, +Y toward the feet, Z up.
import {Model,add,sub,mul,len,unit,dot,Z,X} from '../../renderer/geometry.mjs'
import {stance,avatar,both,swing,moveMeshes,sin,cos} from '../../library/athlete.mjs'
import {dumbbell} from './weights.mjs'

export const references=[
  'https://www.technogym.com/en-US/product/adjustable-bench_PG04.html',
  'https://www.technogym.com/marketing-support/services/DirectFileDownload.php?token=A74BAA8B-1898-438E-B300-65D581389EB9#page=74',
  'https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dw4fc53483/product/PG04-NBV000/PG04_purestrength_adjustablebench_related_01_6.jpg',
  'https://www.strengthlog.com/dumbbell-chest-press/'
]
export const assumptions=[
  'PG04 Pure bench with both cushions at 0 degrees. Published length 1328 mm, width 510 mm. The listed 1318 mm height covers the raised configuration.',
  'Flat pad top 450 mm, 300 mm width, hinge, wheel and handle locations estimated from the manufacturer image. No external rack or foot platform.',
  'Pronated hands on matching fixed dumbbells. No mass inferred. The exercise video informs the path only.'
]
const pad=450
function bench(m){
  m.group='base'
  // Paired stabilizers with rear transport wheels and rectangular rubber pads.
  for(const [y,half] of [[-848,255],[240,185]]){
    m.block([0,y,70],[half*2,62,69],144,6)
    for(const s of both){
      const x=s*(half-37)
      m.block([x,y,28],[62,76,56],68,8)
      for(const d of [-14,14])m.rod([x+d,y-35,65],[x+d,y+35,65],5,193)
      if(y<0){
        m.block([x,y-38,53],[42,65,57],119,5)
        m.rod([x-21,y-67,44],[x+21,y-67,44],41,74)
        m.rod([x-25,y-67,44],[x+25,y-67,44],16,160)
      }
    }
  }
  m.block([0,-848,152],[70,72,187],145,5)
  m.block([0,-456,239],[72,851,76],149,6)
  m.block([0,-45,72],[78,602,82],138,7)
  m.block([0,-309,28],[94,61,56],65,6)
  m.block([0,240,217],[76,82,312],147,7)
  m.tube([[0,-155,100],[0,-190,236]],[36,36],142,X,.35)
  // U-shaped transport grip recessed under the seat nose.
  const bend=(z,start)=>Array.from({length:10},(_,i)=>[0,317+24*cos(start+i*10),z+24*sin(start+i*10)])
  m.tube([[0,264,180],...bend(204,-90),...bend(289,0),[0,264,313]],16,74,X)
  for(const z of [180,313])m.rod([0,278,z],[0,290,z],21,113)
  m.group='frame'
  // Two hinged struts fold down under the back at the 0 degree stop.
  for(const s of both){
    const p=(y,z)=>[s*62,y,z]
    m.tube([p(-302,76),p(-616,318)],[23,38],149,X,.38)
    m.block(p(-32,263),[32,138,100],125,6)
    m.rod([s*43,-302,76],[s*90,-302,76],37,146)
    m.rod([s*90,-302,76],[s*93,-302,76],13,204)
    m.rod([s*86,-302,76],[s*95,-302,76],6,92)
    m.block(p(-513,331),[27,756,51],113,6)
    m.block(p(116,327),[27,243,62],114,6)
    for(const y of [-616,-42,104]){
      const z=y===-42?350:323
      m.rod([s*48,y,z],[s*88,y,z],25,135)
      m.rod([s*88,y,z],[s*93,y,z],18,207)
      m.rod([s*93,y,z],[s*94,y,z],7,72)
    }
  }
  m.block([0,110,258],[78,292,75],134,7)
  m.rod([-106,-616,314],[106,-616,314],15,180)
  // Separate release levers for the backrest and the seat.
  for(const [y,z] of [[-616,314],[156,311]]){
    m.tube([[65,y,z],[113,y,z],[126,y,z-15],[126,y+21,z-49],[126,y+104,z-49]],7,190,X)
    m.rod([126,y+29,z-49],[126,y+105,z-49],13,207)
  }
  m.group='pad'
  for(const [y,length,width] of [[-516,910,300],[135,340,282]]){
    m.block([0,y,366],[164,length-34,35],151,6)
    m.block([0,y,385],[width-12,length-12,16],70,7)
    m.block([0,y,420],[width,length,60],99,19,.25,'pad')
  }
}

export function pose(t){
  const b=stance({hip:[0,0,pad+105],lean:-90,foot:s=>({
    sole:[s*273,353,0],toe:unit([s*.16,1,0]),kneePole:[s*331,406,1100]
  })})
  const arms=both.map(s=>{
    const a=8+116*t, direction=[s*cos(31),sin(31),0]
    const upper=add(mul(direction,sin(a)),Z,cos(a))
    const fore=add(Z,direction,-.13*Math.sin(Math.PI*t))
    return swing(b,s,upper,fore,[cos(8),s*sin(8),0],1)
  })
  return {b,arms}
}

export function scene(t){
  const {b,arms}=pose(t),m=new Model()
  avatar(m,b,arms,t)
  // Match the head, back and pelvis contacts of the approved supine bench rig.
  moveMeshes(m,([x,y,z])=>{
    const a=Math.max(0,Math.min(1,(-y-554)/148))
    return [x,y,Math.max(pad-.8,z-67.5*a*a*(3-2*a))]
  },['body'])
  moveMeshes(m,([x,y,z])=>[x,y,Math.max(z,pad-.8)],['shorts'])
  // Fit each digit to the actual 30 mm handle, in its own local shaft frame.
  for(const item of m.meshes)if(item.tag==='finger'){
    const {hand,rail}=arms[item.verts[0][0]>0?1:0]
    item.verts=item.verts.map(p=>{
      const c=add(hand,rail,dot(sub(p,hand),rail)),d=sub(p,c),r=len(d)
      return r<22?add(c,mul(d,Math.max(14.9,r-.55*(22-r)/7)/r)):p
    })
  }
  bench(m)
  for(const arm of arms)dumbbell(m,arm,'medium')
  return m
}

export const full={yaw:65,elevation:32,roll:0,pad:1.068}
export const detail={yaw:28,elevation:61,roll:0,center:add(pose(0).arms[1].hand,Z,-31),size:236,groups:['arm','hand','bar'],t:0}
