import {Model,add,sub,mul,unit,mix,ortho,cross,dot,len,X,Y,Z,rad,spline} from '../../../renderer/geometry.mjs'
import {figure} from './pose.mjs'

// Queue numbers only index the private review. IDs live in the source assignment.
export const notes={
 2:'The assistant faces the raised legs, one hand at each ankle, as the feet move farther apart. The near shoe partially obscures that hand.',
 10:'The kneeling assistant holds both elbows while the athlete keeps both hands behind the head.',
 22:'Floor seat with fingertips behind the skull. Elbows point forward as the chin drops.',
 26:'The right foot crosses the straight left leg. The left arm braces the raised knee during the right turn.',
 27:'The ball bears the abdomen as both hands walk forward and both legs lift.',
 32:'Butterfly seat. The elbows descend toward the inner thighs with the hands behind the head.',
 34:'The raised leg starts vertical. Two belt ends load the forefoot while the other heel stays down.',
 43:'The belted leg opens to the side. The same-side hand guides the belt.',
 44:'The prone athlete draws a belt over the shoulder and lifts the bent knee off the floor.',
 45:'The straight left leg crosses above the right. The belt draws the toes back.',
 48:'Both palms stay flat with the fingers pointing toward the knees as the hips move back.',
 49:'The forward foot and trailing shin stay planted as the pelvis shifts into the lunge.',
 52:'Both hands support the raised thigh as the knee opens. The other foot stays flat.',
 55:'Both hands hold the heels as the kneeling athlete lifts the hips and tips the head back.',
 57:'A kneeling assistant supports the ankle and lower calf as the straight leg rises toward the head. The sole partly covers the far hand at this angle.',
 65:'The bent lower leg stabilizes the side position as the upper hand holds the foot behind the hip.',
 66:'The near leg hangs off the side of the padded bench. The hand holds the instep below the hip.',
 68:'The assistant supports the wrist and the back of the upper arm, below the elbow.',
 70:'The assistant braces the elbow itself and guides the wrist down behind the shoulder.',
 71:'With the heel clear, the medial end of the belt draws the inner edge of the foot toward the athlete.',
 74:'With the heel clear, the lateral belt end draws the outer edge of the foot toward the athlete.',
 75:'A kneeling assistant tracks the heel through the resisted knee curl.',
 78:'The ball rolls under the pelvis until the hips are highest. Both hands and feet brace the floor.',
 79:'The athlete lies on one side and takes both ends of a belt over the shoulder to draw in the top foot.',
 84:'The front heel stays down between the hands while the hips rise and the front knee opens.',
 87:'The standing assistant draws both wrists upward behind the seated athlete, palms facing inward.',
 88:'The bent leg stabilizes the seat. Both hands draw a band around the extended forefoot.',
 89:'The folded left foot rests against the right thigh as both hands reach toward the right ankle.',
 90:'The standing assistant draws both outstretched wrists back at shoulder height, palms down.',
 91:'One ankle crosses the opposite knee. The standing assistant maintains both shoulder contacts.',
 92:'Both legs stay extended as the standing assistant guides the shoulders forward.',
 93:'Both legs stay long. The belt draws the right toes back as the torso inclines.',
 95:'The soles meet. One hand braces the floor while the opposite elbow rises above the head.',
 97:'The upper hand cups the back of the bent knee and draws it toward the shoulder.',
 99:'The lower knee braces in front. The top leg reaches behind as the lower hand draws the upper wrist overhead.',
 104:'The forward heel anchors the straight leg as the other knee bends and the belt lifts the toes.',
 106:'Wide seated V with both hands traveling forward along the floor between the legs.',
 109:'The hands hook underneath as the chest folds forward. The thighs obscure most of the fingers at the approved angles.',
 116:'The two views show the low lunge and the straight lead leg with toes lifted. The elbow-to-instep step is modeled at the midpoint.'
}
export const ids=Object.keys(notes).map(Number)
const sin=a=>Math.sin(rad*a),cos=a=>Math.cos(rad*a)
const neg=a=>mul(a,-1),back=neg(Y),down=neg(Z)
const pitch=a=>[0,sin(a),cos(a)],forward=a=>[0,cos(a),sin(a)]
const spread=(a,s)=>[s*sin(a),cos(a),0]
const foot=(ankle,pole,normal=Z,toe=Y)=>({sole:add(ankle,normal,-76),pole,normal,toe})
const flat=(x,y,pole=[x,y+300,500],turn=0)=>({sole:[x,y,0],toe:spread(turn,1),normal:Z,pole})
const straight=(s,z=105,az=0,heel=70,flex=0,twist=0)=>{
 const y=spread(az,s),dir=add(mul(y,Math.sqrt(869**2-(heel-z)**2)),Z,heel-z)
 const toe=add(mul(Z,cos(flex)),y,-sin(flex)),N=add(mul(y,-cos(flex)),Z,-sin(flex))
 const normal=add(mul(N,cos(twist)),cross(toe,N),sin(twist))
 return {thigh:dir,shin:dir,normal,toe}
}
const bent=(s,y=446)=>flat(153*s,y,[185*s,y*.6,650],8*s)
const butterfly=s=>foot([s*76,285,70],[s*700,116,76],[-s,0,0],Y)
const open=(to,pole,fingers,handNormal)=>({to,pole,open:true,fingers,handNormal})
const floor=(x,y,s,fingers=Y,elbowY=y-330)=>open([x,y,20],[x+s*163,elbowY,159],fingers,Z)
const rest=(s,y=280)=>floor(s*259,y,s)
const sideArm=s=>floor(s*355,-8,s)
const focus=(m,center,label,size=495)=>m.detail={center,label,size}
const assistant=(m,spec)=>{
 const a=m.pose,b=figure(m,spec)
 m.pose=a
 return b
}
const at=(l,length=146,height=0,side=0)=>add(add(add(l.sole,l.toe,length),l.normal,height),unit(cross(l.toe,l.normal)),side)
const belt=(m,l,arms,length=146,offset=0)=>{
 const ends=arms.map(a=>a.hand).sort((a,b)=>dot(sub(a,b),cross(l.toe,l.normal)))
 const branch=s=>ends[s===-1?0:ends.length-1]
 m.group='link'
 for(const s of [-1,1]){
  const h=branch(s),k=at(l,length,18,s*62),v=unit(sub(h,k))
  // Lay the webbing outside the upper and around the two edges of the sole.
  const path=[at(l,length,-4,0),at(l,length,-4,s*49),at(l,length,1,s*59),k,add(k,v,33)]
  if(offset)path.push(add(mix(h,k,.52),X,offset))
  path.push(h,add(h,v,78))
  m.tube(path,[17,5],74,l.toe,.47,16,'stretch-belt')
 }
}
const hipSeat=[0,0,105]
const seated=(m,lean,legs,arms,head=0)=>figure(m,{hip:hipSeat,up:pitch(lean),legs,arms,head})
const nape=(s,ang=0,elbow=[410*s,60,780])=>{
 const hand=add(add([s*45,0,105],pitch(ang),762),forward(-ang),-107)
 return open(hand,elbow,[-s*.95,.05,.22],neg(forward(-ang)))
}
const sitLong=s=>straight(s,105,4)
const behind=(m,y,lean,z,arms)=>assistant(m,{hip:[0,y,z],up:pitch(lean),head:13,legs:s=>bent(s,y+40),arms})
const kneel=(m,y,lean,arms,dir=1)=>assistant(m,{hip:[0,y,491],up:pitch(dir*lean),right:mul(X,dir),head:15,
 legs:s=>({thigh:down,shin:mul(Y,-dir),normal:down,toe:mul(Y,-dir)}),arms})
