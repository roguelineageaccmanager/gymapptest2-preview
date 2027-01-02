// Independent bilateral study adapted from ../mnhc/scene.mjs.
import { solveSeated, seated } from '../../character/articulated.mjs'
import { Model,X,Y,Z,rad,add,sub,mul,len,unit,cross,dot,mix,spline } from '../../renderer/geometry.mjs'
const sides=[-1,1]
const padUp=unit([0,.222,1]),padNormal=unit([0,1,-.222]),pad=[0,194,871]
const pegY=443, pegRadius=24, pegHeight=62
const seatZ=540
const brace=[0,609,857], braceDir=unit([0,0.27,0.96])
// The service front view shows the two swept envelopes. Skewed axle axes
// produce the lateral displacement automatically on the longitudinal pull.
function lever(s,a) {
 const pivot=[s*395,595,131], axis=unit([1,s*0.211,0])
 const rot=q=>add(add(mul(q,Math.cos(a)),cross(axis,q),Math.sin(a)),axis,dot(axis,q)*(1-Math.cos(a)))
 // Landmarks are mirrored about X=0 and offset 355 mm from the planning origin.
 const trans=q=>add(pivot,rot(sub([s*q[0],q[1]+355,q[2]],pivot)))
 const lower=trans([181,339,833]), tip=trans([74,508,983])
 return {s,a,pivot,axis,rot,trans,lower,tip,rail:unit(sub(tip,lower)), hand:mix(lower,tip,.49)}
}
function settings(t) {
 const angle=(4.65+35.5*t)*rad,work=lever(1,angle),left=lever(-1,angle)
 // Tuck the elbow as the wrist straightens near the end of the pull.
 const tuck=Math.max(0,(t-.86)/.14)**1.3
 const hands=[left,work].map(({hand,rail,s})=>({hand,rail,palm:-s,wristLimit:22,pole:[s*(620-290*tuck),-245,765]}))
 const feet=sides.map(s=>({sole:[s*171,393,pegHeight+pegRadius],toe:[s*.04,1,0]}))
 return {work,left,opts:{hip:[0,0,seatZ+103],lean:9,reach:38-50*t,drop:16+18*t,hands,feet,t}}
}

