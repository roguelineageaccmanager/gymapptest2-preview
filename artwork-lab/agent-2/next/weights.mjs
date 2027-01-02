// Matched fixed-weight dumbbells. All radii are in mm.
import {add,unit,cross,ortho,Z,Y} from '../../renderer/geometry.mjs'
const sizes={light:[60,122],regular:[72.5,141],medium:[89,166]}
export function dumbbell(m,arm,size='regular'){
 const {hand,rail}=arm, [r,end]=sizes[size],u=unit(rail)
 const v=ortho(Math.abs(u[2])<.98?Z:Y,u),w=unit(cross(u,v))
 const p=d=>add(hand,u,d)
 const prev=m.group
 m.group='bar'
 m.rod(p(-77),p(77),15,185,'grip')
 for(const s of [-1,1]){
   const at=x=>p(s*x)
   m.rod(at(58),at(77),21,105,'ferrule')
   const section=(rows,tone,tag)=>m.skin(rows.map(([x,ratio])=>[...at(x),r*ratio,r*ratio]),v,w,tone,1,16,tag)
   section([[70,.80],[73,.93],[79,1],[end-10,1],[end-4,.93],[end-3,.78]],86,'weight')
   section([[end-3,.77],[end-1,.72],[end,.71]],128,'endplate')
   m.rod(at(end-1),at(end),r*.28,77,'hub')
 }
 m.group=prev
}
