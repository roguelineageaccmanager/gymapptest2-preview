// Local, per-account reminders. No workout details leave this device.
import { account } from '../cloud/sync.js';
import { MONTHS, ymd } from '../core/dates.js';
import { toast } from '../core/dom.js';
import { listen, previewDemoProfile, read, secondPreviewPhone, write } from '../core/store.js';
import { isQuiet, recapDue } from '../domain/reminders.js';
import { state } from '../state.js';
import { tr } from './preferences.js';
import { isOpen } from './session.js';

const preference = () => 'recap-alerts:' + account.user?.id;
export const recapAlertsOn = () => read(preference(),true) !== false;
export const setRecapAlerts = enabled => write(preference(),enabled);

export function initRecapAlerts(open) {
  if (previewDemoProfile || secondPreviewPhone) return;
  const owner = () => account.ready && account.user?.id === state.sync.accountId && account.user?.id;
  const view = (id,period) => {
    if (!id || id !== owner() || typeof period !== 'string' || period >= ymd().slice(0,7)) return;
    open(period.endsWith('-12') ? period.slice(0,4)+'-journey' : period);
  };
  listen('gym:open-recap', ({detail})=>view(detail?.recipientId,detail?.period));

  let timer;
  const check = () => {
    clearTimeout(timer);
    const id = owner();
    if (!id || !recapAlertsOn() || isOpen()) return;
    const storage = 'recap-shown:' + id;
    const due = () => id === owner() && recapAlertsOn() && !isOpen() && recapDue(state,read(storage,''));
    if (isQuiet(state.settings)) {
      // Recheck after quiet hours, even if this tab stays open overnight.
      const end = new Date(), [hour,minute] = state.settings.quietEnd.split(':').map(Number);
      end.setHours(hour,minute,0,0);
      if (end <= new Date()) end.setDate(end.getDate()+1);
      timer = setTimeout(check,Math.max(1,end.getTime()-Date.now()));
      return;
    }
    const period = due();
    if (!period) return;
    const show = async () => {
      let registration;
      if (globalThis.Notification?.permission === 'granted') {
        try { registration = await navigator.serviceWorker?.getRegistration(); } catch { /* use the app */ }
      }
      if ((!registration && document.hidden) || due() !== period || !write(storage,period)) return;
      const name = MONTHS[Number(period.slice(5))-1];
      const body = period.endsWith('-12')
        ? tr('Your New Year recap is ready. See your journey from day one.', 'Dein Neujahrsrückblick ist da. Sieh deinen Weg seit Tag eins.')
        : tr('Your ' + name + ' recap is ready.', 'Dein Rückblick für ' + name + ' ist da.');
      if (registration) {
        try {
          await registration.showNotification('Gym Tracker',{
            body,tag:'gym-preview-recap-' + period,data:{target:'recap',recipientId:id,period},
          });
          return;
        } catch { /* Fall back to an in-app notification. */ }
      }
      const current = () => owner() === id && recapAlertsOn() && !isQuiet(state.settings);
      if (document.hidden || !current()) {
        if (read(storage,'') === period) write(storage,'');
        return;
      }
      toast(body,{background:true,ms:10000,isCurrent:current,
        action:{label:tr('View','Ansehen'),shortcut:false,onClick:()=>view(id,period)}});
    };
    if (navigator.locks?.request) void navigator.locks.request(storage,show).catch(()=>{});
    else void show();
  };
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(check,800);
  };
  for (const event of ['gym:account','gym:synced','gym:day-changed','gym:active-changed','gym:startup-ready','gym:logs-updated']) listen(event,schedule);
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) schedule(); });
  schedule();
}
