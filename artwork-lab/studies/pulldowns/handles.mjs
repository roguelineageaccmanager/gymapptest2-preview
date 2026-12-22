// Local attachment coordinates in mm. +z runs up the free cable, +x is the
// bar direction. The same rail endpoints drive the drawing and the arm IK.
import { X, Z, add, mul, cross, unit, ortho, len, spline } from '../../renderer/geometry.mjs'

const bridges = {
  neutralhandle: { half: 89, depth: 104 },
  mediumhandle: { half: 187, depth: 120 },
  widehandle: { half: 404, depth: 145 },
}
const sides = [-1, 1]

export function attachment(m, id, center, up=Z, right=X, side=1) {
  const z = unit(up), x = ortho(right,z), y = cross(z,x)
  if (len(y)<.999 || Math.abs(side)!==1) throw Error('Invalid attachment frame')
  const dir = (a,b,c) => add(add(mul(x,a),y,b),z,c)
  const pt = (a,b,c) => add(center,dir(a,b,c))
  const path = points => points.map(([a,b,c,...r])=>[...pt(a,b,c),...r])
  const contacts = []
  function grip(s,hand,rail,palm,radius=16.5,span=60,tone=61) {
    const start=add(hand,rail,-span), end=add(hand,rail,span)
    contacts.push({s,hand,rail,palm,start,end,radius})
    m?.rod(start,end,radius,tone,'rail-grip')
  }
  if(m)m.group='bar'
  if (Object.hasOwn(bridges,id)) {
    const {half:h, depth:d} = bridges[id]
    // A compact double-D yoke and two longer arched bridges. All use the
    // same knuckle clearance, sleeve length and bore, including the end caps.
    const short = id==='neutralhandle'
    for(const s of sides) {
      const px=s*h
      const ribs = short
        ? [[0,0,0],[s*22,0,-1],[px*.78,0,-21],[px,0,-34]]
        : [[0,0,0],[px*.24,0,-3],[px*.57,0,-14],[px*.83,0,-33],[px*.966,0,76-d],[px,0,62-d]]
      m?.tube(spline(path(ribs)),short?13.5:15.5,190,y,.84)
      const upper=short?-34:62-d
      if(short) {
        for(const k of sides) {
          m?.tube(spline(path([[px,0,upper],[px,k*34,upper-4],[px,k*65,upper-18],[px,k*72,-d]])),9.5,165,x,.72)
        }
      } else {
        const points=[[-72,0],[-71,27],[-50,56],[0,62],[50,56],[71,27],[72,0]]
        m?.tube(spline(path(points.map(([b,c])=>[px,b,c-d]))),9.5,177,x,.72)
      }
      grip(s,pt(px,0,-d),y,s)
      for(const k of sides) {
        const p=b=>pt(px,k*b,-d)
        m?.rod(p(59),p(70),18,88)
        m?.rod(p(69),p(77),16.7,155)
        m?.rod(p(77),p(80),8,93)
      }
    }
    m?.rod(pt(-25,0,0),pt(25,0,0),18.5,137)
  } else if(id==='ergowideover') {
    // Moulded, flattened blade and swept palm wings. The relief between a
    // wing and its inner shoulder keeps the thumb clear of the bridge.
    for(const s of sides) {
      const row = [[0,0,0,14,24],[41,0,0,13,22],[98,1,-1,12,19],[186,4,-10,13,21],
        [244,7,-24,14,27],[263,8,-33,17,28],[278,8,-46,17,20],[290,8,-51,15,16]]
      m?.skin(spline(row.map(([a,b,c,w,h])=>[...pt(s*a,b,c),w,h])),y,z,92,.68)
      const q = pt(s*338,8,-64), axis=unit(dir(1,0,-s*.25))
      grip(s,q,axis,1,16.5,59,57)
      const p=(a,b,c)=>add(add(add(q,axis,a*s),y,b),z,c)
      const vertical=unit(cross(axis,y))
      const palm=[[-64,10,7,10],[-52,21,16,10],[-22,25,20,9],[17,25,21,11],[46,23,20,13],[58,17,12,11],[63,11,6,9]]
      m?.skin(spline(palm.map(([a,b,w,h])=>[...p(a,-b,-25),w,h])),y,vertical,81,.78)
      m?.skin([[-62,14,17],[-53,19,23],[0,20,24],[51,19,22],[59,15,21]]
        .map(([a,w,h])=>[...p(a,-6,-10),w,h]),y,vertical,68,.9)
      m?.skin([[52,22,25],[57,24,28],[62,21,26],[66,10,16],[67,3,6]]
        .map(([a,w,h])=>[...p(a,-6,-9),w,h]),y,vertical,83,.92)
    }
    m?.rod(pt(-14,0,0),pt(14,0,0),22,110)
  } else if(id==='vbar') {
    // The angled branches turn forward away from the torso. Hands sit
    // between the inner ferrules and the flared round end stops.
    for(const s of sides) {
      const axis=unit(dir(1,s*.78,-s*.08))
      const p=a=>add(center,axis,s*a)
      m?.rod(center,p(64),13.5,189)
      m?.rod(p(55),p(66),18.5,88)
      grip(s,p(124),axis,1,16.5,59)
      m?.rod(p(181),p(187),21,90)
      m?.rod(p(186),p(196),27,63)
      m?.rod(p(196),p(199),17,97)
    }
    m?.rod(pt(0,0,-12),pt(0,0,21),17,145)
  } else if(id==='handle'||id==='softhandle') {
    const soft=id==='softhandle', h=soft?158:118
    grip(side,pt(0,0,-h),x,1,16.5,66,soft?69:62)
    for(const s of sides) {
      const p=a=>pt(a*s,0,-h)
      if(soft) {
        const web=[[8,0,3],[20,0,-16],[52,0,-89],[68,0,-135],[71,0,-151],[70,0,-158],[64,0,-161]]
        m?.tube(spline(path(web.map(([a,b,c])=>[s*a,b,c]))),[12.5,3.8],74,y,.45)
        m?.rod(p(64),p(69),17.5,85)
      } else {
        const plastic=[[0,0,1],[17,0,-3],[36,0,-24],[70,0,-83],[75,0,-102],[75,0,-118]]
        m?.tube(spline(path(plastic.map(([a,b,c])=>[s*a,b,c]))),[10.5,8.5],104,y,.66)
        m?.rod(p(64),p(84),17,91)
        m?.rod(p(84),p(86),8,142)
      }
    }
    m?.rod(pt(-15,0,0),pt(15,0,0),soft?8:12,soft?80:106)
  } else throw Error('Unknown cable attachment '+id)

  return { contacts,...connector(m,center,up,right) }
}

