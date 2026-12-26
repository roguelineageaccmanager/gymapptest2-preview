// Horn grips are on the vertical sides of the same handle. The orbit goes
// past the ear before settling behind the occiput. In the extension the
// upper arms stay vertical, with the forearms and the bell rotating together.
import {Model,add,X,Y,Z,mul,mix,unit} from '../renderer/geometry.mjs'
import {stance,reachTo,both,sin,cos,swing,arc,eye,rotate,blend} from './athlete.mjs'
import {registry,bell,finish,clamp} from './agent2-kbrig.mjs'
export const entries=registry([
 ['goblet squat',{},131,15],
 ['kettlebell halo',{halo:true},102,19],
 ['kettlebell halo with overhead extension',{halo:true,extend:true},72,15],
 ['kettlebell overhead triceps extension',{triceps:true},55,12],
 ['kettlebell pistol squat',{pistol:true},116,13]
])
function hold(m,b,t,c){
 const A=X
 const u=c.pistol?15+29*t:18
 const f=c.pistol?129-20*t:124
 const D=arc(f-90)
 const arms=both.map(s=>{
   const dx=-s*87/322
   return swing(b,s,add(mul(arc(u),Math.sqrt(1-dx*dx)),X,dx),arc(f),D,s)
 })
 const center=mix(arms[0].hand,arms[1].hand,.5)
 bell(m,add(center,D,-71),A,D)
 return finish(m,b,arms,t)
}
function extension(m,b,t,v){
 const F=arc(287-105*v)
 const D=arc(377-105*v)
 const arms=both.map(s=>swing(b,s,[-s*87/322,0,Math.sqrt(1-(87/322)**2)],F,D,-s))
 const center=mix(arms[0].hand,arms[1].hand,.5)
 bell(m,add(center,D,-71),X,D)
 return finish(m,b,arms,t,both,7)
}
function orbit(m,b,t,k){
 const D=rotate(Z,-197*k)
 const h=add(b.S(1),[288*sin(180*k)**1.5-197,(323+58*sin(180*k))*cos(180*k),-97+311*k+169*sin(180*k)])
 const arms=both.map(s=>reachTo(b,s,add(h,X,s*110),D,-s,add(b.S(s),[s*(332-418*k),170*(1-k),-348+810*k]),31))
 bell(m,add(h,D,-71),X,D)
 return finish(m,b,arms,t,both,7*k)
}
export function scene({cfg:c},t){
 const m=new Model()
 if(c.triceps||c.halo){
   const b=stance({x:153})
   if(c.triceps)return extension(m,b,t,1-t)
   if(c.extend&&t>.6)return extension(m,b,t,(t-.6)/.4)
   return orbit(m,b,t,c.extend?t/.6:t)
 }
 const hip=[c.pistol?22*t:0,-(c.pistol?274:211)*t,927-(c.pistol?498:493)*t]
 const b=stance({hip,lean:(c.pistol?32:21)*t,foot:s=>{
   if(c.pistol&&s>0){
     const n=rotate(Z,-19-66*t)
     return {sole:add(add(hip,X,94),n,-928),normal:n,toe:rotate(Y,-19-66*t),kneePole:add(hip,rotate(Y,-19-66*t),510)}
   }
   const x=c.pistol?73:256
   return {sole:[s*x,0,0],toe:[s*.31,.95,0],kneePole:[s*(c.pistol?70:454),404,410]}
 }})
 return hold(m,b,t,c)
}
