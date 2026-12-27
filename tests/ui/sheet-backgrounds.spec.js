import {test, expect} from '@playwright/test';

const layers = sheet => sheet.evaluate(el=>{
  const stars = getComputedStyle(el,'::before');
  const paper = getComputedStyle(el,'::after');
  return {
    stars:stars.content !== 'none' && stars.backgroundImage.includes('radial-gradient'),
    moving:stars.animationName.includes('star-fall-a'),
    paper:paper.content !== 'none' && paper.backgroundImage.includes('linear-gradient'),
    interactive:stars.pointerEvents !== 'none' || paper.pointerEvents !== 'none',
  };
});

for (const [width,theme] of [[320,'Lime'],[390,'Purple'],[430,'White']]) {
  test('Dialogs inherit effects, including nested and unnamed sheets at '+width+'px',async ({page,baseURL})=>{
    const local = new URL(baseURL).origin;
    await page.route('**/*',r=>new URL(r.request().url()).origin === local ? r.continue() : r.abort());
    await page.setViewportSize({width,height:760});
    await page.emulateMedia({reducedMotion:width===320?'reduce':'no-preference'});
    await page.goto('/');
    await page.getByRole('button',{name:theme,exact:true}).click();
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo="lab"]').click();
    await expect(page.locator('#bottomNav')).toBeVisible();
    const settings = (stars,wallpaper)=>page.evaluate(async ({stars,wallpaper,width})=>{
      const {state} = await import('/js/state.js');
      const {applyTheme} = await import('/js/ui/theme.js');
      applyTheme({...state.settings,starBackground:stars,wallpaperGlass:wallpaper,clearBackgrounds:width===320,
        keepOutlines:width===430,glassSurfaces:width!==320});
    },{stars,wallpaper,width});
    await settings(true,true);
    const open = async (title,className='')=>{
      await page.evaluate(async ({title,className})=>{
        const {openSheet} = await import('/js/ui/sheet.js');
        void openSheet({title,className});
      },{title,className});
      await expect(page.getByRole('dialog',{name:title})).toBeVisible();
    };
    await open('Profile','member-profile-sheet');
    const parent=page.locator('.member-profile-sheet');
    const active={stars:true,paper:true,moving:width!==320,interactive:false};
    await expect.poll(()=>layers(parent)).toEqual(active);
    await open('New menu');
    const top=page.getByRole('dialog',{name:'New menu'});
    await expect.poll(()=>layers(top)).toEqual(active);
    expect(await layers(parent)).toEqual({...active,moving:false});
    await settings(false,true);
    expect(await layers(top)).toMatchObject({stars:false,paper:true,moving:false});
    await settings(true,false);
    expect(await layers(top)).toMatchObject({stars:true,paper:false});
    await top.locator('[data-sheet-close]').click();
    await expect.poll(()=>layers(parent)).toMatchObject({stars:true,paper:false,moving:width!==320});
    await settings(true,true);
    await open('Photo','progress-viewer');
    expect(await layers(page.getByRole('dialog',{name:'Photo'}))).toMatchObject({stars:false,paper:false});
  });
}
