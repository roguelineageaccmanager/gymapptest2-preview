import {test, expect} from '@playwright/test';

async function openTraining(page, baseURL, width, theme) {
  const origin = new URL(baseURL).origin;
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
  await page.routeWebSocket(/.*/,socket=>socket.close());
  await page.setViewportSize({width,height:width===320 ? 670 : 820});
  await page.emulateMedia({reducedMotion:width===390?'no-preference':'reduce'});
  await page.goto('/');
  await page.getByRole('button',{name:theme,exact:true}).click();
  await page.locator('[data-entry-glass]').setChecked(width!==320);
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await page.locator('#page-today.active').waitFor();
  await page.evaluate(async width=>{
    const {state} = await import('/js/state.js');
    const {applyTheme} = await import('/js/ui/theme.js');
    Object.assign(state.settings,{clearBackgrounds:width!==320,keepOutlines:width===430});
    applyTheme();
  },width);
  await page.locator('#bottomNav [data-page=plan]').click();
  await page.locator('[data-plan-pane=training]').click();
  return page.locator('#plan-pane-training [data-edit-rest-sound]');
}

for (const [width,theme,sound,tones] of [[320,'Gray','Bell',2],[390,'Purple','Chime',2],[430,'White','Beep',1]]) {
  test('Rest timer previews leave the saved sound alone at '+width,async({page,baseURL},testInfo)=>{
    const trigger = await openTraining(page,baseURL,width,theme);
    await expect(trigger).toContainText('Beep');
    const outline = width===430 ? 'solid' : 'none';
    await expect(page.locator('#plan-pane-training [data-seg="training"] > .segmented')).toHaveCSS('outline-style',outline);
    await trigger.click();
    const sheet = page.getByRole('dialog',{name:'Rest timer sound'});
    const radio = name=>sheet.getByRole('radio',{name,exact:true});
    const play = sheet.getByRole('button',{name:'Preview '+sound});
    await expect(radio('Beep')).toBeChecked();
    await expect(sheet.getByRole('button',{name:/^Preview /})).toHaveCount(3);
    await expect(sheet.locator('.rest-vibration-row')).toHaveCSS('outline-style',outline);
    expect(await sheet.evaluate(el=>[el,...el.querySelectorAll('.sheet-body,.rest-sound-card,.rest-sound-name')]
      .every(node=>node.scrollWidth<=node.clientWidth+1))).toBe(true);
    await page.screenshot({path:testInfo.outputPath('sound-'+width+'.png'),scale:'css',animations:'disabled'});

    await radio('Beep').press('Tab');
    const activePreview = sheet.getByRole('button',{name:'Preview Beep'});
    await expect(activePreview).toBeFocused();
    expect(await activePreview.evaluate(button=>{
      const style = getComputedStyle(button);
      return style.outlineStyle !== 'none' && style.outlineColor !== getComputedStyle(button.parentElement).backgroundColor;
    })).toBe(true);

    // Observe real Web Audio nodes without substituting a playback stub.
    await page.evaluate(()=>{
      const create = AudioContext.prototype.createOscillator;
      window.tonesEnded = 0;
      AudioContext.prototype.createOscillator = function() {
        const node = create.call(this);
        node.addEventListener('ended',()=>window.tonesEnded++);
        return node;
      };
    });
    await play.click();
    await expect(play).toHaveAttribute('data-previewing','');
    await expect.poll(()=>page.evaluate(()=>window.tonesEnded)).toBe(tones);
    await expect(play).not.toHaveAttribute('data-previewing','');
    await expect(radio('Beep')).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await expect(trigger).toContainText('Beep');

    await trigger.press('Enter');
    await radio('Beep').press('ArrowDown');
    await expect(radio('Chime')).toBeChecked();
    const vibration = sheet.getByRole('switch',{name:'Vibrate'});
    await vibration.uncheck();
    await sheet.getByRole('button',{name:'Done'}).click();
    await expect(trigger).toContainText('Chime');
    await page.reload();
    await page.locator('#bottomNav [data-page=plan]').click();
    const shortcut = page.locator('.plan-rest [data-edit-rest-sound]');
    await expect(shortcut).toContainText('Chime');
    await shortcut.click();
    await expect(radio('Chime')).toBeChecked();
    await expect(vibration).not.toBeChecked();
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(shortcut).toBeFocused();
  });
}

test('A successful sound preview clears an unavailable audio warning',async({page,baseURL})=>{
  const trigger = await openTraining(page,baseURL,390,'Gray');
  await trigger.click();
  const sheet = page.getByRole('dialog',{name:'Rest timer sound'});
  await page.evaluate(()=>{
    const Original = window.AudioContext;
    window.AudioContext = class {
      constructor() {
        window.AudioContext = Original;
        throw new DOMException('No device','NotSupportedError');
      }
    };
  });
  const button = sheet.getByRole('button',{name:'Preview Bell'});
  await button.click();
  const status = sheet.locator('.form-status');
  await expect(status).toHaveText('Sound preview unavailable.');
  await button.click();
  await expect(button).toHaveAttribute('data-previewing','');
  await expect(status).toBeEmpty();
  await expect(sheet.getByRole('radio',{name:'Beep'})).toBeChecked();
});
