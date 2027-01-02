// Selection 700 enclosure and pin from the reviewed MNHC study, translated as a unit.
import { Model, X, add, spline } from '../../renderer/geometry.mjs'
const sides=[-1,1]
function tower(m,rise) {
  m.group='frame'
  const pin = [-550,346,235+rise]
  m.block([-658,346,671],[169,548,1162],113,30,.32)
  m.block([-562,346,662],[16,80,982],47,7,.35)
  m.block([-649,346,1357],[214,296,282],124,44,.48)
  m.block([-650,346,1222],[218,295,11],91,5,.5)
  m.block([-553,346,382+rise],[14,57,330],88,5,.34,'load')
  for(let i=0;i<6;i++)m.block([-544,346,235+rise+i*50],[7,53,6],137,3,.43,'load')
  m.rod(add(pin,X,-15),add(pin,X,17),13,207,'load')
  m.oval(add(pin,X,15),[12,19,19],218,'load')
  for(const s of sides){
    m.block([-649,346+155*s,665],[194,243,1150],151,30,.31)
    m.block([-551,346+213*s,666],[14,22,1114],136,6,.45)
    const bow=[[385,10],[384,515],[362,911],[336,1199],[304,1335],[269,1382],[219,1405],[125,1417],[58,1417]]
    m.tube(spline(bow.map(([y,z])=>[-649,346+s*y,z]),5),[50,32],174,X,.85)
    m.block([-649,346+s*385,9],[135,80,18],64,7,.52)
  }
  m.tube([[-649,-37,83],[-649,728,83]],[30,56],154,X,.60)
  m.rod([-612,575,1310],[-566,575,1310],69,104)
  m.rod([-568,575,1310],[-560,575,1310],17,196)
  // Recessed quick-reference panel on the inside face. No text or branding.
  m.block([-550,518,949],[14,120,278],91,7,.35)
  m.block([-541,518,996],[5,100,143],184,2,.34)
  m.block([-541,518,876],[5,100,51],165,2,.34)
  for(const s of sides) m.rod([-539,518+s*23,963],[-539,518+s*23,1025],8,96)
}
export function enclosure(m,origin,rise){
  const layer=new Model()
  tower(layer,rise)
  for(const obj of layer.meshes)m.meshes.push({...obj,verts:obj.verts.map(p=>add(origin,[-p[0]-649,p[1]-346,p[2]]))})
}
