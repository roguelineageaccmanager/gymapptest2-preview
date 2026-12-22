/* global URL, document, console, window, process */
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {mkdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {stations} from '../review/stations.js'

const local=p=>fileURLToPath(new URL('../'+p,import.meta.url))
const captures=local('.cache/study-phone/')
await mkdir(captures,{recursive:true})
const origin='http://127.0.0.1:'+(process.env.ART_LAB_PORT||4278)
const base=origin+'/artwork-lab/review/'
const browser=await chromium.launch({channel:existsSync(chromium.executablePath())?undefined:'chrome',headless:true})
const errors=[], measurements=[]
const widths=[320,360,375,390,412,430],themes=['dark','light','glass','custom']
const context=await browser.newContext({deviceScaleFactor:2,reducedMotion:'reduce',serviceWorkers:'block'})
// Serve every local URL from disk, including the actual app theme and cutout
// modules. Never contact an external service or read the user's browser state.
await context.route('**/*',async route=>{
  const u=new URL(route.request().url()),path=u.pathname.slice(1)
  if(u.origin!==origin||! /^(?:js|css|fonts|vendor|assets|artwork-lab)\//.test(path)){
    errors.push(u.href)
    return route.abort()
  }
  const f=local('../'+path)
  if(!existsSync(f)){
    if(!path.includes('references/private/'))errors.push('Missing '+path)
    return route.fulfill({status:404,body:''})
  }
  return route.fulfill({path:f})
})
async function makePage(width){
  const page=await context.newPage()
  page.on('pageerror',e=>errors.push(String(e)))
  page.setDefaultTimeout(7500)
  await page.setViewportSize({width,height:780})
  return page
}
async function inspectReview(){
  const p=await makePage(1270)
  await p.goto(base+'checkpoint-2.html')
  await p.waitForSelector('#mg75 .study')
  const check=async()=>{
    await p.evaluate(()=>Promise.all([...document.images].filter(el=>el.offsetWidth).map(el=>el.decode())))
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1))
  }
  await check()
  await p.screenshot({path:captures+'overview.png',scale:'css',fullPage:true})
  for(const [id,{options}] of Object.entries(stations)){
    await p.locator('[data-tab='+id+']').click()
    for(const v of Object.keys(options)){
      await p.locator('[data-variant='+v+']').click()
      await check()
      for(const b of await p.locator('.study').all()){
        await b.click()
        await p.locator('#native').click()
        const actual=await p.locator('#image').evaluate(async img=>{await img.decode();return [img.naturalWidth,img.src]})
        assert.equal(actual[0],1536)
        assert.ok(actual[1].includes('/'+id+'/'+v+'-'))
        await p.keyboard.press('Escape')
      }
    }
  }
  await p.locator('select').selectOption({label:'Needs changes'})
  await p.locator('[data-tab=all]').click()
  assert.equal(await p.locator('#mg75 select').inputValue(),'Needs changes')
  await p.locator('#before').check()
  for(const width of widths){
    await p.setViewportSize({width,height:780})
    await check()
  }
  await p.locator('#before').uncheck()
  await p.locator('#phone').check()
  await p.waitForFunction(()=>[...document.querySelectorAll('iframe')].length===6&&[...document.querySelectorAll('iframe')].every(f=>f.contentDocument?.body?.dataset.ready))
  await p.locator('button[data-surface=check]').first().click()
  await p.setViewportSize({width:1100,height:950})
  await p.locator('#mg25 a[href^="travel"]').click()
  await p.waitForSelector('#range')
  for(const [id,s] of Object.entries(stations)){
    await p.locator('nav [data-id='+id+']').click()
    for(const v of Object.keys(s.options)){
      await p.locator('[data-variant='+v+']').click()
      await p.waitForFunction(()=>document.querySelector('canvas').getContext('2d').getImageData(0,0,480,480).data.some(x=>x>0))
      const distinct=await p.evaluate(()=>{
        const slider=document.querySelector('#range'),canvas=document.querySelector('canvas')
        const samples=new Set()
        for(let i=0;i<13;i++){
          slider.value=String(i)
          slider.dispatchEvent(new window.Event('input'))
          samples.add(canvas.toDataURL())
        }
        slider.value='6'
        slider.dispatchEvent(new window.Event('input'))
        return samples.size
      })
      assert.equal(distinct,13,v)
      await check()
      await p.screenshot({path:captures+'travel-'+v+'.png',scale:'css',fullPage:true})
    }
  }
  await p.setViewportSize({width:320,height:780})
  await check()
  await p.close()
}
async function measureTheme(theme){
  const p=await makePage(390)
  for(const [id,{options}] of Object.entries(stations))for(const v of Object.keys(options)){
    await p.goto(base+'study-phone.html?station='+id+'&variant='+v+'&theme='+theme)
    await p.waitForFunction(()=>document.body.dataset.ready)
    await p.evaluate(()=>document.fonts.ready)
    for(const width of widths){
      await p.setViewportSize({width,height:780})
      for(const fit of ['shipped','whole']){
        const result=await p.evaluate(async fit=>{
          if(fit==='whole')document.documentElement.dataset.labGrip=fit
          else delete document.documentElement.dataset.labGrip
          // Let the actual picker finish interpolating the crop and canvas translation.
          await Promise.allSettled(document.getAnimations().filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished))
          const box=e=>e.getBoundingClientRect()
          const ink=[...document.querySelectorAll('#details canvas')].map(c=>{
            const b=box(c.parentElement),a=box(c)
            if(a.top>=b.top-.1&&a.bottom<=b.bottom+.1&&a.left>=b.left-.1&&a.right<=b.right+.1)return 0
            const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data
            let lost=0
            for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
              if(pixels[(y*c.width+x)*4+3]<32)continue
              const u=a.left+(x+.5)*a.width/c.width,h=a.top+(y+.5)*a.height/c.height
              if(h<b.top||h>b.bottom||u<b.left||u>b.right)lost++
            }
            return lost
          })
          const imgs=[...document.images],canvases=[...document.querySelectorAll('canvas.guide-cutout')]
          return {ink,ready:imgs.every(i=>i.dataset.cutout==='ready')&&imgs.length===canvases.length,
            pair:[...document.querySelectorAll('#pair canvas')].map(c=>Math.round(box(c).width)),
            thumb:box(document.querySelector('#sample canvas')).width,overflow:document.documentElement.scrollWidth>window.innerWidth+1}
        },fit)
        const state={id,v,width,theme,fit,...result}
        measurements.push(state)
        assert.ok(result.ready&&!result.overflow&&result.thumb===48&&result.pair.length===2&&result.pair.every(n=>n>90),JSON.stringify(state))
        assert.equal(result.ink.length,Object.keys(options).length)
        if(fit==='whole'||id==='mg75')assert.ok(result.ink.every(n=>n===0),JSON.stringify(state))
        if(width===({dark:320,light:375,glass:390,custom:430})[theme]&&(fit==='whole'||id!=='mg75')){
          await p.locator('#proof').screenshot({path:captures+theme+'-'+v+'-'+fit+'.png',scale:'css'})
        }
      }
    }
  }
  await p.close()
}
try {
  await inspectReview()
  await Promise.all(themes.map(measureTheme))
  assert.deepEqual(errors,[])
  const summary={browser:browser.version(),deviceScaleFactor:2,checks:measurements.length,widths,themes,
    shippedStatesWithClipping:measurements.filter(m=>m.fit==='shipped'&&m.ink.some(n=>n>0)).length,
    wholeStatesWithClipping:measurements.filter(m=>m.fit==='whole'&&m.ink.some(n=>n>0)).length}
  const out=JSON.stringify(measurements.sort((a,b)=>[a.id,a.v,a.width,a.theme,a.fit].join('/').localeCompare([b.id,b.v,b.width,b.theme,b.fit].join('/'))),null,2)
  await writeFile(captures+'measurements.json',out+'\n')
  await writeFile(local('comparisons/study-phone.json'),JSON.stringify(summary,null,2)+'\n')
  console.log(summary)
} catch(e){
  if(errors.length)console.error(errors)
  throw e
} finally {
  await browser.close()
}
