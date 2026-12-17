import { readFileSync, existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { buildBriefs } from '../../docs/exercise-art/briefs.js';
import { CATALOG } from '../../js/domain/catalog.js';
import { isSelectableGuideExercise } from '../../js/domain/exercise-guide-data.js';
import { isCardioMachine } from '../../js/domain/measurement.js';

const page=readFileSync('machine-types.html','utf8');
const stations=JSON.parse(page.split('id="references">')[1].split('</script>')[0]);
const briefs=buildBriefs(stations);

test('machine review keeps distinct hardware and covers the timed stations',()=>{
  const models=new Map(stations.map(x=>[x.code,x]));
  expect(models.size).toBe(stations.length);
  for (const id of ['M310','MQ0A']) expect(models.has(id)).toBe(false);
  expect(models.get('MN6P').exercises).toEqual(['Machine Preacher Curls']);
  expect(models.get('MNBC').exercises).not.toContain('Total Abdominal Machine');
  expect(models.get('MNZP').names).toEqual(['Total Abdominal']);
  expect(briefs.filter(b=>isCardioMachine(b.storedName)&&!b.station.length)).toEqual([]);
});

test('each selectable exercise has a brief and every contact has an asset and a drawing direction',()=>{
  expect(new Set(briefs.map(b=>b.id)).size).toBe(CATALOG.filter(isSelectableGuideExercise).length);
  expect(briefs.filter(b=>b.needsPose||!b.paths.length)).toEqual([]);
  const options=briefs.flatMap(b=>b.variations);
  expect(options.filter(v=>!v.label||!v.description||!v.paths.length)).toEqual([]);
  const paths=new Set([...briefs,...options].flatMap(b=>b.paths));
  expect([...paths].filter(p=>!existsSync(p))).toEqual([]);
  expect(new Set(options.filter(v=>v.grip&&!v.foot).map(v=>v.paths[0])).size).toBe(78);
  expect(new Set(options.filter(v=>v.foot).map(v=>v.paths[0])).size).toBe(15);
  expect(new Set(options.map(v=>v.attachment).filter(Boolean)).size).toBe(18);
});