function seatedPartner(m,n,t){
 if(n===10||n===68||n===70){
  const high=n!==10
  const p=seated(m,0,sitLong,s=>{
   if(!high)return nape(s,0,[s*520,-12-196*t,875])
   if(s===-1)return open([-153,333,155],[-366,152,352],Y,Z)
   // Bend the working forearm down the back, clearing the ear.
   return {upper:[.1,-.02-(n===68?.24:.08)*t,1],fore:[-.4,-.54+(n===70?.27:.1)*t,-1],open:true,handNormal:back}
  })
  const a=p.arms[1],contact=n===68?mix(a.S,a.elbow,.60):a.elbow
  kneel(m,-517,12,s=>{
   const target=high?s===1?contact:a.wrist:p.arms[s===1?1:0].elbow
   return open(add(target,[s*24,high&&s<0?-28:-46,0]),[s*515,-326,800],Y,[s,-.28,0])
  })
  focus(m,high?mix(contact,a.wrist,.49):contact,high?(n===68?'Triceps and wrist':'Elbow and wrist'):'Elbow support',538)
  return
 }
 const armsBack=n===87||n===90
 const l=n===92?20+24*t:n===91?10+19*t:0
 const p=seated(m,l,s=>n===92?sitLong(s):n===91&&s===1?foot([-161,289,519],[565,421,454],X,[0,.78,-.63]):bent(s,555),
 (s,S,legs)=>{
  if(armsBack){
   const a=n===87?-29+25*t:19+18*t
   const dir=n===87?[s*.13,-cos(a),sin(a)]:[s*cos(a),-sin(a),-.02]
   return {upper:dir,fore:dir,open:true,handNormal:n===87?[s,0,0]:Z}
  }
  if(n===91)return open(add(legs[s===1?1:0].knee,[s*62,73,4]),[s*462,48,326],Y,[s,0,.4])
  return open([s*171,434+180*t,147],[s*373,219,264],Y,Z)
 })
 const f=n===87?66-10*t:n===90?74:62+9*t
 const y=n===87?-1045:n===90?-737:-489
 const h=n===87?746:n===90?664:881
 behind(m,y,f,h,s=>{
  const a=p.arms[s===1?1:0],pos=armsBack?a.wrist:a.S
  return open(add(pos,[armsBack?s*8:s*54,armsBack?-23:-36,armsBack?34:46]),[s*(n===90?551:340),y+276,728],Y,Z)
 })
 focus(m,armsBack?p.arms[1].wrist:p.arms[1].S,armsBack?'Wrist support':'Shoulder brace',441)
}
function sitting(m,n,t){
 let p
 if(n===22||n===32){
  const l=n===32?66*t:0,h=(n===32?46:38)*t
  p=seated(m,l,n===32?s=>foot([s*76,454,71],[s*700,412,204],[-s,0,0],Y):sitLong,s=>{
   const hand=add(add(add(hipSeat,pitch(l),579),pitch(l+h),186),forward(-l-h),-105)
   return open(add(hand,X,46*s),add(add(hipSeat,pitch(l),610),[s*(n===22?205:385-112*t),n===22?454:69-190*t,-178-486*t]),[-s,0,0],neg(forward(-l-h)))
  },h)
  focus(m,mix(p.arms[0].hand,p.arms[1].hand,.5),'Hands behind head',580)
 }else if(n===26){
  const d=9+22*t
  p=figure(m,{hip:hipSeat,right:[cos(d),-sin(d),0],up:[.11,-.14,1],
   legs:s=>s===1?flat(-228,380,[86,431,700],-7):{thigh:[-.04,1,-.05],shin:[-.04,1,-.05],normal:back,toe:Z},
   arms:(s,S,L)=>s===1?open([275,-195,106],[441,-338,321],[.3,-.4,-1],X):open(add(L[1].knee,[-55,58,0]),[-191,380,541],down,neg(X))})
  focus(m,p.legs[1].knee,'Arm against raised knee',595)
 }else if(n===95){
  const d=19+16*t
  p=figure(m,{hip:[0,0,130],up:[sin(d),0,cos(d)],legs:butterfly,
   arms:s=>s===1?floor(492+158*t,41,1,X):open([sin(d)*793-47,-105,130+cos(d)*793],[156*t-139,-109,1300],X,back)})
  focus(m,p.arms[0].hand,'Hand behind head',560)
 }else if(n===89){
  p=seated(m,24+30*t,s=>s===1?straight(s):foot([-32,297,68],[-769,72,98],neg(X),Y),
   s=>open([104+s*62,536+t*305,131],[s*373,320,215],Y,[s,0,.64]),12*t)
  focus(m,p.legs[1].ankle,'Reach to ankle')
 }else if(n===106){
  p=seated(m,28+30*t,s=>straight(s,105,47),
   s=>floor(159*s,375+410*t,s),9*t)
  focus(m,p.arms[1].hand,'Palms between legs',554)
 }else if(n===109){
  p=seated(m,58+14*t,s=>straight(s,105,-2,89),
   s=>open([s*83,378,27],[s*309,321,100],[-s,0,0],down),18)
  focus(m,[0,370,125],'Under-thigh hold',656)
 }
}
function seatedBelt(m,n,t){
 const invert=n===71||n===74,sign=n===71?-1:1
 const p=seated(m,n===93?10+14*t:n===88?2:6,s=>
  s===1?straight(s,105,3,invert?172:72,invert?5:3+15*t,invert?-sign*23*t:0):n===88?bent(s):straight(s,105,10),
  s=>({to:[133+s*118,383-(invert?(sign===s?145:16):84)*t,344+(s+1)*20],
    pole:[s*396,16,284],rail:X}),10)
 belt(m,p.legs[1],p.arms)
 focus(m,at(p.legs[1],98),'Forefoot and belt',432)
}
export function scene(n,t){
 const m=new Model()
 if([10,68,70,87,90,91,92].includes(n))seatedPartner(m,n,t)
 else if([22,26,32,89,95,106,109].includes(n))sitting(m,n,t)
 else if([71,74,88,93].includes(n))seatedBelt(m,n,t)
 else if([2,34,43,45,52,57,66].includes(n))supine(m,n,t)
 else if([44,75].includes(n))prone(m,n,t)
 else if([65,79,97,99].includes(n))side(m,n,t)
 else if([27,78].includes(n))ball(m,n,t)
 else if([48,49,55].includes(n))kneeling(m,n,t)
 else if([84,104,116].includes(n))stride(m,n,t)
 else throw Error('Unexpected mobility exercise '+n)
 if([26,44,52,57,65,66,75,84,89,91,92,104,106,109,116].includes(n))m.detail.groups=['arm','hand','leg','shin','link','support']
 if(n===104)m.detail.groups=['shin','link','leg']
 if(n===48)m.detail.size=336
 if(n===44)m.detail.center=at(m.pose.legs[1],113)
 if(n===2)m.detail.center=mix(m.pose.legs[1].ankle,m.pose.legs[1].knee,.2)
 return m
}

