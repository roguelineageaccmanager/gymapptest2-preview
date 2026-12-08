// Things in Plan that still need a choice: weekdays with nothing picked
// ("None" until the person chooses a workout or Rest) and exercises that need
// an attachment. Plan shows a small bubble next to each, and the Plan tab gets a pulsing "!".
import { read, write, listen } from '../core/store.js';
import { state } from '../state.js';
import { account } from '../cloud/sync.js';
import { needsAttachment } from '../domain/attachments.js';
import { weekDayUnset } from '../domain/week-plan.js';

const DAYS = [0, 1, 2, 3, 4, 5, 6];
const restKey = () => 'restDays:' + (account.user?.id || 'guest');
const hasWorkoutDay = () => DAYS.some(i => state.schedule?.[i]);

// Weekdays the person chose Rest for. Plans made before this existed keep their
// empty days as Rest (any plan with a scheduled workout); a brand-new plan starts at None.
function restDays() {
  const saved = read(restKey(), null);
  if (Array.isArray(saved)) return saved;
  if (!hasWorkoutDay()) return [];
  const legacy = DAYS.filter(i => !state.schedule[i]);
  write(restKey(), legacy);
  return legacy;
}

/** True when nothing (not even Rest) has been chosen for this weekday. */
export const dayUnset = i => (state.settings?.weekPlan?.on === true
  ? weekDayUnset(state.settings.weekPlan, i, state.workouts)
  : state.settings?.rotation?.on !== true && !state.schedule?.[i] && !restDays().includes(i));

/** Remembers the choice for a weekday: Rest (true) or a workout (false). */
export function setRestDay(i, rest) {
  const days = new Set(restDays());
  if (rest) days.add(i); else days.delete(i);
  write(restKey(), [...days].sort());
}

export const missingAttachments = name => (state.workouts?.[name] || []).filter(needsAttachment);

export function attentionCount() {
  const days = DAYS.filter(dayUnset).length;
  const exercises = Object.keys(state.workouts || {}).reduce((n, name) => n + missingAttachments(name).length, 0);
  return days + exercises;
}

/** Pulsing "!" on the Plan tab (like the field marks) while anything in Plan still needs a choice. */
export function paintPlanDot() {
  const count = attentionCount();
  document.querySelectorAll('.nav-btn[data-page="plan"]').forEach(button => {
    button.classList.toggle('needs-attention', count > 0);
    if (count) button.dataset.attention = String(count); else delete button.dataset.attention;
    let mark = button.querySelector('.nav-attn');
    if (!mark && count) {
      mark = document.createElement('span');
      mark.className = 'attn-pop attn-pulse nav-attn';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = '!';
      button.append(mark);
    }
    if (mark) mark.hidden = !count;
    // The mark is decorative, so the tab's name says it for screen readers.
    if (count) button.setAttribute('aria-label', `Plan, ${count} ${count === 1 ? 'choice' : 'choices'} to make`); else button.removeAttribute('aria-label');
  });
}

let wired = false;
export function initPlanAttention() {
  if (wired) return;
  wired = true;
  for (const name of ['gym:plan-updated', 'gym:plan-changed', 'gym:account', 'gym:settings-changed']) listen(name, paintPlanDot);
  paintPlanDot();
}