export function connector(m,center,up=Z,right=X) {
  const z = unit(up), x = ortho(right,z), y = cross(z,x)
  const dir = (a,b,c) => add(add(mul(x,a),y,b),z,c)
  const pt = (a,b,c) => add(center,dir(a,b,c))
  const path = points => points.map(([a,b,c])=>pt(a,b,c))
  if(m) {
    m.group='link'
    // Small closed eye and a single swivel clip, both on the pull axis.
    m.tube(path([[-14,0,0],[-15,0,31],[-13,0,41],[-7,0,47],[0,0,49],[7,0,47],[13,0,41],[15,0,31],[14,0,0]]),
      5.2,165,y)
    const ring=[[-2,38],[-10,42],[-14,54],[-8,89],[1,99],[10,96],[14,87],[10,51],[6,42],[-2,38]]
    m.tube(path(ring.map(([a,c])=>[a*.59,a*.81,c])),5.5,208,dir(.81,-.59,0))
    m.rod(pt(0,0,93),pt(0,0,117),10,132)
    m.rod(pt(0,0,112),pt(0,0,132),20.5,54)
    m.skin([[-1,20],[4,20],[9,16],[12,10],[13,3]].map(([h,r])=>[...pt(0,0,132+h),r]),x,y,54,1,28)
  }
  return { eye:pt(0,0,49),lead:pt(0,0,141) }
}
