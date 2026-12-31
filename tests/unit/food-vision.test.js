import { afterEach, expect, it, vi } from 'vitest';

afterEach(()=>{
  vi.resetModules();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('checks Gemini configuration without account, quota or model requests',async()=>{
  let handler, configured='';
  const outbound=vi.fn(async()=>new Response(null,{status:401}));
  vi.stubGlobal('Deno',{
    env:{get:name=>name==='GEMINI_API_KEY'?configured:undefined},
    serve:fn=>{handler=fn;},
  });
  vi.stubGlobal('fetch',outbound);
  const check=(method='GET')=>handler(new Request('https://example.invalid/food-vision',{
    method,body:method==='POST'?JSON.stringify({mode:'chat',turns:[{role:'user',text:'Oats'}]}):undefined,
  }));
  try{
    await import('../../supabase/functions/food-vision/index.js');
    expect(await (await check()).json()).toEqual({ready:false});
    configured='   ';
    expect((await check('POST')).status).toBe(503);
    configured='test-only';
    const response=await check();
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ready:true});
    expect(outbound).not.toHaveBeenCalled();
    expect((await check('POST')).status).toBe(401);
    expect(outbound).toHaveBeenCalledTimes(1);
    expect(outbound.mock.calls[0][0]).toMatch(/\/auth\/v1\/user$/);
  }finally{vi.unstubAllGlobals();}
});

// Exercise the edge handler without uploading a photo or using any API quota.
async function scan(input, ...answers) {
  let handler;
  const calls=[], urls=[];
  vi.stubGlobal('Deno',{
    env:{get:name=>name==='GEMINI_API_KEY'?'test-only':''},
    serve:fn=>{handler=fn;},
  });
  vi.stubGlobal('fetch',async(url,request)=>{
    if(url.endsWith('/auth/v1/user')) return Response.json({id:'food-test'});
    if(url.endsWith('/rpc/claim_food_vision')) return Response.json(true);
    urls.push(url);
    calls.push(JSON.parse(request.body));
    const text=JSON.stringify(answers.shift());
    return Response.json({candidates:[{content:{parts:[{text}]}}]});
  });
  vi.spyOn(console,'log').mockImplementation(()=>{});
  vi.spyOn(console,'error').mockImplementation(()=>{});
  await import('../../supabase/functions/food-vision/index.js');
  const response=await handler(new Request('https://example.invalid/food-vision',{
    method:'POST',body:JSON.stringify(input),
  }));
  expect(response.status).toBe(200);
  return {calls,urls,result:(await response.json()).result};
}

const photo={image:'AQ==',media_type:'image/jpeg'};
const toast={name:'Toast',grams:40,kcal_100g:250,protein_100g:9,carbs_100g:45,fat_100g:3};
const juice={name:'Orange juice',ml:1000,kcal_100ml:45,protein_100ml:.7,carbs_100ml:10,fat_100ml:.2,fiber_100ml:.2,sugar_100ml:9};

it('allows a 1 L carton and solid food together without relabelling either basis',async()=>{
  const {calls,result}=await scan({mode:'meal',...photo},{items:[toast,juice]});
  expect(result.items).toEqual([toast,juice]);
  const [solid,drink]=calls[0].generationConfig.responseJsonSchema.properties.items.items.anyOf;
  expect(solid.required).toContain('grams');
  expect(solid.properties).not.toHaveProperty('ml');
  expect(drink.required).toEqual(['name','ml','kcal_100ml','protein_100ml','carbs_100ml','fat_100ml']);
  expect(Object.keys(drink.properties)).toEqual(expect.arrayContaining(['ml_low','ml_high','fiber_100ml','sugar_100ml']));
  expect(drink.properties).not.toHaveProperty('grams');
  expect(calls[0].systemInstruction.parts[0].text).toMatch(/1 L.*1000 ml/);
});

