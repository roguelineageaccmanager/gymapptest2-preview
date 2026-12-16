// Prepare an isolated copy of the source renderer supplied with Gym-Tracker-Library.zip.
// Without --studies only the framebuffer and coverage pass change.
import fs from 'node:fs'
import path from 'node:path'
import { studies } from './grips.mjs'
const [source, dir, mode] = process.argv.slice(2)
if (!source || !dir || fs.existsSync(dir))
  throw Error(
    'Use an extracted source/tools/guide-media folder and a new scratch directory',
  )
fs.mkdirSync(dir, { recursive: true })
for (const name of fs.readdirSync(path.join(source, 'render')))
  if (name.endsWith('.mjs'))
    fs.copyFileSync(path.join(source, 'render', name), path.join(dir, name))
const pairs = JSON.parse(fs.readFileSync(path.join(source, 'pairs.json')))
const change = (file, before, after) => {
  const f = path.join(dir, file),
    s = fs.readFileSync(f, 'utf8')
  if (!s.includes(before))
    throw Error('Unexpected source in ' + file + ' near ' + before.slice(0, 30))
  fs.writeFileSync(
    f,
    s.replace(before, () => after),
  )
}
change('render.mjs', 'antialias: true', 'alpha: true, antialias: false')
change(
  'render.mjs',
  'scene.background = new THREE.Color(0xf3f5f7);',
  'scene.background = null;',
)
change(
  'lines.mjs',
  'scene.background = new THREE.Color().setHex(background, THREE.LinearSRGBColorSpace);',
  'scene.background = null;',
)
// Supersample premultiplied RGBA. A sample is covered by a surface or by ink.
// Empty pixels never receive an opaque colour, even in the intermediate buffer.
change(
  'lines.mjs',
  'float s = 0.; vec3 col = vec3(0.);',
  'vec4 col = vec4(0.);',
)
change(
  'lines.mjs',
  's += e; col += texture2D(t, u + o).rgb; } col /= 4.; gl_FragColor = vec4(mix(col, vec3(.055), s / 4.), 1.);',
  'col += mix(texture2D(t, u + o), vec4(vec3(.055), 1.), e); } gl_FragColor = col * .25;',
)
if (mode === '--studies') {
  fs.copyFileSync(
    new URL('grips.mjs', import.meta.url),
    path.join(dir, 'grips.mjs'),
  )
  change(
    'render.mjs',
    'window.keys =',
    "import {register} from '/grips.mjs'; register(MOVES); window.keys =",
  )
  change(
    'render.mjs',
    "if (key.includes('|liftingstraps|'))",
    "if (key.includes('|liftingstraps|') || key.endsWith('--straps'))",
  )
  change(
    'render.mjs',
    "if (j['open'+n] ||",
    "if ((n==='f' && key.includes('pulldown-one--handle')) || j['open'+n] ||",
  )
  // Keep the pulley and actual load in frame on the two cable studies.
  change(
    'render.mjs',
    'const aside = m => !m.isMesh || m.userData.aside',
    'const fullCable = /[|](pulldown-one--handle|seated-row--neutralhandle)(--straps)?$/.test(key); const aside = m => !m.isMesh || (!fullCable && m.userData.aside)',
  )
  change(
    'render.mjs',
    'const k = new Kit(), steps = [];',
    `if(key.includes('|pulldown-one--handle')) art = {...art,span:null,centre:null,view:[73,14],frames:art.frames.map(p=>({...p,af:{to:[.22,.765,.326],el:[.95,-.7,-.8],open:true}}))};
 if(key.includes('|seated-row--neutralhandle'))art={...art,span:null,centre:null};
 if(key.includes('|pulldown-one--handle')||key.includes('|seated-row--neutralhandle')){
   const baseProps=art.props,lat=key.includes('pulldown-one')
   art.props=(q,j,i)=>{
     baseProps(q,j,i)
     const [x,y,z,top]=lat?[.15,2.2,.42,2.32]:[0,.78,1.65,1.95]
     q.beam([0,.045,lat?.64:1.48],[x,.045,z+.3],.054)
     q.beam([x,top,z+.3],[x,top,z+.08],.04)
     q.pulley([x,top-.08,z+.238],.062)
     q.cable([[x,y,z+.062],[x,top-.08,z+.062],[x,top-.018,z+.123],[x,top-.018,z+.238],[x,top-.08,z+.30]])
     q.pulley([x,top-.08,z+.124],.062)
   }
 }
 const k = new Kit(), steps = [];`,
  )
  change(
    'attachments.mjs',
    'export function dHandle(k, x = 0, { swivel = false } = {}) {',
    `export function dHandle(k, x = 0, { swivel = false } = {}) {
 if(!swivel){
   k.clip([x,0,0]);
   k.rod([x,-.012,0],[x,-.032,0],.011,'steel');
   k.both((q,s)=>{
     q.bent([[x,-.027,0],[x+s*.017,-.032,0],[x+s*.075,-.12,0],[x+s*.075,-.15,0]],.0095,'dark');
     q.disc([x+s*.075,-.15,0],.014,.016,'x','black');
   });
   k.rod([x-.075,-.15,0],[x+.075,-.15,0],.011,'steel');
   grip(k,[x-.057,-.15,0],[x+.057,-.15,0],.0185);
   return;
 }`,
  )
  change('variants.mjs', '[s * .18, .28, .84]', '[s * .18, .34, .738]')
  change('variants.mjs', '[s * .18, .2, .88]', '[s * .18, .25, .71]')
  const list = ['handle', 'handles']
  for (const [name, grips] of Object.entries(studies))
    for (const grip of grips) {
      const key = name + '--' + grip
      list.push(key)
      if (name.includes('row')) list.push(key + '--straps')
    }
  fs.writeFileSync(path.join(dir, 'selection.json'), JSON.stringify(list))
  const cables = pairs.filter((x) =>
    ['pulldown-one--handle', 'seated-row--neutralhandle'].includes(x[2]),
  )
  fs.writeFileSync(
    path.join(dir, 'cables.json'),
    JSON.stringify([
      ...cables,
      ...cables.map(([n, h, k]) => [n, h, k + '--straps']),
    ]),
  )
  fs.writeFileSync(
    path.join(dir, 'handles.json'),
    JSON.stringify(
      pairs.filter(
        (x) =>
          ['handle', 'handles'].includes(x[1]) &&
          x[2] !== 'pulldown-one--handle',
      ),
    ),
  )
}
fs.writeFileSync(path.join(dir, 'pairs.json'), JSON.stringify(pairs))
