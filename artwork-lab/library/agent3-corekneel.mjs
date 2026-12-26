import {Model,add,sub,X,Y,Z,mix,unit,len,mul,dot,spline,stance,avatar,swing,reachTo,both,rotate,moveMeshes,forward,sin,cos,dist,blend,eye,palms,freeLeg,solveLeg,assert,smooth,points,low,minZ,near,planted,flatLeg,entry,floor,elevate,frog,torso} from './agent3-corebase.mjs'
import {ballModel} from './agent3-supine.mjs'
import {openHands} from './agent3-pressups.mjs'
import {ortho} from '../renderer/geometry.mjs'
export const entries=[
 ['glute kickback','kick',112,14,'Keep palms, left knee and the top of the left shoe down. Lift a bent right knee until the thigh is level.'],
 ['rear leg raises','leg',71,16,'Both palms and left knee stay on the mat as the right leg extends.'],
 ['bird dog','bird',60,19,'Opposite hand and knee stay on the mat as one leg and the opposite arm reach away from one another.'],
 ['cat stretch','cat',114,15,'Fixed palms and knees bracket the rounded back. Drop the head with the spinal curl.'],
 ['hip circles (prone)','circle',41,27,'Both palms and the left knee support a bent right knee tracing an arc.'],
 ["child's pose",'child',110,16,'Knees stay grounded. Sit back over the shoes with the palms reaching forward.'],
 ['all fours quad stretch','grab',67,17,'Left hand and knee grounded. Right hand reaches back to the right ankle as the hip extends.']
].map(entry)
export function grounded(m,arms){
 const hands=arms.filter(a=>a.down)
 const lm=m.meshes.filter(o=>o.group==='hand'),ln=m.lines.filter(o=>o.group==='hand')
 const keep=arr=>arr.filter((o,i)=>!arms[Math.floor(i/(arr.length/2))].down)
 openHands(m,hands,{width:202})
 m.meshes.push(...keep(lm))
 m.lines.push(...keep(ln))
}
export function armTo(b,s,W,pole,down=true){
 const S=b.S(s),v=sub(W,S),k=len(v),axis=unit(v)
 const d=(322**2-267**2+k*k)/(2*k)
 assert.ok(k<589&&k>55,'wrist reach '+k)
 const E=add(add(S,axis,d),ortho(pole,axis),Math.sqrt(322**2-d*d))
 const handAxis=down?[0,Math.sqrt(67**2-63**2),-63]:null
 const a=swing(b,s,sub(E,S),sub(W,E),X,1,0,handAxis)
 a.down=down
 near(dist(a.wrist,W))
 if(down)near(a.hand[2])
 return a
}
export function scene({kind:k},t){
 const m=new Model(),cat=k==='cat',child=k==='child',bird=k==='bird',grab=k==='grab',kick=k==='kick',circle=k==='circle'
 const q=child?66*t:0,hip=[0,-434*sin(q),60+434*cos(q)]
 const z=child?643-492*t:643
 const lean=Math.acos((z-hip[2])/548)*180/Math.PI
 const S=s=>add(add(hip,rotate(Z,lean),548),X,s*197)
 const b={hip,lean:0,reach:0,drop:0,S}
 b.legs=both.map(s=>{
   const h=add(hip,X,s*94)
   if(s===-1||cat||child)return freeLeg(h,s,forward(-90+q),forward(180),-150.865)
   const thigh=90+(circle?36-38*t:kick?90*t:grab?82*t:103*t)
   const shin=kick?180-90*t:grab?180-149*t:circle?178-28*sin(t*180):180-11*t
   const u=circle?forward(-73+35*sin(t*180),121-107*t):forward(-thigh)
   return freeLeg(h,s,u,forward(shin),-150.865-(180-shin)*.82,0)
 })
 const arms=both.map(s=>{
   if(bird&&s===-1&&t>0){
     const u=forward(-72+89*t),v=forward(-55+73*t)
     return swing(b,s,u,v,X,1)
   }
   if(grab&&s===1&&t>0){
     const end=add(b.legs[1].ankle,[59,0,0])
     const aim=unit(mix([.03,.14,-1],[-.2,.03,.69],t))
     if(t>.8){
       const d=dist(end,S(s))
       if(d<653)return reachTo(b,s,end,X,1,add(S(s),[335,-500,71]),24)
     }
     return swing(b,s,forward(-119-81*t,24*sin(180*t)),forward(-105-97*t,-14*sin(180*t)),X,1)
   }
   const y=child?S(s)[1]+Math.sqrt(584**2-(z-63)**2):578
   if(child){
      const a=armTo(b,s,[s*202,y,63],[s*.75,-1,.19],false)
      return {...a,down:true}
   }
   return armTo(b,s,[s*202,y,63],[s*.75,-1,.19])
 })
 avatar(m,b,arms,t,{head:cat?-10+64*t:child?-13+3*t:-14})
 const map=p=>add(hip,rotate(sub(p,hip),lean))
 moveMeshes(m,p=>{
   const v=map(p),h=(p[2]-hip[2])/548
   if(cat&&h>0&&h<1)v[2]+=94*t*sin(h*180)**2
   return v
 },['body'])
 for(const o of m.meshes.filter(o=>o.group==='shorts').slice(0,2))o.verts=o.verts.map(map)
 grounded(m,arms)
 const lows=elevate(m),knees=b.legs.map(l=>l.knee)
 near(lows.shin,0,.5);near(lows.hand)
 if(t===1&&grab)near(dist(arms[1].hand,b.legs[1].ankle),59)
 m.audit={knees,lows,palms:arms.filter(a=>a.down).map(a=>a.hand),hands:arms.map(a=>a.hand),hip}
 floor(m,bird||kick||k==='leg'?-1120:-872,bird?1330:922,circle?1138:804)
 return m
}
