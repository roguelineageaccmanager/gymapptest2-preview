// Private inventory of shipped Guide art. Run with --check to verify without writing.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFile, writeFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import sharp from 'sharp'

const dir = path.dirname(fileURLToPath(import.meta.url))
const app = path.resolve(process.env.PREVIEW_ART_TREE || path.join(dir,'../../../../preview-art-2'))
const head = '3f979edb7c27f686df04e986e62803755a24ee84'
const assignment = '4f6288fedb779ab2cb9f4776ec422cba1616e0d2'
const git = (...args) => execFileSync('git',['--no-optional-locks',...args],{cwd:app,windowsHide:true,encoding:'utf8',maxBuffer:16*1024*1024})
const read = name => readFile(path.resolve(dir,name),'utf8').then(JSON.parse)
const digest = data => createHash('sha256').update(data).digest('hex')
const roles = ['thumbnail','start','finish','detail']
const tuple = ({exercise_id,attachment,position}) => JSON.stringify([exercise_id,attachment,position])
const key = c => JSON.stringify([tuple(c),c.role])
const add = (index,id,value) => {
  if (!index.has(id)) index.set(id,[])
  index.get(id).push(value)
}
assert.equal(git('rev-parse','HEAD').trim(),head)
assert.equal(git('status','--porcelain','--','js/domain','assets/guide').trim(),'','Expected clean Guide assets and domain data')
const assigned = await read('assignment.json')
const {inventory} = await read('../../comparisons/library/catalog.json')
assert.equal(assigned.length,326)
assert.equal(new Set(assigned.map(x=>x.exercise_id)).size,assigned.length)
const catalog = new Map(inventory.map(r=>[r.id,r]))

// All three pinned assignment sheets quote every field. Keep commas and escaped quotes.
function csvRow(line) {
  assert.match(line,/^"(?:[^"]|"")*"(?:,"(?:[^"]|"")*")*$/u)
  return line.slice(1,-1).split('","').map(s=>s.replaceAll('""','"'))
}
const pinned = new Map(), mine = new Map()
for (const agent of [1,2,3]) {
  const [header,...lines] = git('show',assignment+':art-team/agent-'+agent+'.csv').trim().split(/\r?\n/)
  const fields = csvRow(header)
  for (const line of lines) {
    const values = csvRow(line)
    assert.equal(values.length,fields.length)
    const row = Object.fromEntries(fields.map((f,i)=>[f,values[i]]))
    if (agent===2) mine.set(tuple(row),row)
    const {exercise_id,attachment,position,action} = row
    for (const role of roles) if (row[role]) add(pinned,row[role],{exercise_id,attachment,position,role,agent,action})
  }
}
for (const row of assigned) {
  assert.deepEqual(row,mine.get(tuple(row)))
  assert.deepEqual([row.action,row.attachment,row.position,row.role],['REVIEW','','','base'])
}
const mod = file => import(pathToFileURL(path.resolve(app,'js/domain',file+'.js')).href)
const [{getGuideMedia},{CATALOG},{exerciseId},{getExerciseGuide},{setupPositions,setupAttachments}] =
  await Promise.all(['guide-media','catalog','exercises','exercise-guide-data','attachments'].map(mod))
const relative = url => url ? path.relative(app,fileURLToPath(url)).replaceAll('\\','/') : ''
const resolved = new Map(), active = new Map()
for (const exercise of CATALOG) {
  const exercise_id = exerciseId(exercise.name)
  const guide = getExerciseGuide(exercise_id)
  for (const a of new Set([undefined,...setupAttachments(exercise.name,exercise.unilateral)])) {
    for (const p of new Set([undefined,...setupPositions(exercise.name,a,exercise.unilateral)])) {
      const item = {exercise_id,attachment:a||'',position:p||''}
      const media = getGuideMedia('exercise',guide?.mediaKey || exercise_id,a,p)
      const paths = [media?.thumbnail,media?.images?.[0],media?.images?.[1],media?.closeup].map(relative)
      resolved.set(tuple(item),{guide,media,paths})
      for (const [i,src] of paths.entries()) if (src) add(active,src,{...item,role:roles[i]})
    }
  }
}