it('keeps the corrected drink portion in chat and preserves the per-100-ml values',async()=>{
  const turns=[{role:'user',text:'I drank about 200 ml from that carton.'}];
  const draft='Orange juice, 1000 ml, 45 kcal per 100 ml';
  const portion={...juice,ml:200,ml_low:180,ml_high:220};
  const {calls,result}=await scan({mode:'chat',turns,draft},{reply:'Updated.',update_estimate:true,items:[portion]});
  expect(result.items).toEqual([portion]);
  expect(calls[0].contents[0].parts.map(p=>p.text).join('\n')).toContain(draft);
  expect(calls[0].systemInstruction.parts[0].text).toMatch(/correction always wins/);
});

it('retries conflicting units even when Gemini answers without a schema',async()=>{
  const {calls,result}=await scan({mode:'describe',note:'Half of my 1 L juice'},
    {items:[{...juice,grams:500}]},{items:[{...juice,protein_100g:1}]},{items:[{...juice,ml:500}]});
  expect(calls).toHaveLength(3);
  expect(calls[1].generationConfig).not.toHaveProperty('responseJsonSchema');
  expect(result.items).toEqual([{...juice,ml:500}]);
});

it('allows an unknown drink size to remain a question without a default portion',async()=>{
  const answer={reply:'How much juice did you drink?',update_estimate:false,items:[]};
  const {result}=await scan({mode:'chat',turns:[{role:'user',text:'Juice'}]},answer);
  expect(result).toEqual(answer);
});

it.each([
  {basis:'100ml',kcal:45,package_ml:1000,serving_amount:-1,serving_unit:'unknown'},
  {basis:'serving',kcal:90,package_ml:1000,serving_amount:200,serving_unit:'ml'},
  {basis:'100g',kcal:350,package_ml:-1,serving_amount:-1,serving_unit:'unknown'},
])('keeps label quantities separate from the $basis nutrition column',async values=>{
  const label={readable:true,...values};
  const {calls,result}=await scan({mode:'label',...photo},label);
  expect(result).toEqual(label);
  const schema=calls[0].generationConfig.responseJsonSchema;
  expect(schema.properties.serving_unit.enum).toContain('ml');
  expect(schema.properties.package_ml).toEqual({type:'number'});
  expect(schema.properties.basis.enum).toContain('100ml');
});

const code={found:true,digits:'4006381333931'};
it('reads a barcode and the same product’s visible label in one Gemini request',async()=>{
  const label={readable:true,name:'Juice',barcode:code.digits,basis:'100ml',package_ml:1000,serving_unit:'unknown',
    serving_amount:-1,kcal:45,protein:.7,carbs:10,fat:.2,sugar:9,saturated_fat:0,fiber:.2,salt:0};
  const answer={...code,name:label.name,label};
  const {calls,urls,result}=await scan({mode:'barcode',...photo,context:'private diary'},answer);
  expect(result).toEqual(answer);
  expect(urls).toEqual([expect.stringMatching(/^https:\/\/generativelanguage\.googleapis\.com\//)]);
  expect(calls[0].contents[0].parts[0].inline_data.data).toBe(photo.image);
  expect(JSON.stringify(calls[0])).not.toContain('private diary');
  const schema=calls[0].generationConfig.responseJsonSchema;
  expect(schema.required).not.toContain('label');
  expect(schema.properties.label.required).toEqual(expect.arrayContaining(['readable','basis','package_ml','kcal','barcode']));
  const prompt=calls[0].systemInstruction.parts[0].text;
  expect(prompt).toContain('same photo');
  expect(prompt).toContain('Never infer product details or nutrition from the digits');
});

it.each([
  ['digits alone',code,code],
  ['an unreadable table',{...code,label:{readable:false}},code],
  ['a different product',{...code,label:{readable:true,barcode:'3017620422003'}},code],
  ['an unreadable code',{found:false,label:{readable:true}},{found:false}],
])('omits barcode nutrition for %s',async(_,answer,expected)=>{
  const {result,urls}=await scan({mode:'barcode',...photo},answer);
  expect(result).toEqual(expected);
  expect(urls).toHaveLength(1);
});