// The Selection 700 service diagram places a return at the load.
// The drawing shows one continuous line to this moving sheave and back.
const pitch = 55
const pointOn = (o,u,a) => add(add(o,u,pitch*Math.cos(a)),Z,pitch*Math.sin(a))
const arc = (o,u,a,b) => Array.from({length:29},(_,i)=>pointOn(o,u,a+(b-a)*i/28))
function pull(arm) {
  const {s,pivot,trans}=arm, u=unit([-0.211*s,1,0])
  const pulley=add(add(pivot,u,86),Z,466)
  const eye=trans([411,164,685]), v=sub(eye,pulley)
  const d=Math.hypot(dot(v,u),v[2])
  const bearing=Math.atan2(v[2],dot(v,u))
  const angle=(bearing<0?bearing+Math.PI*2:bearing)-Math.acos(pitch/d)
  const end=.187, length=Math.sqrt(d*d-pitch*pitch)+pitch*(angle-end)
  const contact=arc(pulley,u,angle,end)
  return {pulley,eye,length,contact}
}
const restLength=sides.reduce((sum,s)=>sum+pull(lever(s,0)).length,0)
function transmission(m,work,left) {
  const active=pull(work), other=pull(left), rise=(active.length+other.length-restLength)/2
  const p = (x,z) => [x,785,z]
  const lower = [[288,94], [-696,96], [-405,116], [-518,215]]
  // Opposite moving eye, side pulleys, low redirects, crossover and
  // selectors. The stack's closed top hides the last four fixed redirects.
  const path=[
    active.eye,...active.contact,
    ...arc(p(288,94),X,.06,-Math.PI/2),
    ...arc(p(-696,96),X,-Math.PI/2,-Math.PI-.02),
    [-710,607,1325],[-708,600,1352],[-703,580,1370],[-699,559,1380],
    [-657,347,1402],[-652,321,1396],[-650,302,1375],[-650,291,1346],
    ...arc([-650,346,640+rise],Y,-Math.PI,0),
    [-650,401,1337],[-647,409,1360],[-640,429,1382],[-631,451,1391],
    [-590,580,1365],[-582,603,1350],[-574,628,1312],
    ...arc(p(-518,215),X,Math.PI,3.98),
    ...arc(p(-405,116),X,3.98,2*Math.PI+.10),
    ...returnToLeft(other),
  ]
  function returnToLeft(x){return [...x.contact].reverse().concat([x.eye])}
  if(!m)return {rise,path,active,other}
  function sheave(center,axis,side){
    const shift=d=>add(center,axis,d*side)
    m.rod(shift(-19),shift(19),54,57)
    m.rod(shift(-24),shift(-17),68,128)
    m.rod(shift(17),shift(24),68,144)
    m.rod(shift(23),shift(27),17,73)
  }
  m.group='frame'
  for(const [x,z] of lower){
    const axle=p(x,z)
    m.rod(add(axle,Y,-96),axle,22,121)
    sheave(axle,Y,1)
  }
  for(const [i,action] of [other,active].entries()){
    const s=i*2-1, arm=s>0?work:left
    m.rod(add(action.pulley,arm.axis,-66*s),action.pulley,19,110)
    sheave(action.pulley,arm.axis,s)
    const boss = arm.trans([415,127,685])
    m.rod(boss,action.eye,14,128)
    m.oval(action.eye,[15,15,15],87)
  }
  m.group='cable'
  m.tube(path,3.3,36,null,1,12)
  return {rise,path,active,other}
}
function tower(m,rise) {
  m.group='frame'
  const pin = [-550,346,200+rise]
  m.block([-658,346,671],[169,548,1162],113,30,.32)
  m.block([-562,346,662],[16,80,982],47,7,.35)
  m.block([-649,346,1357],[194,296,282],145,44,.48)
  m.block([-553,346,382+rise],[14,57,330],88,5,.34,'load')
  for(let i=0;i<6;i++)m.block([-544,346,235+rise+i*50],[7,53,6],137,3,.43,'load')
  m.rod(add(pin,X,-15),add(pin,X,17),13,207,'load')
  m.oval(add(pin,X,15),[12,19,19],218,'load')
  for(const s of sides){
    m.block([-649,346+155*s,665],[194,243,1150],158,30,.31)
    m.block([-551,346+213*s,666],[14,22,1114],136,6,.45)
    const bow=[[385,10],[384,515],[362,911],[336,1199],[304,1335],[269,1382],[219,1405],[125,1417],[58,1417]]
    m.tube(spline(bow.map(([y,z])=>[-649,346+s*y,z]),5),[59,32],205,X,.7)
    m.block([-649,346+s*385,9],[135,80,18],64,7,.52)
  }
  m.tube([[-649,-37,83],[-649,728,83]],[30,56],154,X,.60)
  m.rod([-612,575,1310],[-566,575,1310],69,104)
  m.rod([-568,575,1310],[-560,575,1310],17,196)
}
function station(m) {
  m.group='base'
  m.tube([[0,100,62],[0,724,62]],[60,30],151,X,.57)
  m.tube([[-649,445,62],[-313,550,62]],[52,30],155,Y,.57)
  m.tube([[-699,690,84],[321,690,84]],[60,60],151,Y,.54)
  for(const s of sides){
    m.block([315*s,556,8],[77,137,16],61,7,.54)
    m.rod([s*50,pegY,pegHeight],[s*260,pegY,pegHeight],pegRadius,92)
    m.rod([s*255,pegY,pegHeight],[s*260,pegY,pegHeight],19,70)
  }
  m.block([0,90,8],[135,76,16],63,8,.52)
  m.tube([[0,90,8],[0,285,767]],[59,32],193,X,.64)
  m.tube([[0,131,173],[0,204,458]],[36,19],96,X,.50)
  m.tube(spline([[0,162,315],[0,141,380],[0,73,428],[0,-78,447],[0,-117,449]],5),[20,37],151,X,.68)
  m.rod([-57,147,324],[57,147,324],22,110)
  m.rod([0,-34,448],[0,-143,426],12,57)
  m.block([0,-7,466],[252,213,45],91,20,.60)
  // Adjustable saddle moves down its angled carriage for this athlete.
  m.skin(spline([[-156,120,489,27],[-140,170,493,38],[-100,182,496,44],[-52,169,496,44],
    [0,135,496,44],[83,84,493,43],[127,71,491,34],[140,42,491,22]].map(([y,w,z,h])=>[0,y,z,w,h]),4),X,Z,130,.60)
  m.group='carrier'
  const side=[[315,556,11],[315,579,163],[315,634,441],[315,653,548],[296,663,610],[253,671,653],[194,682,670],[115,682,672]]
  m.tube(spline([...side,[0,682,672],...side.toReversed().map(([x,y,z])=>[-x,y,z])],5),[57,32],193,Y,.62)
  m.tube([[0,223,790],[0,683,668]],[59,34],190,X,.62)
  m.rod([0,247,785],[0,218,831],30,119)
  const corners=[[-102,39,20],[-96,52,32],[-84,57,38],[84,57,38],[96,52,32],[102,39,20]]
  m.skin(corners.map(([h,w,d])=>[...add(pad,padUp,h),w,d]),X,padNormal,104,.48,40,'chest')
  const back=add(pad,padNormal,40)
  m.tube([add(back,padUp,-85),add(back,padUp,85)],[48,7],76,X,.51)
  m.group='link'
  m.rod(add(brace,braceDir,-162),add(brace,braceDir,-86),21,136)
  m.group='bar'
  m.rod(add(brace,braceDir,-119),add(brace,braceDir,83),16.5,65)
  m.rod(add(brace,braceDir,80),add(brace,braceDir,88),19,81)
}
function handle(m,arm) {
  const {s,trans,pivot,axis,lower,tip,rail}=arm
  const at=d=>add(pivot,axis,s*d)
  const tag=s===1?'right-grip':'left-grip'
  m.group='carrier'
  m.rod(at(-91),at(44),31,137)
  m.rod(at(44),at(55),30,86)
  m.rod(at(55),at(58),18,166)
  const path=[[395,240,131],[401,201,333],[410,154,531],[416,124,684],[414,135,739],[404,167,775],[389,223,796],[370,289,808],[335,330,823],[293,344,830],[241,336,830],[150,319,830],[136,316,830]].map(trans)
  m.tube(spline(path.slice(0,5),4),[24,27],207,axis,.81,26,tag)
  m.group='link'
  m.tube(spline(path.slice(4),4),25,207,axis,.88,26,tag)
  m.rod(add(lower,rail,-11),add(lower,rail,23),20,134,tag)
  m.group='bar'
  m.rod(lower,tip,16.5,70,tag)
  m.rod(add(tip,rail,-9),add(tip,rail,6),21,102,tag)
}
export const variants=['bilateral']
export const views={
  full:{yaw:141,elevation:24},
  detail:{yaw:43,elevation:60,groups:['body','arm','hand','bar','link','carrier'],t:.20},
}
export function scene(variant,t){
  if(variant!=='bilateral')throw Error('Unknown MNHC study')
  const {opts,left,work}=settings(t)
  const m=new Model()
  station(m)
  const drive=transmission(m,work,left)
  tower(m,drive.rise)
  handle(m,left)
  handle(m,work)
  seated(m,opts)
  m.audit={pivot:work.pivot,angle:work.a/rad,right:work.hand,left:left.hand,brace,loadRise:drive.rise}
  return m
}
const segmentError=(p,start,end)=>{
  const d=sub(end,start)
  const t=dot(sub(p,start),d)/dot(d,d)
  return len(sub(p,add(start,d,Math.max(0,Math.min(1,t)))))
}
const round=x=>Number(x.toFixed(3))
const ensure=(value,label)=>{if(!value)throw Error('MNHC '+label)}
export function validate(){
  const initial=settings(0), body=scene('bilateral',0)
  const baseLen=restLength
  const meshPoints=group=>body.meshes.filter(o=>o.group===group).flatMap(o=>o.verts)
  const chest=meshPoints('body').filter(pt=>Math.abs(dot(sub(pt,pad),padUp))<=84&&Math.abs(pt[0])<50)
  const padCompression=Math.max(...chest.map(pt=>dot(sub(pt,pad),padNormal)+38))
  ensure(padCompression>=-0.1&&padCompression<4,'chest contact')
  const shoes=meshPoints('shin')
  for(const s of sides){
    const base=shoes.filter(pt=>pt[0]*s>=50&&pt[0]*s<=260&&Math.abs(pt[2]-pegHeight-pegRadius)<.1)
    ensure(base.some(p=>p[1]<pegY)&&base.some(p=>p[1]>pegY),'sole spans peg')
    ensure(shoes.every(p=>p[2]>=pegHeight+pegRadius-.01),'shoe penetration')
  }
  let minimumBraceGap=Infinity,minimumGripDistance=Infinity
  const fixedBrace=body.meshes.find(o=>o.group==='bar'&&!o.tag)
  for(const t of [0,.2,.5,.75,1]) {
    const m=scene('bilateral',t),digits=m.meshes.filter(o=>o.tag==='finger')
    ensure(digits.length===10,'ten fingers')
    const braceMesh=m.meshes.find(o=>o.group==='bar'&&!o.tag)
    ensure(braceMesh.verts.every((q,i)=>len(sub(q,fixedBrace.verts[i]))<.001),'stationary brace')
    for(const [j,a] of m.pose.arms.entries()) {
      for(const f of digits.slice(j*5,j*5+5)) {
        const radius=Math.min(...f.verts.map(q=>len(cross(sub(q,a.hand),a.rail))))
        ensure(radius>11&&radius<17.5,'grip contact')
        minimumGripDistance=Math.min(minimumGripDistance,radius)
        for(const q of f.verts)minimumBraceGap=Math.min(minimumBraceGap,
          segmentError(q,add(brace,braceDir,-119),add(brace,braceDir,88))-19)
      }
    }
  }
  ensure(minimumBraceGap>35,'contact with fixed brace')
  const flex=[],rise=[],bend=[],radius=len(sub(initial.work.hand,initial.work.pivot))
  let initialCable,previousElbow,maxElbowStep=0,maxRouteDifference=0
  let maxArmError=0,maxLegError=0,maxContactError=0,maxRadiusError=0,maxCableError=0,maxTangentError=0
  for(let j=0;j<=100;j++){
    const {work,left,opts}=settings(j/100)
    const p=solveSeated(opts), [opposite,active]=p.arms
    const {path,active:cable,other,rise:lift}=transmission(null,work,left)
    const pathLength=path.slice(1).reduce((sum,q,i)=>sum+len(sub(q,path[i])),0)
    if(!j)initialCable=pathLength
    maxRouteDifference=Math.max(maxRouteDifference,Math.abs(initialCable-pathLength))
    if(j)maxElbowStep=Math.max(maxElbowStep,len(sub(active.elbow,previousElbow)))
    previousElbow=active.elbow
    const tangent=dot(unit(sub(cable.contact[0],cable.eye)),unit(sub(cable.contact[0],cable.pulley)))
    maxTangentError=Math.max(maxTangentError,Math.abs(tangent),Math.abs(dot(unit(sub(other.contact[0],other.eye)),unit(sub(other.contact[0],other.pulley)))))
    rise.push(lift)
    maxCableError=Math.max(maxCableError,Math.abs(cable.length+other.length-2*lift-baseLen))
    for (const a of p.arms){
      maxArmError=Math.max(maxArmError,Math.abs(len(sub(a.elbow,a.S))-322),Math.abs(len(sub(a.wrist,a.elbow))-267),Math.abs(len(sub(a.wrist,a.hand))-67))
      bend.push(a.bend)
      ensure(a.flex>=10&&a.flex<=148,'elbow flexion')
    }
    flex.push(active.flex)
    for (const l of p.legs){
      maxLegError=Math.max(maxLegError,Math.abs(len(sub(l.knee,l.hip))-434),Math.abs(len(sub(l.ankle,l.knee))-435))
      const q=add(l.sole,l.toe,(pegY-l.sole[1])/l.toe[1])
      ensure(Math.abs(q[2]-pegHeight-pegRadius)<.01&&Math.abs(q[0])>50&&Math.abs(q[0])<260,'peg contact')
    }
    maxContactError=Math.max(maxContactError,segmentError(active.hand,work.lower,work.tip),
      segmentError(opposite.hand,left.lower,left.tip))
    maxRadiusError=Math.max(maxRadiusError,Math.abs(len(sub(work.hand,work.pivot))-radius))
    ensure(len(sub(work.pivot,initial.work.pivot))===0&&len(sub(left.pivot,initial.left.pivot))===0,'fixed pivots')
    ensure(len(sub(active.hand,[-opposite.hand[0],opposite.hand[1],opposite.hand[2]]))<.001,'mirrored contact')
    ensure(len(sub(active.elbow,[-opposite.elbow[0],opposite.elbow[1],opposite.elbow[2]]))<.001,'mirrored elbow')
    ensure(dot(active.rail,work.rail)>.99999&&dot(opposite.rail,left.rail)>.99999,'palm axis')
    ensure(len(sub(work.hand,brace))>135,'independent hand clearance')
    if(j)ensure(rise[j]>rise[j-1],'continuous load travel')
  }
  ensure(maxRouteDifference<.05&&maxElbowStep<25,'cable or elbow discontinuity')
  ensure(Math.max(maxArmError,maxLegError,maxContactError,maxRadiusError,maxCableError)<.001,'constant lengths and contacts')
  ensure(maxTangentError<.00001&&Math.max(...bend)<26,'tangent and wrist limits')
  return {
    samples:101,meshSamples:5,motion:'Both hands draw together, central brace unused',
    flexionDegrees:[Math.min(...flex),Math.max(...flex)].map(round),
    maxWristBendDegrees:round(Math.max(...bend)),padCompressionMm:round(padCompression),
    leverRadiusMm:round(radius),liftRangeMm:[rise[0],rise.at(-1)].map(round),
    maxArmError,maxLegError,maxContactError,maxRadiusError,maxCableError,maxTangentError,maxRouteDifference,maxElbowStep,
    pegTopMm:pegHeight+pegRadius,minimumBraceGapMm:round(minimumBraceGap),minimumGripRadiusMm:round(minimumGripDistance),
  }
}
