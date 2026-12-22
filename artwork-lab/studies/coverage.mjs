/* global URL, console */
// Read only. No fallback or commonly shared base path counts as approved art.
import assert from 'node:assert/strict'
import {readFile, writeFile} from 'node:fs/promises'
import {buildBriefs} from '../../docs/exercise-art/briefs.js'

const here=p=>new URL(p,import.meta.url)
const html=await readFile(here('../../machine-types.html'),'utf8')
const refs=JSON.parse(html.split('id="references">')[1].split('</script>')[0])
const briefs=buildBriefs(refs)
const options=briefs.flatMap(b=>b.variations)
const unique=items=>[...new Set(items)]
const paths=v=>v.paths.join('|')
const source=Object.fromEntries(refs.map(r=>[r.code,r.url]))
const counts={
  exercises:briefs.length,ids:unique(briefs.map(b=>b.id)).length,
  selectableOptions:options.length,gripOptions:options.filter(v=>v.grip&&!v.foot).length,
  gripStudies:unique(options.filter(v=>v.grip&&!v.foot).map(paths)).length,
  footStudies:unique(options.filter(v=>v.foot).map(paths)).length,
  attachmentKeys:unique(options.map(v=>v.attachment).filter(Boolean)).sort(),
  machines:refs.length,cardio:refs.filter(r=>/cardio/i.test(r.group)).length,
  missingReference:briefs.filter(b=>b.needsStation).length,
  treadmill:briefs.filter(b=>b.id.includes('treadmill')).length,
}
assert.equal(counts.exercises,counts.ids)
assert.ok(!counts.attachmentKeys.includes('liftingstraps'))
const inventory=briefs.map(b=>{
  const setups=[{paths:b.paths},...b.variations].map(v=>{
    const row={attachment:v.attachment,position:v.grip,shipped:v.paths,status:'pending'}
    if(b.id==='lat pulldown'&&v.attachment==='latbar'&&['overhand','wide','underhand'].includes(v.grip))
      Object.assign(row,{status:'approved in lab',candidate:'exports/'+v.grip,detail:'grip60'})
    if(b.id==='single arm machine low row'&&!v.grip&&!v.attachment)
      Object.assign(row,{status:'approved in lab',candidate:'exports/mnhc/single'})
    if(b.id==='linear leg press'&&v.foot&&v.grip)
      Object.assign(row,{status:'approved in lab',candidate:'exports/mg75/'+v.grip})
    if(b.id==='plate loaded low row'&&v.grip)row.status='mapping unresolved'
    return row
  })
  return {id:b.id,name:b.storedName,equipment:b.equipment,stations:b.station,referenceMissing:b.needsStation||undefined,
    fallback:b.referenceOnly||undefined,savesAs:b.storedName!==b.savesAs?b.savesAs:undefined,setups}
})
const studies=inventory.flatMap(b=>b.setups)
assert.equal(studies.filter(s=>s.status==='approved in lab').length,9)
assert.equal(studies.filter(s=>s.status==='review').length,0)
assert.equal(studies.filter(s=>s.status==='mapping unresolved').length,2)
const unmapped=['neutral','overhand'].map(v=>({id:'plate loaded low row',variant:v,status:'approved in lab',candidate:'exports/mg25/'+v}))
const result={counts,source,unmapped,inventory}
await writeFile(here('../.cache/coverage.json'),JSON.stringify(result,null,2)+'\n')
console.log(counts)
