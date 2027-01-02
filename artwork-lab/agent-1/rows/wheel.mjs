import {add,cross,unit,mul} from '../../renderer/geometry.mjs'
// MG25 local weight wheel. The web openings turn with the load.
function plate(m,p,axis,front,tilt,tag){
  const u=unit(cross(axis,front)),v=unit(cross(u,axis))
  const start=tilt
  const point=([r,a,b])=>add(add(add(p,axis,b),u,r*Math.sin(a+start)),v,r*Math.cos(a+start))
  const sector=(profile,lo,hi,tone)=>{
    const rows=Math.ceil((hi-lo)*16),verts=[],faces=[]
    for(let i=0;i<=rows;i++){
      const a=lo+(hi-lo)*i/rows
      for(const [j,[r,b]] of profile.entries()){
        const k=verts.length,h=k-profile.length
        verts.push(point([r,a,b]))
        if(i&&j)faces.push(k,k-1,h,h,h-1,k-1)
      }
    }
    m.meshes.push({verts,faces,tone,group:m.group,tag})
  }
  const tau=Math.PI*2
  sector([[27,-23],[32,-23],[36,-19],[132,-19],[132,19],[36,19],[32,23],[27,23]],0,tau,139)
  sector([[24,-29],[46,-29],[53,-22],[53,22],[46,29],[24,29]],0,tau,92)
  sector([[190,-19],[205,-19],[205,19],[190,19],[190,-19]],0,tau,139)
  sector([[201,-19],[207,-23],[219,-23],[225,-17],[225,17],[219,23],[207,23],[201,19]],0,tau,69)
  const gap=.37
  for(const a of [0,Math.PI]){
    sector([[131.8,-19],[190.2,-19],[190.2,19],[131.8,19]],a+gap,a+Math.PI-gap,139)
    for (const b of [a-gap,a+gap]){
      const verts=[[132,b,-19],[190,b,-19],[190,b,19],[132,b,19]].map(point)
      m.meshes.push({verts,faces:[0,1,2,2,3,0],tone:106,group:m.group,tag})
    }
  }
}
export function sleeve(m,p,axis,front,span,tilt,tag){
  const pt=x=>add(p,axis,x)
  m.rod(pt(-45),pt(12),45,80,tag)
  m.rod(pt(10),pt(span),24.8,207,tag)
  m.rod(pt(span-9),pt(span),25,119,tag)
  m.rod(pt(span),pt(span+2),16,188,tag)
  plate(m,pt(44),axis,front,tilt,tag)
}