const longArm=(s,front=1)=>({upper:[s*.3,front,.015],fore:[s*.05,front,-.29],open:true,handNormal:Z})
const raised=(a,b=a,splay=0)=>{
 const shin=[sin(splay),cos(splay)*cos(b),cos(splay)*sin(b)]
 return {thigh:[sin(splay),cos(splay)*cos(a),cos(splay)*sin(a)],shin,normal:neg(shin),toe:forward(b+90)}
}
function partnerBeside(m,y,lean,arms){
 assistant(m,{hip:[-488,y,491],right:back,up:[sin(lean),0,cos(lean)],head:17,
  legs:()=>({thigh:down,shin:neg(X),normal:down,toe:neg(X)}),arms})
}
function pad(m){
 m.group='support'
 m.block([0,-164,410],[297,1580,62],93,23,.22)
 m.block([0,-164,354],[86,1490,53],150)
 for(const y of [-775,435]){
  m.block([0,y,182],[74,71,324],154)
  m.block([0,y,36],[521,81,62],158)
  m.block([0,y,315],[195,119,20],100)
  for(const s of [-1,1]){
   m.block([243*s,y,35],[60,96,70],66)
   m.rod([36*s,y,257],[42*s,y,257],12,60)
  }
 }
}
function supine(m,n,t){
 const bench=n===66,z=bench?563:122
 if(bench)pad(m)
 const p=figure(m,{hip:[0,0,z],up:back,
  legs:s=>{
   if(n===2)return raised(69,69,s*(32+9*t))
   if(n===52&&s===-1)return flat(-162,567,[-175,410,522])
   if(bench)return s===1?foot([262,-160-64*t,235+30*t],[382,589,207],Y,down):straight(s,z,0,z-43)
   if(s===(n===45||n===57?1:-1))return straight(s,z,4)
   if(n===43)return raised(89,89,51+16*t)
   if(n===45)return raised(95,95,37+23*t)
   if(n===52)return raised(100+7*t,47+60*t)
   if(n===57)return raised(70+30*t)
   return raised(90+13*t)
  },
  arms:(s,S,L)=>{
   if(bench)return s===1?open(at(L[1],56,99,4),[462,-480,215],down,Y):longArm(-1)
   if(n===52)return open(add(mix(L[1].hip,L[1].knee,.71),[s*69,11,0]),[s*302,-168,233],[0,.32,1],[s,0,0])
   if(n===34)return {to:[95+s*116,-274-100*t,547],pole:[s*319,-472,219]}
   if(n===43||n===45)return s===1?{to:[588,-137-93*t,324],pole:[524,-510,184]}:longArm(s)
   return longArm(s)
  }})
 const l=p.legs[n===45||n===57?0:1]
 if(n===2){
  kneel(m,697,18,s=>{
   const leg=p.legs[s===1?0:1],a=mix(leg.ankle,leg.knee,.105)
   return open(add(a,[s*23,-34,19]),[s*-530,405,835],[-s,0,-.28],Y)
  },-1)
  focus(m,l.ankle,'Ankle support')
 }else if(n===57){
  partnerBeside(m,47-234*t,16,s=>open(add(mix(l.ankle,l.knee,s===1?0:.32),[-26,-s*36,0]),[-350,-242*t-s*351,721],X,[0,-s,0]))
  focus(m,l.ankle,'Ankle and calf',555)
 }else if(n===52)focus(m,l.knee,'Thigh support',569)
 else if(bench)focus(m,p.arms[1].hand,'Instep hold',541)
 else {
  belt(m,l,n===34?p.arms:[p.arms[1]])
  focus(m,at(l),'Belt on forefoot')
 }
}
function prone(m,n,t){
 const roll=n===75
 const p=figure(m,{hip:[0,0,121],up:Y,head:-11,
  legs:s=>{
   if(s===(roll?1:-1))return {thigh:[s*.09,-1,-.068],shin:[0,-1,-.068],normal:down,toe:back}
   const d=roll?72*t:104+17*t
   return {thigh:[s*.06,-1,roll?-.138:-.08+.31*t],shin:[0,-cos(d),sin(d)],normal:forward(-90-d),toe:forward(180-d)}
  },
  arms:s=>roll?floor(s*164,869,s,Y,540):
   {to:[s*136+71,583+166*t,339],pole:[s*513,808,262],rail:X}})
 if(roll){
  const l=p.legs[0]
  partnerBeside(m,-710+128*t,75-3*t,s=>{
   if(s===1)return open(at(l,-29,-16),[-530,-1051,344],X,neg(l.normal))
   return open(add(p.legs[0].knee,[-27,101,90]),[-297,-261,438],X,Z)
  })
  focus(m,l.ankle,'Heel resistance',471)
 }else{
  belt(m,p.legs[1],p.arms,112)
  focus(m,p.legs[1].ankle,'Belt and bent knee')
 }
}

