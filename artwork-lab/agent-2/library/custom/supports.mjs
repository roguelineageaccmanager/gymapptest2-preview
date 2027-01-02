import {Model,add,sub,dot,unit,len,mul,cross,ortho,mix,X,Y,Z} from '../../../renderer/geometry.mjs'
import {figure} from './pose.mjs'
import {solveArm} from '../../../character/articulated.mjs'
import {cos,sin,blend} from '../../../library/athlete.mjs'
export const ids=[1,3,12,15,21,29,31,35,38,40,50,56,62,72,73,77,80,83,103,112,119,121,122]
export const references=n=>[([21,29,38,77,103,112,119,121,122].includes(n)?
  'https://www.technogym.com/en-AE/product/wellness-ball-training_A0001-FB.html':
  'https://www.technogym.com/en-GB/product/foam-roller_A0001110.html'),...(n===103?['https://na.physitrack.com/home-exercise-video/kneeling-exercise-ball-roll-out']:[])]
export const notes={
1:'Prone with the leg turned out over a lengthwise roller. The old picture cut off the supporting arm.',
3:'The setup follows the floor-seated guide and uses a handheld roller alongside the shin. The previous image shows a bench.',
12:'The outside of the upper arm contacts the roller while the pelvis rises.',
15:'The far foot stays planted as the support moves under the near calf.',
21:'Both elbows rest on the ball as the chest lowers. The kneeling shins stay grounded.',
29:'The lower shins start on the ball. The support rolls toward the hands during the knee tuck.',
31:'The foot moves across a short roller beneath the arch. Both feet are bare as specified in the guide.',
35:'The near thigh takes the roller contact. The other foot and both palms support the pose.',
38:'Setup and hold show the seated athlete reaching around the ball, with both feet planted.',
40:'The roller lies across the outside of the lower thigh, between knee and hip.',
50:'The raised arm exposes the rolling contact along the side of the upper back.',
56:'The arms cross the chest. The roller contacts the lower part of the back.',
62:'The old raised-arm floor drawing is replaced by the handheld roller described in the guide.',
72:'The lower leg rests across the roller at two positions below the knee.',
73:'The ankle crosses the opposite thigh above the knee while the hips shift over the roller.',
77:'Both feet stay above the ball on the lowering phase. The hands stay planted.',
80:'Prone forearm support with the roller moving from above the knee toward the hip.',
83:'A roller under the shoulder blades. The forearms stay crossed over the chest.',
103:'No written steps. The old pair and kneeling rollout reference support a kneeling forearm rollout.',
112:'The guide describes a plate at the head and lateral ball support. The previous overhead standing illustration depicts a different movement.',
119:'The ball supports the lumbar region. The forearms stay crossed through the crunch.',
121:'The upper back is supported on the ball through the hip lift. Both feet are flat.',
122:'The plate sits behind the neck and the feet brace on the floor. The old pair starts folded farther forward.'
}
const at=(m,center,size,label)=>m.detail={center,size,label}
const up=a=>[0,sin(a),cos(a)]
const foot=(s,y,x=160,z=0)=>({sole:[s*x,y,z],toe:[s*.1,1,0],pole:[s*(x+35),y+90,990]})
const palm=(x,y,z=20)=>({to:[x,y,z],pole:[x*1.35,y-264,215],open:true,fingers:Y,handNormal:Z})
const closeArms=(s,S)=>({upper:[s*.18,.95,.32],fore:[-s,.02,.1],open:true})
const folded=(s,S)=>({to:add(S,[-s*306,160,20+s*42]),pole:add(S,[s*10,215,-235]),open:true})
const fwd=s=>({upper:[s*.12,-1,.1],fore:[s*.06,-1,.16],open:true})
const sideRest=(s,S)=>({upper:[.57,.82,-.1],fore:[.25,-.87,-.33],open:true})
// Rounded ridges, hollow core and moulded end caps. Dimensions are illustrative.
function roller(m,c,r=75,w=388,a=X,handheld=false){
 const u=unit(a),p=x=>add(c,u,x),v=ortho(Math.abs(u[2])<.9?Z:Y,u),b=unit(cross(u,v))
 m.group='roller'
 const half=w*.5,profile=[[-half,r*.8],[-half+6,r*.96]]
 const count=handheld?7:11,step=(w-14)/count
 for(let i=0;i<count;i++){
   const k=-half+7+i*step
   profile.push([k,r*.95],[k+3,r],[k+step-3,r],[k+step,r*.95])
 }
 profile.push([half-4,.94*r],[half,.78*r])
 m.skin(profile.map(([x,h])=>[...p(x),h,h]),v,b,114,1,36,'roller')
 for(const s of [-1,1]){
   const pin=(x,y,k,t)=>m.rod(p(s*(half+x)),p(s*(half+y)),k,t)
   pin(-1,1,.75*r,177);pin(1,2,.61*r,66)
   if(handheld){pin(1,14,10,186);pin(11,134,15,85);pin(129,137,19,128)}
 }
}
function ball(m,c,r){
 m.group='ball'
 const rows=Array.from({length:53},(_,i)=>[...add(c,Z,r*sin(i*180/52-90)),r*cos(i*180/52-90),r*cos(i*180/52-90)])
 m.skin(rows,X,Y,168,1,64,'ball')
 for(let j=-4;j<=4;j++){
  const h=r*sin(j*14),radius=r*cos(j*14)
  const path=Array.from({length:65},(_,i)=>add(c,[cos(i*360/64)*radius,sin(i*360/64)*radius,h]))
  m.tube(path,2.4,129,Z,1,6,'seam')
 }
}
function disc(m,c,axis){
 m.group='plate'
 const p=d=>add(c,axis,d)
 m.rod(p(-13),p(13),133,78)
 m.rod(p(-14),p(14),112,130)
 m.rod(p(-17),p(17),45,80)
 m.rod(p(-18),p(18),22,154)
}
// Refit a roller or a ball to the supporting surface of the same mesh.
// For a sphere or cylinder resting on z=0, solve the tangent radius directly.
function supported(m,center,width,groups,label,{axis=X,ballSize=false,restrict=null}={}){
 let r=Infinity,q
 for(const o of m.meshes)if(groups.includes(o.group))for(const p of o.verts){
   if(p[2]<3||restrict&&!restrict(p))continue
   const d=sub(p,center),x=dot(d,axis)
   if(!ballSize&&Math.abs(x)>width/2-4)continue
   const rr=(dot(d,d)-(ballSize?0:x*x))/(2*p[2])
   if(rr<r){r=rr;q=p}
 }
 if(!q||!Number.isFinite(r))throw Error('Missing '+label)
 m.residual=r-m.target
 r=m.target
 const c=add(center,Z,r)
 if(ballSize)ball(m,c,r);else roller(m,c,r,width,axis)
 m.radius=r
 at(m,q,ballSize?850:520,label)
}
function handle(S,s,to,rail,pole){
 const a=solveArm(S,s,{hand:to,rail,pole,wristLimit:27})
 return {upper:sub(a.elbow,S),fore:sub(a.wrist,a.elbow),rail,fingers:a.direction}
}
function bareFeet(m,p,rollerY){
 // Foot-SMR requires bare feet. Replace just the shoe meshes on this local pose.
 const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
 const omit=new Set(soles.flatMap(o=>[o,m.meshes[m.meshes.indexOf(o)-1]]))
 m.meshes=m.meshes.filter(o=>!omit.has(o))
 m.lines=m.lines.filter(o=>!(o.group==='shin'&&o.width===6))
 for(const {s,sole} of p.legs){
   m.group='foot'
   const pt=(x,y,z)=>add(sole,[s*x,y,z])
   const list=m.meshes.length
   // Distinct heel, arch and metatarsal pad.
   m.skin([[-57,35,10,12],[-49,34,25,26],[-27,34,34,34],[1,40,37,40],[29,43,35,39],[62,38,34,29],[88,33,37,26],[114,26,43,24],[139,22,47,22],[153,21,45,19],[161,20,37,14]].map(([y,z,w,h])=>[...pt(0,y,z),w,h]),X,Z,255,.86,32)
   for(let j=0;j<5;j++){
     const x=-33+j*18,r=[12,10,9,8,7.5][j],end=203-[0,1,7,15,23][j]
     m.skin([[141,.72],[157,1],[end-8,1],[end-2,.78],[end,.3]].map(([y,k])=>[...pt(x,y,r+1),r*k,r*k]),X,Z,255,.9,16)
   }
   if(s>0){
     const foot=m.meshes.slice(list)
     // Set the lower surface against the 88 mm roller. The ankle stays connected.
     const down=Math.min(...foot.flatMap(o=>o.verts).map(v=>{
       const y=v[1]-rollerY
       return Math.abs(y)>44?Infinity:v[2]-44-Math.sqrt(44**2-y*y)
     }))
     for(const o of foot)for(const v of o.verts)v[2]-=down*Math.max(0,Math.min(1,(sole[2]+66-v[2])/45))
     m.footContact=Math.min(...foot.flatMap(o=>o.verts).map(v=>Math.hypot(v[1]-rollerY,v[2]-44)-44))
   }
 }
}
function upright(n,t,m,k){
 if(n===62){
   const h=938,z=h+686-82*t,y=-38-47*t
   const p=figure(m,{hip:[0,0,h],up:Z,head:12,legs:s=>foot(s,0,133),arms:s=>({to:[s*302,y,z],pole:[s*465,222,z+140],rail:X,palm:1})})
   const v=m.meshes.filter(o=>o.group==='body').flatMap(o=>o.verts)
   const R=29,cy=Math.min(...v.filter(p=>Math.abs(p[2]-z)<R).map(p=>p[1]-Math.sqrt(R*R-(p[2]-z)**2)))
   const shift=cy-y
   if(Math.abs(shift)>.01){
     m.meshes=[];m.lines=[];m.poses=[];m.warnings=[]
     figure(m,{hip:[0,0,h],up:Z,head:12,legs:s=>foot(s,0,133),arms:(s,S)=>handle(S,s,[s*302,cy,z],X,[s*465,222,z+140])})
   }
   roller(m,[0,cy,z],R,420,X,true);at(m,[0,cy,z],695,'Roller contact')
 }else if(n===31){
   const y=380+95*t
   const pose=figure(m,{hip:[0,0,542],up:up(4+7*t),legs:s=>foot(s,s>0?y:358,183,s>0?88:0),arms:(s,S,l)=>({to:add(l[s>0?1:0].knee,[0,-77,73]),pole:add(S,[s*155,-180,-220]),fingers:Y,open:true,handNormal:Z})})
   m.group='seat'
   m.block([0,5,392],[480,377,86],85,33)
   for(let x of [-192,192])for(let y of [-139,139]){
     m.rod([x,y,4],[x,y,363],20,147);m.rod([x,y,0],[x,y,24],24,76)
   }
   const c=[183,510,44]
   bareFeet(m,pose,c[1]);roller(m,c,44,208)
   at(m,c,410,'Arch support')
 }else if(n===3){
   // Place the handheld roller along the outer face of the foreground shin.
   const hip=[0,0,128]
   const f=new Model(),test=figure(f,{hip,legs:s=>foot(s,s>0?535:460,170),arms:fwd})
   const {ankle,knee}=test.legs[1],v=unit(sub(knee,ankle)),c=add(mix(knee,ankle,.23+.48*t),X,75)
   const a=unit(cross(X,v)),center=add(c,Z,5)
   // External tangency to the shin in the plane normal to the roller shaft.
   const offsets=test=>test.verts.flatMap(p=>{
     const d=sub(p,center),depth=dot(d,unit(cross(a,X))),along=dot(d,a)
     return Math.abs(depth)<32&&Math.abs(along)<102?[p[0]+Math.sqrt(32**2-depth**2)]:[]
   })
   center[0]=Math.max(...f.meshes.filter(o=>o.group==='shin').flatMap(offsets))
   figure(m,{hip,up:up(28+17*t),legs:s=>foot(s,s>0?535:460,170),arms:(s,S)=>handle(S,s,add(center,a,s*166),a,add(S,[s*260,110,-370]))})
   roller(m,center,32,204,a,true);at(m,center,570,'Shin roller')
 }else if(n===73){
   const hip=[-50+80*t,0,264+k]
   const f=figure(m,{hip,up:unit([.1*t,-1.62,1]),legs:s=>s<0?foot(s,542,161):{sole:[-235,412,534],normal:unit([1,0,.1]),toe:[0,1,.32],pole:[530,200,689]},
     arms:(s,S)=>palm(S[0]+s*95,S[1]+116)})
   supported(m,[0,5,0],450,['shorts'],'Hip support')
 }else{
   const calf=n===15
   const hip=[0,0,(calf?159+46*t:209+39*t)+k],pitch=calf?4:8
   const p=figure(m,{hip,up:up(-49-8*t),legs:s=>s<0?foot(s,510,252):{thigh:[.07,1,.16],shin:[.07,1,calf?-.20:-.38],normal:[0,-1,.1],toe:Z},
     arms:(s,S)=>palm(s*272,S[1]+58)})
   const {knee,ankle,hip:h}=p.legs[1]
   const q=calf?mix(knee,ankle,.25+.43*t):mix(h,knee,.37+.39*t)
   supported(m,[150,q[1],0],370,calf?['shin']:['shorts','leg'],calf?'Calf contact':'Thigh contact')
 }
}
function forearm(s,S,lateral){
 const z=51-S[2],d=Math.sqrt(Math.max(0,322**2-z*z))
 return {upper:lateral?[d*.5,-d*.8660254,z]:[s*.3*d,.953939*d,z],fore:lateral?[1,-.035,-.068]:[-s*.075,1,-.068],fingers:lateral?X:Y,handNormal:Z,open:true}
}
function roll(n,t,m,k){
 if(n===1||n===80){
   const inner=n===1
   const hip=[0,0,234+k],lean=up(80)
   const f=figure(m,{hip,up:lean,head:-21,legs:s=>s<0?{thigh:[-.11,-1,-.18],shin:[-.08,-1,-.06],normal:Z,toe:[0,-1,0]}:inner?
     {thigh:[1,.11,-.03],shin:[.11,-1,-.24],toe:[.3,-1,0],normal:Z}:
     {thigh:[.18,-1,-.02],shin:[.13,-1,-.24],normal:Z,toe:[.16,-1,0]},
     arms:(s,S)=>forearm(s,S,false)})
   const q=mix(f.legs[1].hip,f.legs[1].knee,inner?.42+.28*t:.76-.39*t)
   supported(m,[q[0],q[1],0],360,['shorts','leg'],'Thigh support',{axis:inner?Y:X})
 }else if([12,40,72].includes(n)){
   const upper=n===12,distal=n===72
   const hip=[0,0,(upper?291:distal?358:321)+k],rise=upper?.24-.20*t:distal?.018:.028
   const f=figure(m,{hip,up:[0,-1,rise],right:[0,0,-1],
     legs:s=>s<0?{sole:[294,470,0],toe:X,pole:[536,221,482]}:
       {thigh:[0,1,upper?-.11:distal?-.09:.01],shin:[.03,1,upper?-.05:distal?-.13:-.27],normal:[0,-1,.12],toe:X},
     arms:(s,S)=>s<0?{...palm(121,-485),pole:[380,-138,338]}:upper?
       {upper:[.1,-1,.08],fore:[.5,-1,.22],open:true}:
       forearm(s,S,true)})
   const low=f.legs[1],a=f.arms[1],q=upper?mix(a.S,a.elbow,.29+.47*t):distal?mix(low.knee,low.ankle,.26+.49*t):mix(low.hip,low.knee,.34+.43*t)
   supported(m,[0,q[1],0],388,upper?['arm']:distal?['shin']:['shorts','leg'],upper?'Arm support':distal?'Shin contact':'Outer thigh')
 }else{
   const low=n===56,lat=n===50
   const tilt=low?.32-.11*t:.09-.07*t,hood=lat?.27:0
   const hip=[0,0,(low?198:212)+k]
   const f=figure(m,{hip,up:[0,-1,tilt],right:[1,0,-hood],head:22,
     legs:s=>foot(s,450+50*t,195),arms:(s,S)=>lat&&s===1?{upper:[.56,-1,.1],fore:[.26,-1,-.13],open:true}:
         {to:add(S,[-s*296,68+s*38,178]),pole:add(S,[s*116,335,119]),open:true}})
   const q=low?-165-87*t:lat?-492+137*t:-322-138*t
   supported(m,[lat?105:0,q,0],480,['body'],lat?'Side support':low?'Lumbar support':'Upper back')
 }
}
function stability(n,t,m,k){
 if(n===29||n===77){
   const pull=n===29,z=pull?599:582-290*t,hip=[0,0,(pull?z+69*t:z+119*t)+k]
   const offset=pull?-90*t-k:-128*t-k
   const a=pull?t*78:0
   const p=figure(m,{hip,up:[0,1,offset/548],head:-18,legs:s=>pull?
     {thigh:[0,-cos(a),-sin(a)],shin:[0,-cos(a*.78),sin(a*.78)],normal:[0,1,.04],toe:[0,0,-1]}:
     {thigh:[0,-1, .088+.19*t],shin:[0,-1,.097+.19*t],normal:[0,1,.05],toe:[0,.05,-1]},
     arms:(s,S)=>({...palm(s*(pull?223:343),537),pole:[s*537,228,324]})})
   const q=p.legs[1].ankle
   const y=pull?q[1]+116-215*t:q[1]-20
   supported(m,[0,y,0],0,['shin','leg'],'Ball contact',{ballSize:true})
 }else if(n===21||n===103){
   const chest=n===21
   // Knees and dorsal ankles stay down as the front support travels.
   const a=chest?-12+7*t:17+36*t
   const h=[0,434*sin(a),58+434*cos(a)]
   const pitch=chest?55+23*t:38+24*t-k/10
   const p=figure(m,{hip:h,up:up(pitch),head:-17,
     legs:s=>({thigh:[0,-sin(a),-cos(a)],shin:[0,-1,.054],normal:Z,toe:[0,-1,0]}),
     arms:(s,S)=>chest?
       {upper:[-s*68,Math.sqrt(Math.max(100,322**2-68**2-(530+k-S[2])**2)),530+k-S[2]],fore:[-s*.26,.4,1],open:true}:
       {upper:[-s*.18,Math.max(-.35,.12+1.6*t),-1],fore:[-s*.09,1,-.14+.26*t],open:true}})
   const q=mix(p.arms[1].elbow,p.arms[1].wrist,chest?.02:.6-.29*t)
   supported(m,[0,q[1],0],0,['arm','hand','body'],chest?'Elbow support':'Forearm support',{ballSize:true})
 }else if(n===38){
   const h=[0,0,169-47*t],b=[0,520+k,296]
   const p=figure(m,{hip:h,up:up(25+3*t),head:18,
    legs:s=>({sole:[s*388,407,0],pole:[s*768,151,691],toe:[s*.4,1,0]}),
    arms:(s,S)=>({to:[s*(260-67*t),711,382],pole:[s*565,504,465],open:true,handNormal:[s,.7,.2],fingers:[-s,.5,0]})})
   supported(m,[0,b[1],0],0,['arm','hand','body','leg','shorts'],'Ball hold',{ballSize:true})
 }else if(n===112){
   // Right shoulder up. The crossed feet act as the second support.
   const a=-11+34*t,h=[0,0,646+k]
   const z=up(90-a),right=[0,-sin(a),cos(a)]
   const c=add(add(h,z,771),right,94)
   const f=figure(m,{hip:h,up:z,right,legs:s=>({sole:[s*85,-432+65*s,0],toe:[-1,0,0],pole:[-240,-252,275]}),
     arms:(s,S)=>s>0?{to:add(c,right,45),pole:[-285,640,1035],open:true,handNormal:right,fingers:z}:
       {to:add(h,[-234,311,110]),pole:add(S,[-478,-138,202]),open:true}})
   disc(m,c,right)
   supported(m,[0,172,0],0,['body','shorts','arm'],'Side support',{ballSize:true})
 }else if(n===122){
   const a=3+22*t,h=[0,0,668+k],z=up(90-a),back=[0,-sin(a),cos(a)]
   const c=add(add(h,z,479),back,137)
   const f=figure(m,{hip:h,up:z,head:-13,legs:s=>({sole:[s*183,-724,205],normal:Y,toe:[0,0,-1],pole:[s*209,-302,170]}),
    arms:(s,S)=>({to:add(add(c,X,s*111),back,27),pole:add(S,[s*377,-196,85]),open:true,handNormal:back,fingers:[-s,.05,0]})})
   disc(m,c,back)
   supported(m,[0,85,0],0,['body','shorts','leg'],'Hip support',{ballSize:true})
 }else{
   const bridge=n===121
   const a=bridge?29-29*t:-7+38*t
   const h=[0,0,(bridge?407+248*t:605)+k]
   const p=figure(m,{hip:h,up:up(a-90),head:bridge?12:19,
     legs:s=>foot(s,bridge?441:570,162),arms:(s,S)=>({to:add(S,[-s*277,78+s*37,183]),pole:add(S,[s*117,311,96]),open:true})})
   supported(m,[0,bridge?-434:-158,0],0,['body','shorts'],bridge?'Upper back':'Lumbar support',{ballSize:true})
 }
}
// Support offsets from vertex tangencies at five phases. They keep each implement a fixed size.
const targets={1:74,12:72,15:76,21:257,29:235,35:78,38:255,40:74,50:73,56:81,72:78,73:72,77:232,80:75,83:72,103:252,112:229,119:262,121:259,122:218}
const offsets={
 "1": [
  5.883,
  -2.14,
  -5.164,
  -7.577,
  -10.681
 ],
 "12": [
  -26.827,
  -11.366,
  14.066,
  36.362,
  55.545
 ],
 "15": [
  23.618,
  21.586,
  11.624,
  -0.929,
  -14.695
 ],
 "21": [
  -8.396,
  -8.237,
  -8.109,
  -8.123,
  -7.963
 ],
 "29": [
  -1.634,
  48.703,
  76.216,
  74.105,
  40.338
 ],
 "35": [
  19.196,
  -0.848,
  -26.268,
  -48.352,
  -71.129
 ],
 "38": [
  -67.379,
  -54.974,
  -42.558,
  -29.736,
  -16.891
 ],
 "40": [
  8.433,
  4.278,
  -6.867,
  -12.788,
  -19.847
 ],
 "50": [
  14.262,
  24.05,
  31.365,
  36.238,
  39.237
 ],
 "56": [
  0,
  -4.747,
  -6.222,
  -3.782,
  0.785
 ],
 "72": [
  -3.503,
  1.89,
  0.718,
  0.414,
  1.637
 ],
 "73": [
  -0.506,
  -0.509,
  -0.518,
  -0.533,
  -0.553
 ],
 "77": [
  -4.05,
  -1.798,
  1.216,
  5.213,
  10.383
 ],
 "80": [
  -11.01,
  -5.02,
  0,
  8.033,
  15.08
 ],
 "83": [
  1.096,
  10.18,
  19.212,
  27.765,
  36.916
 ],
 "103": [
  -92.01,
  -61.457,
  -31.258,
  21.994,
  98.312
 ],
 "112": [
  11.468,
  -42.519,
  -35.131,
  -30.083,
  -27.535
 ],
 "119": [
  32.391,
  19.079,
  4.993,
  1.791,
  0
 ],
 "121": [
  20.064,
  5.785,
  -6.664,
  -17.03,
  -23.705
 ],
 "122": [
  -81.714,
  -81.714,
  -81.714,
  -81.714,
  -81.714
 ]
}
export function scene(n,t,k){
 if(k===undefined){
   const series=offsets[n],i=Math.min(3,Math.floor(t*4))
   k=series?blend(series[i],series[i+1],4*t-i):0
 }
 const m=new Model();m.target=targets[n]
 if([3,15,31,35,62,73].includes(n))upright(n,t,m,k)
 else if([1,12,40,50,56,72,80,83].includes(n))roll(n,t,m,k)
 else stability(n,t,m,k)
 if([1,80,40].includes(n))m.detail.groups=['shorts','leg','roller','shin']
 if([12,21,103,38].includes(n))m.detail.groups=['arm','hand','roller','ball']
 if([15,31,72,29,77].includes(n))m.detail.groups=['leg','shin','roller','ball']
 if([35,73].includes(n))m.detail.groups=['shorts','leg','roller']
 if([50,56,83,112,119,121,122].includes(n))m.detail.groups=['body','shorts','ball','roller']
 if(n===12){
   for(const set of [m.meshes,m.lines]){
     let second=false
     for(const o of set){
       if(o.group==='hand')second=true
       if(o.group==='arm'&&!second)o.group='support-arm'
     }
   }
   m.detail.groups=['arm','roller']
 }
 if(n===31){m.detail.groups=['foot','roller','shin'];m.detail.size=492}
 if(n===62||n===3)m.detail.groups=['hand','roller',n===3?'shin':'body']
 return m
}
