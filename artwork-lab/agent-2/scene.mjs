// PG07 study only. All lengths in millimetres. +Y runs toward the foot of the bench.
import {Model,add,X,Z,unit,sub,mul,len,spline} from '../renderer/geometry.mjs'
import {stance,avatar,both,reachTo,moveMeshes} from '../library/athlete.mjs'
export const pad=450,footZ=76,hipZ=555,gripX=360,gripY=-548,lowZ=695.4
const rear=-1075
export function frame(m){
  m.group='base'
  // Bent rear stabilizer, cross ties and central spine.
  const path=[]
  for(let i=0;i<2;i++){
    const s=i?1:-1
    const points=[[s*586,rear,72],[s*586,-708,72]]
    for(let j=1;j<=16;j++){let a=j*Math.PI/32;points.push([s*(394+192*Math.cos(a)),-708+192*Math.sin(a),72])}
    path.push(...(i?points.reverse():points))
  }
  m.tube(path,[39,41],153,Z,.32,36)
  m.block([0,-925,73],[1172,69,76],138,8)
  m.block([0,-121,72],[79,805,76],147,7)
  m.block([0,-475,73],[94,20,91],105,4)
  m.block([0,-897,155],[740,324,37],123,8)
  m.block([0,-897,178],[725,310,11],84,4)
  for(const s of both){
    m.block([s*297,-920,118],[63,66,73],142,5)
    m.block([s*178,-749,73],[67,411,61],139,6)
    for(const y of [-1020,-669]) m.block([s*582,y,20],[80,67,40],69,6)
    const p=(y,z)=>[s*586,y,z]
    m.group='frame'
    // Swept heel, forward gusset, steel backings and three catches.
    const curve=spline([p(-1030,94),p(-859,327),p(-811,413),p(-793,507),p(-793,642)],4)
    m.tube([...curve,p(-793,1352)],[38,41],151,X,.28,32)
    m.tube([p(-594,105),p(-826,385)],[37,32],134,X,.34,32)
    m.block(p(-793,1349),[82,87,18],86,6)
    m.block(p(-760,885),[82,57,286],176,5)
    m.block(p(-756,630),[82,57,138],176,5)
    for(const [z,y] of [[968,-679],[802,-679],[631,-635]]){
      m.tube([p(-755,z-68),p(-728,z-37),p(y-23,z-17),p(y-6,z-10),p(y+5,z+15)],[36,14],198,X,.42,22)
      m.block(p((-720+y-14)/2,z-3),[72,Math.abs(y+706),10],72,4)
      m.rod([s*541,-772,z-23],[s*626,-772,z-23],10,104)
      m.rod([s*540,-772,z-23],[s*627,-772,z-23],6,209)
    }
    m.group='base'
    // Front foot platforms, hinge brackets and adjustable rubber feet.
    m.block([s*153,333,52],[300,70,43],139,6)
    m.block([s*270,371,45],[214,398,49],125,9)
    m.block([s*270,371,71],[206,389,10],71,5)
    for(const x of [193,348])for(const y of [204,538]){
      m.rod([s*x,y,6],[s*x,y,28],9,181)
      m.rod([s*x,y,0],[s*x,y,10],19,64)
    }
    m.block([s*126,301,71],[24,131,45],122,4)
    m.rod([s*132,330,68],[s*146,330,68],14,192)
  }
  m.group='pad'
  for(const y of [-565,216]){
    m.block([0,y,235],[78,76,294],145,6)
    m.block([0,y,376],[124,90,22],117,6)
  }
  m.block([0,-338,364],[77,1172,48],145,7)
  m.block([0,-339,384],[277,1208,18],66,9,.22)
  m.block([0,-339,420],[300,1230,60],99,19,.25,'pad')
}
function plate(m,p,s){
  // Cast hub with recessed web, two real hand holes and raised outer rim.
  const tau=Math.PI*2
  const pt=(r,x,t)=>[s*(681+x),p[1]+r*Math.cos(t-.4),p[2]+r*Math.sin(t-.4)]
  const ring=(profile,tone,left=0,right=tau)=>{
    let rows=Math.ceil((right-left)*16),verts=[],faces=[]
    for(let i=0;i<=rows;i++){
      const angle=left+(right-left)*i/rows
      for(const [j,[r,x]] of profile.entries()){
        const k=verts.length,h=k-profile.length
        verts.push(pt(r,x,angle))
        if(i&&j)faces.push(k,k-1,h,h,h-1,k-1)
      }
    }
    m.meshes.push({verts,faces,tone,group:'load',tag:'disc'+s})
  }
  ring([[25,-26],[58,-26],[63,-17],[63,17],[58,26],[25,26],[25,-26]],105)
  ring([[61,-16],[138,-16],[138,16],[61,16]],149)
  ring([[191,-16],[205,-16],[205,16],[191,16],[191,-16]],149)
  ring([[202,-16],[207,-23],[219,-23],[225,-17],[225,17],[219,23],[207,23],[202,16]],76)
  for(const a of [0,Math.PI]){
    ring([[137.9,-16],[191.1,-16],[191.1,16],[137.9,16]],149,a+.39,a+Math.PI-.39)
    for(const b of [a-.39,a+.39]){
      m.meshes.push({verts:[[138,-16],[191,-16],[191,16],[138,16]].map(([r,x])=>pt(r,x,b)),faces:[0,1,2,2,3,0],tone:96,group:'load',tag:'disc'+s})
    }
  }
}
function olympicBar(m,p){
  m.group='bar'
  const point=x=>[x,p[1],p[2]]
  m.rod(point(-655),point(655),14.5,184,'shaft')
  for(const s of both){
    const part=(x1,x2,r,t)=>m.rod(point(s*x1),point(s*x2),r,t)
    part(403,407,14.7,99)
    part(635,655,39,120)
    part(655,1100,25,196)
    part(1085,1099,25.8,120)
    part(1099,1100,16,68)
    plate(m,p,s)
    part(707,752,42,80)
    part(747,754,36,161)
    m.block(add(point(s*729),[0,6,40]),[35,36,17],90,5)
  }
}
export function pose(t){
  const b=stance({hip:[0,0,hipZ],lean:-90,foot:s=>({sole:[s*251,330,footZ],toe:unit([s*.15,1,0]),kneePole:[s*316,386,1020]})})
  const reachY=Math.sqrt(322**2-(gripX-197)**2-(lowZ-334-hipZ)**2)
  const bar=[0,gripY+9+(reachY-9)*t,hipZ+631-(hipZ+631-lowZ)*t]
  const arms=both.map(s=>{
    const hand=add(bar,X,s*gripX)
    return reachTo(b,s,hand,X,1,add(hand,Z,-334),16)
  })
  return {b,arms,bar}
}
export function scene(t){
  const {b,arms,bar}=pose(t)
  const m=new Model()
  avatar(m,b,arms,t)
  // Retract cervical spine into a supported supine position. Apply the same transform to ink paths.
  moveMeshes(m,([x,y,z])=>{
    const a=Math.max(0,Math.min(1,(-y-554)/148))
    const zz=z-67.5*a*a*(3-2*a)
    return [x,y,Math.max(pad-0.8,zz)]
  },['body'])
  moveMeshes(m,([x,y,z])=>[x,y,Math.max(z,pad-0.8)],['shorts'])
  // Match finger curl to a 29 mm shaft. Keep the outside contour and wrist.
  for(const item of m.meshes) if(item.tag==='finger'){
    item.verts=item.verts.map(p=>{
      const c=[p[0],bar[1],bar[2]],d=sub(p,c),r=len(d)
      return r<22?add(c,mul(d,Math.max(14.25,r-.82*(22-r)/7)/r)):p
    })
  }
  frame(m)
  olympicBar(m,bar)
  m.bar=bar
  return m
}

