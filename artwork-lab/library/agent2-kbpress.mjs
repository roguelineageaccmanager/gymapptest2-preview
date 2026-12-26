// Rack, dip, drive and catch. The seated press uses the catalogue's floor
// setup. The double jerk lands split, the two-arm jerk catches square.
import {Model,add,X,Y,Z} from '../renderer/geometry.mjs'
import {stance,rest,both,sin,swing,arc} from './athlete.mjs'
import {registry,rack,wrapped,finish,receive,clamp} from './agent2-kbrig.mjs'
export const entries=registry([
 ['alternating kettlebell press',{alt:true},156],
 ['double kettlebell jerk',{split:true},122,11],
 ['double kettlebell push press',{dip:true},139],
 ['front squats with two kettlebells',{squat:true},128],
 ['kettlebell arnold press',{single:true,arnold:true},151,15],
 ['kettlebell seated press',{single:true,sit:true},132,17],
 ['kettlebell seesaw press',{seesaw:true},165,9],
 ['kettlebell thruster',{thruster:true},125],
 ['one arm kettlebell jerk',{single:true,jerk:true},132],
 ['one arm kettlebell military press to the side',{single:true,side:true},155,11],
 ['one arm kettlebell para press',{single:true,para:true},142,10],
 ['one arm kettlebell push press',{single:true,dip:true},128,13],
 ['one arm kettlebell split jerk',{single:true,split:true},121,14],
 ['one arm overhead kettlebell squats',{single:true,over:true},114],
 ['two arm kettlebell jerk',{jerk:true},150,12],
 ['two arm kettlebell military press',{strict:true},155,12]
])
export function scene({cfg:c},t){
 const m=new Model()
 const low=c.squat||c.over?t:c.thruster?1-t:0
 const bend=c.dip?1-t:c.jerk?(.45*sin(180*t)+clamp((t-.58)/.42)*1.78):0
 const lean=23*low+7*bend+(c.strict?-4+8*t:0)
 const k=c.over?1:c.squat?0:c.thruster?clamp((t-.4)/.6):c.dip?clamp((t-.26)/.74):c.jerk||c.split?clamp((t-.16)/.65):t
 const b=c.sit?stance({hip:[0,0,120],lean:-5,drop:-24*k,
   foot:s=>({sole:[s*503,675,75],normal:Y,toe:Z,kneePole:[s*442,540,799]})}):
   c.split?receive(clamp((t-.23)/.77)):
   stance({hip:[0,-209*low-101*bend,932-466*low-95*bend],lean,x:c.squat||c.over||c.thruster?218:161,turn:16,
      drop:s=>-24*(c.seesaw&&s<0?1-k:c.single&&s<0||c.alt&&s<0?0:k)})
 const arms=both.map(s=>{
   if(s<0&&c.single){
     if(c.over||c.sit)return swing(b,s,arc(61+19*low,-71),arc(83,-45),Y,-s)
     return rest(b,s)
   }
   const a=rack(b,s,c.seesaw&&s<0?1-k:c.alt&&s<0?0:k,c)
   wrapped(m,a)
   return a
 })
 return finish(m,b,arms,t,c.single?[1]:both)
}
