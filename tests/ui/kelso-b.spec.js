import {test,expect} from '@playwright/test';
test('Kelso default',async({page,baseURL})=>{
 await page.route('**/*',r=>r.request().url().startsWith(new URL('/',baseURL).href)?r.continue():r.abort());
 await page.goto('/');
 expect(await page.evaluate(async()=>{
 const {CATALOG}=await import('/js/domain/catalog.js');
 const {defaultExerciseSetup}=await import('/js/ui/exercise-picker.js');
 return defaultExerciseSetup(CATALOG.find(e=>e.name==='Wide Row Machine Kelso Shrug')).sets;
 })).toBe(1)
});