// Path sharing and content reuse are different. Include other Guide paths carrying the
// exact same Git blob, even if those consumers fall outside this private review queue.
const pathsByBlob = new Map(), blobs = new Map()
for (const entry of git('ls-tree','-rz',head,'--','assets/guide').split('\0').filter(Boolean)) {
  const [meta,src] = entry.split('\t')
  const blob = meta.split(' ')[2]
  blobs.set(src,blob)
  add(pathsByBlob,blob,src)
}
const sources = new Set(assigned.flatMap(row=>roles.map(r=>row[r]).filter(Boolean)))
const originals = new Map(), byPixels = new Map()
function consumers(src) {
  const csv = pinned.get(src)||[], runtime = active.get(src)||[]
  const all = new Map(csv.map(c=>[key(c),{...c,active:false}]))
  for (const c of runtime) {
    if (!all.has(key(c))) all.set(key(c),{...c,agent:null,action:null})
    all.get(key(c)).active = true
  }
  return [...all.values()]
}
async function measure(src) {
  assert.match(src,/^assets\/guide\/figures\/[a-z\d-]+\.webp$/)
  const image = {src,consumers:consumers(src)}
  let bytes
  try { bytes = await readFile(path.resolve(app,src)) }
  catch (error) {
    if (error.code!=='ENOENT') throw error
    return {...image,missing:true,sha256:null}
  }
  const blob = blobs.get(src)
  assert(blob,'Untracked media '+src)
  image.sha256 = digest(bytes)
  image.duplicatePaths = pathsByBlob.get(blob).filter(p=>p!==src)
  const input = sharp(bytes)
  const {width:w,height:h,hasAlpha,format} = await input.metadata()
  assert.equal(format,'webp')
  const rgba = await input.ensureAlpha().raw().toBuffer()
  assert.equal(rgba.length,w*h*4)
  // Match the preceding private studies' alpha threshold, while recording all edge
  // pixels separately. Edge contact can be a mat or shadow rather than a cut limb.
  let left=w,right=-1,top=h,bottom=-1,transparentPixels=0,edgePixels=0,visibleEdgePixels=0
  for (let i=0;i<w*h;i++) {
    const alpha=rgba[i*4+3]
    if (alpha===0) { transparentPixels++; continue }
    const x=i%w,y=Math.floor(i/w),edge=!x||!y||x===w-1||y===h-1
    if (edge) edgePixels++
    if (alpha<12) continue
    if (edge) visibleEdgePixels++
    left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom)
  }
  const alphaBounds = right<0 ? null : [left,top,right,bottom]
  const pixelDigest = digest(rgba)
  add(byPixels,[w,h,pixelDigest].join('/'),src)
  return {...image,pixels:[w,h],hasAlpha,alphaBounds,transparentPixels,edgePixels,visibleEdgePixels,pixelDigest}
}
for (const src of sources) originals.set(src,await measure(src))
for (const paths of byPixels.values()) if (paths.length>1) {
  for (const src of paths) {
    const im = originals.get(src)
    im.duplicatePaths = [...new Set([...im.duplicatePaths,...paths.filter(p=>p!==src)])].sort()
  }
}

