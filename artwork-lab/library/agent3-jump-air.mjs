// Short jump phases from loaded stance to apex or first wide landing.
import {assert,Model,add,sub,X,Y,Z,rotate,blend,both,reachTo,swing,from,ease,sin,cos,mix,body,foot,legs,axis,airLeg,sagittal,lateral,draw,spec} from './agent3-jump-motion.mjs'
export const entries=[
 spec('double leg butt kick',118,10,'Both soles load together. Heels curl toward the seat in flight.',{style:'kick'}),
 spec('freehand jump squat',135,10,'Both soles in a parallel squat. Arms stay crossed through the vertical jump.',{style:'cross'}),
 spec('frog hops',59,12,'Wide squat and two-foot launch. Both hands behind the head per written guide.',{style:'frog'}),
 spec('jumping jack',166,8,'Both feet close then wide, arms lifting out to the sides.',{style:'jack'}),
 spec('knee tuck jump',116,10,'Both feet grounded in the dip. Both knees rise toward the hands.',{style:'tuck'}),
 spec('rocket jump',148,7,'Both feet press through the floor. Arms extend overhead as the toes leave the floor.',{style:'rocket'}),
 spec('standing long jump',105,12,'Take off from both feet. Reach forward with heels out ahead of the hips.',{style:'long'}),
 spec('star jump',173,8,'Both feet press off the floor. Hands and feet spread apart in flight.',{style:'star'})
]
export function scene({style:k},t){
 const m=new Model(),cross=k==='cross',frog=k==='frog',long=k==='long',jack=k==='jack',tuck=k==='tuck',star=k==='star',kick=k==='kick'
 const u=from(t,0,.4),v=from(t,.4,1),h=v*(2-v)
 const lean=blend(jack?0:frog?18:cross?34:32,frog?27:long?22:tuck?12:0,ease(u))+(long?12*v:0)
 const w=jack?112:frog?215:cross?188:173
 const d=jack?0:frog?-189:cross?-214:-149
 const ground=jack?934:cross?488:frog?512:tuck?790:713
 const a=blend(d,0,u)
 const b=body([0,a+(long?914:frog?810:0)*v,blend(ground,929,u)+(jack?98:tuck?405:kick?396:long?267:frog?249:326)*h],lean,-18*t)
 if(jack){
   const width=blend(w,481,ease(t))
   b.hip[2]=76+Math.sqrt(858**2-(width-94)**2)+78*sin(180*t)
   legs(b,s=>foot(s*width,0,78*sin(180*t),0,s*(6+t*13)))
 }else if(v===0)legs(b,s=>foot(s*w,0,0,0,s*(frog?21:8)))
 else {
   const [U,F,pitch,ab]=kick?[11,-130,-128,5]:tuck?[117,-3,-28,7]:long?[64,39,13,5]:frog?[-16,-26,-48,9]:star?[1,-3,-33,31]:[1,-4,-34,6]
   b.legs=both.map(s=>airLeg(b,s,blend(8,U,v),blend(-8,F,v),pitch*v,blend(Math.asin((w-94)/869)*180/Math.PI,ab,v)))
 }
 const arms=both.map(s=>{
   if(cross)return swing(b,s,rotate([-s*.055,.65,-.79],lean),rotate([-s,-.095,.42+.19*s],lean),rotate(Z,lean),-s)
   if(frog)return reachTo(b,s,add(add(b.hip,rotate([s*85,-67,687],lean)),Z,-5),rotate(X,lean),1,add(b.S(s),[s*405,127,99]),28)
   if(jack||star)return lateral(b,s,blend(10,jack?154:129,t))
   if(tuck)return swing(b,s,axis(blend(76,41,t),s*8),axis(blend(90,87,t),-s*22),X,1)
   return sagittal(b,s,blend(-63,kick?78:long?80:157,t),blend(-42,kick?92:long?95:172,t),12,2)
 })
 return draw(m,b,arms,t,{hands:!cross&&!frog,extra:{phase:jack?'jack':v?'air':'ground'}})
}