function side(m,n,t){
 const r=n===99?-1:1,top=-r
 const p=figure(m,{hip:[0,0,191],up:[0,-1,.144],right:[0,0,-r],
  legs:s=>{
   if(s!==top)return {thigh:[r,.31,-.024],shin:[-.32*r,1,-.025],normal:[.32*r,-1,0],toe:[r,.32,0]}
   if(n===97)return {thigh:[1,.11-.81*t,.72],shin:[.71,1,.28+.37*t],normal:[-.71,-1,-.28-.37*t],toe:[1,-.7,0]}
   if(n===99)return {thigh:[.26,.94,-.239],shin:[.26,.94,-.239],normal:[-.26,-.94,.239],toe:[-1,.27,0]}
   const a=n===79?46-16*t:27+7*t
   return {thigh:[-.16-.19*t,1,.042],shin:[-sin(a),-cos(a),.02],normal:[sin(a),cos(a),0],toe:[cos(a),-sin(a),0]}
  },
  arms:(s,S,L)=>{
   const l=L[top===1?1:0]
   if(n===99){
    const U=[-.08,-1,-.31+.14*t]
    return s===top?{upper:U,open:true,handNormal:Z}:open(add(add([0,-513,462],unit(U),589),[-29,17,-28]),[-236,-834,124],back,down)
   }
   if(n===79)return {to:[s===top?-112:112,-832-116*t,370],pole:[s===top?-243:334,-759,s===top?476:179],rail:X}
   if(s!==top)return open([78,-722,146],[289,-514,24],back,down)
   if(n===97)return open(add(l.knee,[-55,-27,34]),[295,-501,599],Y,neg(X))
   return open(at(l,124,83),[-494,-460,389],[.15,1,-.1],l.normal)
  }})
 if(n===79)belt(m,p.legs[0],p.arms,125)
 focus(m,n===79?at(p.legs[0],98):n===99?p.arms[1].wrist:p.arms[0].hand,
   n===79?'Belt on upper foot':n===97?'Back of knee':n===99?'Overhead wrist hold':'Instep hold',495)
}


