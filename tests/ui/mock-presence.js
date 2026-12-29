export async function mockWebKitPresence(page) {
  // WebKit can cancel an intercepted heartbeat during navigation. Presence is
  // outside these tests, so return the same mock result within the document.
  if (page.context().browser()?.browserType().name() === 'webkit') await page.addInitScript(()=>{
    const fetchResource = window.fetch.bind(window);
    window.fetch = (input, ...options) => {
      const url = new URL(input instanceof Request ? input.url : input, location.href);
      if (url.origin===location.origin && url.pathname==='/rest/v1/rpc/touch_activity')
        return Promise.resolve(new Response('[]',{headers:{'Content-Type':'application/json'}}));
      return fetchResource(input,...options);
    };
  });
}