// Focused observations compare only this pinned pair with its local exercise guide.
const discrepancies = {
  'split squats':'The guide describes jumping and switching lead legs. The old pair shows a split stance and descent with the same leg forward.',
  'anterior tibialis smr':'The art shows a seated figure crossing one ankle over a bench. The guide calls for floor sitting and a roller along the outer shin.',
  'nordic hamstring curl':'The drawing anchors the ankles on a floor mat. The guide places the knees on a seat and the ankles under a padded restraint.',
  'chest push with run release':'The first frame already shows a raised knee and the ball at the chest. The guide starts crouched with the ball near the legs.',
  'chin to chest stretch':'The figure stands with arms down. The guide describes sitting on the floor with the hands behind the head.',
  'circus bell':'The pair starts at the shoulder and omits the two-handed pickup of the oversized dumbbell between the feet.',
  'close grip push up off of a dumbbell':'The art lays the dumbbell horizontally. The guide specifies hands on an upright dumbbell.',
  'flutter kicks':'The art shows a supine floor kick. The written version lies face down on a flat bench with the hips at its edge.',
  'hyperextensions with no hyperextension bench':'The flat bench shows an ankle restraint. The guide calls for a partner to support the legs.',
  'incline push up depth jump':'The drawing elevates the hands with toes on the floor. The guide places the feet on a box with separate landing supports by each shoulder.',
  'leg lift':'The drawing raises both straight legs while supine. The guide describes a standing single-leg curl with a hand on a support.',
  'lying hamstring stretch':'The art uses a strap without a partner. The guide places a kneeling partner at the ankle.',
  'neck smr':'The written guide uses a roller at the neck. No roller contact is legible in either frame.',
  'quad stretch':'The drawing shows a standing stretch at a post. The guide describes lying on the side with a belt around the top foot.',
  'seated leg tucks':'The art uses a mat and arms reaching forward. The written version uses a bench with both hands gripping its sides.',
  'single leg high box squat':'The art shows a single-leg squat down onto a box. The guide steps onto the box with an overhead band or rope for balance.',
  'weighted ball side bend':'The art shows a standing overhead ball. The guide supports the torso sideways on an exercise ball while holding a plate near the head.',
  'weighted squat':'The drawing places the feet on the floor and hands at the load. The guide specifies feet on two benches with a weight suspended from a belt.',
  'wind sprints':'The drawing depicts running past cones. The guide describes alternating knee drives while hanging from a pull-up bar.',
  "world's greatest stretch":'The illustration finishes with an arm raised in rotation. The three-part guide ends with the front leg straightened and toes lifted.',
  'one arm chin up':'The other hand reaches toward an upright, with no towel visible. The written version uses that hand to grip a towel looped over the bar.'
}
const observations = {
  'adductor':'The left edge cuts through the athlete and mat. Show the inside thigh against the roller and preserve the supporting forearms.',
  'adductor/groin':'The assisting figure obscures one leg. Confirm both ankle contacts in the resisted position.',
  'atlas stones':'The stone obscures the underside finger contact. Show the pickup and platform height and account for the change of grip at the lap.',
  'wood chop':'Existing art uses one dumbbell. Verify that implement before choosing an exercise variant.',
  'balance board':'The setup and held position differ mainly in the arms. Preserve both foot contacts and the board pivot.',
  'foot smr':'The original crops the head to emphasize the foot roller. Keep the athlete intact in the full poses and reserve the close view for arch contact.',
  'dragon flag':'The old pair shows a bench with the hands behind the head. Verify the handhold and upper-back support before reusing this setup.',
  'stability ball rollout':'The existing art rolls from the knees with both arms on the ball. Verify the hand and forearm contact as the ball moves.',
  'overhead lat':'The pose resembles Overhead Triceps. The guide specifies partner contact on the triceps and wrist.',
  'overhead triceps':'The pose resembles Overhead Lat. The guide specifies partner contact on the elbow and wrist.',
  'turkish get up':'The pair stops in a half kneel with the load overhead. Verify whether the intended endpoint is standing.',
  'weighted bench dip':'The plate hides the lap. Verify lap load, both hand contacts on the rear pad and heel contact on the front pad.'
}
const report = {}
for (const row of assigned) {
  const id = row.exercise_id, flags=[], notes=[], matches = catalog.get(id)
  const base = matches?.setups.find(s=>!s.attachment&&!s.position)
  const {guide,media,paths} = resolved.get(tuple(row))
  assert.equal(guide?.name,row.stored_label)
  assert.deepEqual(paths,roles.map(r=>row[r]),'Guide media changed for '+id)
  const record = report[id] = {
    flags,notes,geometry:base?.candidate || null,geometrySource:base?.family?'library/'+base.family+'.mjs':null,
    stations:matches?.stations || [],
    guideSteps:guide.steps.length,guideEquipment:guide.equipmentIds,
    frameType:media.setup?'setup and position':'start and finish',roles:{}
  }
  if (!record.guideSteps) flags.push('No written guide steps')
  if (discrepancies[id]) { flags.push('Check guide against original art'); notes.push(discrepancies[id]) }
  if (observations[id]) notes.push(observations[id])
  const shared=[], clipped=[], duplicate=[]
  let maxConsumers = 0
  for (const role of roles) {
    const src = row[role], im = record.roles[role] = src ? originals.get(src) : null
    if (!im) { if (role!=='detail') flags.push('Missing path for '+role); continue }
    assert(im.consumers.some(c=>key(c)===key({...row,role})&&c.active&&c.agent===2))
    const n = new Set(im.consumers.map(tuple)).size
    maxConsumers = Math.max(maxConsumers,n)
    if (n>1) shared.push(role)
    if (im.consumers.some(c=>!c.active||!c.agent)) flags.push('CSV and Guide consumers differ for '+role)
    if (im.missing) { flags.push('Missing '+role+' file'); continue }
    if (!im.hasAlpha||!im.transparentPixels) flags.push('Opaque '+role+' background')
    if (!im.alphaBounds) flags.push('Empty '+role+' frame')
    if (im.visibleEdgePixels) clipped.push(role)
    if (im.duplicatePaths.length) duplicate.push(role)
  }
  if (maxConsumers!==Number(row.max_consumers)) flags.push('Consumer count differs from assignment')
  if (shared.length) flags.push('Shared original paths for '+shared.join(', '))
  if (clipped.length) flags.push('Visible pixels touch the edge of '+clipped.join(', '))
  if (duplicate.length) flags.push('Identical content at another path for '+duplicate.join(', '))
  const {start,finish} = record.roles
  if (start?.pixelDigest && start.pixelDigest===finish?.pixelDigest) flags.push('Start and finish are identical')
}
const filename = path.resolve(dir,'originals.json')
const output = JSON.stringify(report,null,2)+'\n'
if (process.argv.includes('--check')) assert((await readFile(filename,'utf8'))===output,'Originals audit differs')
else await writeFile(filename,output)
const counts = Object.create(null)
for (const record of Object.values(report)) for (const flag of record.flags) counts[flag]=(counts[flag]||0)+1
console.log({rows:assigned.length,distinctFiles:sources.size,withoutCandidate:Object.values(report).filter(x=>!x.geometry).length,counts})
