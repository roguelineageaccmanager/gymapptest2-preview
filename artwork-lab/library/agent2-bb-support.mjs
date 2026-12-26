// Original simplified supports inspired by Technogym Pure. Dimensions in millimetres.
// PG14 flat bench, 1187 × 510 × 452 mm with wheels and transport handle.
// https://www.technogym.com/en-INT/product/flat-bench_PG14.html
// PG04 adjustable bench, separate seat/backrest, transport wheels and angle selector.
// https://www.technogym.com/en-INT/product/adjustable-bench-pure-strength_PG04.html
// PG10 Olympic Half Rack, open front, high cross rail, adjustable hooks and safeties.
// https://www.technogym.com/en-INT/product/olympic-half-rack_PG10.html
// These exercise diagrams simplify the hardware. Neutral materials follow the lab palette.
import {X,Y,Z,add} from '../renderer/geometry.mjs'
import {both,moveMeshes} from './athlete.mjs'
import {bench} from './iron.mjs'

export function flat(m,y,across=false){
 m.group='support'
 const at=(a,b,h)=>across?[a,y+b,h]:[b,y-a,h]
 const block=(a,b,h,l,w,d,color,r)=>m.block(at(a,b,h),across?[l,w,d]:[w,l,d],color,r)
 block(-28,0,415,1126,276,74,96,23)
 block(-28,0,368,1062,216,25,76,11)
 block(-26,0,327,934,73,71,143,14)
 for(const s of both){
   const a=s*410-30
   block(a,0,187,86,74,305,158,12)
   block(a,0,39,94,486,68,146,12)
   for(const v of both)block(a,v*226,36,103,58,72,72,10)
   m.tube([at(a,0,205),at(a-s*132,0,320)],24,143,across?Y:X,.5)
 }
 for(const v of both){
   const w=(b,h=43)=>at(-500,b*v,h)
   m.rod(at(-434,182*v,47),w(182),19,137)
   m.rod(w(163),w(205),43,61)
   m.rod(w(205),w(209),19,158)
 }
 m.tube([at(392,-34,298),at(447,-66,298),at(559,-66,298),at(577,-48,298),at(577,48,298),at(559,66,298),at(447,66,298),at(392,34,298)],15,93)
}
export function adjustable(m,b,short){
 bench(m,b.hip,-5,true,short?560:760)
 const y=b.hip[1],top=b.hip[2]-133
 m.group='support'
 // A back pad cut below the bar path leaves the behind-neck arc clear.
 const p=(x,d,h)=>[x,y+d,h]
 m.rod(p(-111,-141,top),p(111,-141,top),33,128)
 for(const s of both){
   const w=s*158
   m.rod(p(w,-299,43),p(w,-382,44),20,145)
   m.rod(p(w-s*19,-382,44),p(w+s*19,-382,44),44,61)
   m.rod(p(w+s*19,-382,44),p(w+s*22,-382,44),18,162)
   m.rod(p(111*s,-141,top),p(116*s,-141,top),22,79)
 }
 m.tube([p(-58,199,top-79),p(-58,338,top-79),p(58,338,top-79),p(58,199,top-79)],14,86)
 m.tube([p(0,-236,54),p(0,-168,top+59)],[35,28],158,X,.51)
}
export function catches(m,x,top){
 m.group='support'
 for(const s of both){
   const at=(d,h)=>[s*x,-420+d,h]
   m.block(at(15,1590),[82,83,148],107,11)
   m.tube([at(42,1557),at(124,1557),at(136,1590)],[29,14],79,X,.43)
   m.rod(at(46,1621),at(68,1621),15,166)
   for(let j=0;j<5;j++)m.rod(at(33,1710+j*87),at(40,1710+j*87),12,81)
   m.tube([at(0,top-251),at(0,top-88),[s*(x-130),-420,top-37]],21,138,Y,.45)
   m.tube([[s*(x-60),-420,top-47],[s*382,-298,top-92],[s*210,-298,top-92],[s*194,-418,top-43]],17,97)
 }
 m.rod([-212,-298,top-92],[212,-298,top-92],17,124)
}
