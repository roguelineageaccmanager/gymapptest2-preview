import { expect, it, vi } from 'vitest';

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