const onToe=(x,y,a,pole)=>({
 sole:[x,y-205*cos(a),205*sin(a)],normal:pitch(a),toe:forward(-a),pole
})
function ball(m,n,t){
 const balance=n===27,r=275,O=[0,0,r]
 m.group='support'
 m.skin(Array.from({length:43},(_,i)=>{
  const lat=-90+i*180/42
  return [0,0,r+r*sin(lat),r*cos(lat)]
 }),X,Y,163,1,64,'stability-ball')
 for(const lat of [-61,-49,-38,-27,-14,-2,2,14,27,38,49,61]){
  const h=r*sin(lat),w=r*cos(lat)
  const pts=Array.from({length:49},(_,i)=>[w*sin(i*7.5),w*cos(i*7.5),r+h])
  m.line(pts,5,85,5)
 }
 const a=balance?22-6*t:22+13*t,shift=balance?330-180*t:319-106*t
 const up=forward(-a),hip=add(add(O,pitch(a),r+(balance?121-23*t:121-22*t+22*t*t)),up,-shift)
 const p=figure(m,{hip,up,head:-a*.85,legs:s=>{
  if(balance){
   const b=43-60*t
   return {thigh:[s*.08,-cos(b),-sin(b)],shin:[0,-cos(b+8*(1-t)),-sin(b+8*(1-t))],
    normal:[0,sin(b),-cos(b)],toe:[0,-cos(b),-sin(b)]}
  }
  return onToe(189*s,-594,62,[s*459,-466,94])
 },arms:(s,S)=>floor(s*259,(balance?552*(1-t)+(67+S[1]+Math.sqrt(588**2-62**2-(S[2]-20)**2))*t:571+110*t),s,Y,S[1]-258)})
 focus(m,add(O,Z,257),balance?'Abdomen on ball':'Hip support',737)
 m.fit='mobility-55cm-ball'
}
function kneeling(m,n,t){
 const fore=n===48,camel=n===55
 const x=fore?-19-124*t:camel?-185+240*t:34+149*t
 const z=57+Math.sqrt(434**2-x*x)
 const lean=fore?84+4*t:camel?-66+2*t:5-5*t
 const p=figure(m,{hip:[0,x,z],up:pitch(lean),head:camel?-6-28*t:fore?-16:0,
  legs:s=>{
   if(n===49&&s===1)return flat(161,502,[190,709,526])
   return {thigh:[0,-x,57-z],shin:back,normal:down,toe:back}
  },arms:(s,S,L)=>{
   if(fore)return open([s*233,435,20],[s*422,518,301],back,Z)
   if(camel)return open(at(L[s===1?1:0],-18,24,48*s),[s*423,-517,281],down,[s,0,0])
   return open(add([s*171,x,z],[0,21,80]),[s*412,x-254,z+147],down,[s,0,0])
  }})
 focus(m,fore?p.arms[1].hand:camel?p.legs[1].ankle:p.legs[0].knee,
  fore?'Fingers toward knees':camel?'Heel hold':'Rear knee support',fore?441:camel?521:668)
}
const liftToe=(x,y,a)=>({sole:[x,y+69*cos(a),69*sin(a)],normal:pitch(-a),toe:forward(a)})
function stride(m,n,t){
 const stand=n===104,full=n===116,ending=full?Math.max(0,2*t-1):t
 const mid=full?1-Math.abs(1-2*t):0
 const f=liftToe(stand?124:161,stand?228:408,(stand?33:26)*ending)
 const ankle=add(f.sole,f.normal,76)
 const x=full?-113*mid:-38,y=stand?-136*t:(full?15:31)-125*ending
 const fullHeight=ankle[2]+Math.sqrt(869**2-(ankle[0]-x-94)**2-(ankle[1]-y)**2)
 const z=stand?fullHeight:514+(fullHeight-514)*ending
 const lean=stand?14+37*t:full?6+102*mid+109*ending:86+27*ending
 const p=figure(m,{hip:[x,y,z],up:pitch(lean),head:stand?-11:-lean*.28,
  legs:s=>s===1?{...f,pole:[229,776,648]}:
    stand?flat(-164,-153,[-188,396,427]):onToe(-153,-464-224*ending,72,[-188,-35,19]),
  arms:(s,S)=>{
   if(stand)return {to:[135+s*114,312-224*t,890-220*t],pole:[s*392,-110,964]}
   if(full&&t<.5){
    const W=s===1?[36,821,20]:[-336,529,20]
    const pt=add(S,[s*94,124,-591])
    return open(add(mix(pt,W,mid),Z,177*sin(mid*180)),[s===1?38:-382,496,45],mix(down,Y,mid),mix([s,0,0],Z,mid))
   }
   if(full&&s===1&&ending<.35)return floor(36+ending*782,821-731*ending,s,Y,430)
   return floor(s===1?312:full?-336+310*ending:-54,full?529:559,s,Y,267)
  }})
 if(stand){
  belt(m,p.legs[1],p.arms)
  focus(m,at(p.legs[1],96),'Raised toes and belt')
 }else{
  focus(m,p.legs[1].ankle,full?'Straight lead leg and lifted toes':'Lead heel between hands',684)
 }
}



