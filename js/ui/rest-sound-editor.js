import { html, replaceContent } from '../core/dom.js';
import { listen } from '../core/store.js';
import { account } from '../cloud/sync.js';
import { state, saveSettings } from '../state.js';
import { REST_SOUNDS, restSound } from '../domain/rest-sounds.js';
import { openSheet } from './sheet.js';
import { icons } from './icons.js';

let audio;
export function unlockRestAudio() {
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume()?.catch(() => {}); } catch { /* No audio device. */ }
}
export function playRestSound(value = state.settings.restSound) {
  unlockRestAudio();
  if (!audio) return;
  for (const [frequency, delay, duration] of restSound(value).notes) {
    const oscillator = audio.createOscillator(), gain = audio.createGain(), start = audio.currentTime + delay;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.001, start); gain.gain.exponentialRampToValueAtTime(.15, start + .01);
    gain.gain.exponentialRampToValueAtTime(.001, start + duration);
    oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(start); oscillator.stop(start + duration);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
}
const symbols = {
  beep: icons.volume,
  chime: html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 17V6l12-3v11M8 10l12-3"/><ellipse cx="5" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="15" rx="3" ry="2.5"/></svg>`,
  bell: html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10a7 7 0 0 1 14 0c0 3 1 5 2 7H3c1-2 2-4 2-7ZM10 20a2.4 2.4 0 0 0 4 0M12 2v1"/></svg>`,
  silent: html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m0-5-5 5"/></svg>`,
};
const vibrate = html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M4 8v8M1 10v4m19-6v8m3-6v4"/></svg>`;
const descriptions = {beep:'One short tone',chime:'Two rising tones',bell:'A longer ring',silent:'No sound'};

export async function editRestSound() {
  const id = account.user?.id;
  const selected = restSound(state.settings.restSound).id;
  let remove, timer;
  try {
    await openSheet({
      title:'Rest timer sound', className:'rest-sound-sheet', navigation:'close',
      body:html`<div class="rest-sound-options" role="radiogroup" aria-label="Rest timer sound">
        ${REST_SOUNDS.map(sound=>html`<div class="rest-sound-card">
          <label class="rest-sound-choice">
            <input type="radio" name="restSound" value="${sound.id}" aria-label="${sound.name}"
              aria-describedby="rest-desc-${sound.id}"${selected===sound.id ? ' checked' : ''}>
            <span class="rest-sound-symbol">${symbols[sound.id]}</span>
            <span class="rest-sound-name"><b>${sound.name}</b><small id="rest-desc-${sound.id}">${descriptions[sound.id]}</small></span>
            <span class="rest-sound-check" aria-hidden="true">${icons.check}</span>
          </label>
          ${sound.notes.length ? html`<button type="button" class="icon-btn" data-preview-rest="${sound.id}" aria-label="Preview ${sound.name}">${icons.play}</button>` : ''}
        </div>`)}
      </div>
      <label class="rest-vibration-row toggle"><span>${vibrate}Vibrate</span>
        <input type="checkbox" role="switch" data-rest-vibration${state.settings.restVibration !== false ? ' checked' : ''}>
      </label>`,
      actions:[{label:'Done',value:true,tone:'primary'}],
      onMount(sheet, close) {
        remove = listen('gym:account', () => { if (account.user?.id !== id) close(); });
        sheet.addEventListener('change', event => {
          if (account.user?.id !== id) return;
          if (event.target.name === 'restSound') state.settings.restSound = restSound(event.target.value).id;
          else if (event.target.matches('[data-rest-vibration]')) state.settings.restVibration = event.target.checked;
          else return;
          saveSettings();
        });
        const resetPreview = () => {
          clearTimeout(timer);
          const active = sheet.querySelector('[data-previewing]');
          if (active) {
            delete active.dataset.previewing;
            replaceContent(active,icons.play);
          }
        };
        for (const button of sheet.querySelectorAll('[data-preview-rest]')) button.onclick = () => {
          resetPreview();
          const sound = restSound(button.dataset.previewRest);
          playRestSound(sound.id);
          const status = sheet.querySelector('.form-status');
          if (!audio || audio.state === 'closed') {
            status.textContent = 'Sound preview unavailable.';
            return;
          }
          status.textContent = '';
          button.dataset.previewing = '';
          replaceContent(button,icons.volume);
          const duration = Math.max(...sound.notes.map(([,delay,length])=>(delay + length)*1000));
          timer = setTimeout(resetPreview,Math.max(450,duration));
        };
      },
    });
  } finally { clearTimeout(timer); remove?.(); }
}
