// AI food photo scans (Meals). Off unless the server is set up for it
// (cloud-config `foodVision: true`) and the person is signed in. Every photo is
// sent only after the person agrees; results are suggestions to review.
import { supabase } from './client.js';
import { account } from './sync.js';

const cfg = window.GYM_CLOUD_CONFIG || {};
export function foodVisionStatus() {
  if (cfg.foodVision !== true || !cfg.url) return 'disabled';
  if (navigator.onLine === false) return 'offline';
  if (!account.user) return 'signedOut';
  return account.ready ? 'ready' : 'connecting';
}
export const foodVisionReady = () => foodVisionStatus() === 'ready';

// Long edge 1568 px is what the model looks at anyway; smaller uploads are faster.
async function photoData(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1568 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(text);
  } finally { bitmap.close(); }
}

const MESSAGES = {
  not_configured: 'AI scanning isn’t switched on yet.',
  sign_in: 'Sign in to use AI scanning.',
  limit: 'You’ve used today’s AI scans. Try again tomorrow or enter the food yourself.',
  declined: 'The AI couldn’t analyze this. Enter the food yourself.',
  ai_error: 'The AI couldn’t answer right now. Try again in a moment, or enter the food yourself.',
  unavailable: 'The AI isn’t reachable right now. Try again in a moment.',
  busy: 'The free AI is busy or used up for now. Try again later, or enter the food yourself.',
};

/**
 * Sends one photo for analysis, or (mode 'describe', file null) a typed
 * description of a meal. mode: 'meal' | 'label' | 'describe'. Returns the
 * result object or throws an Error with a readable message.
 */
/** Estimates the foods in a typed description, e.g. "2 eggs and toast with butter". */
export const describeFood = (text, signal, context = '') => analyzeFood(null, 'describe', text, signal, context);

export async function analyzeFood(file, mode, note = '', signal, context = '') {
  if (!foodVisionReady()) throw Error(navigator.onLine === false ? 'You’re offline. Use the on-device scan or enter the food yourself.' : MESSAGES.not_configured);
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw Error(MESSAGES.sign_in);
  const image = mode === 'describe' ? '' : await photoData(file);
  let response;
  try {
    response = await fetch(cfg.url.replace(/\/$/, '') + '/functions/v1/food-vision', {
      method: 'POST', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000),
      headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + data.session.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...(mode === 'describe' ? { mode, note: String(note).slice(0, 600) } : { mode, image, media_type: 'image/jpeg', note: String(note).slice(0, 300) }), context: String(context).slice(0, 2000) }),
    });
  } catch (error) {
    if (error?.name === 'AbortError' && signal?.aborted) throw error;
    throw Error(mode === 'describe' ? 'Couldn’t reach the AI. Check your connection and try again.' : 'Couldn’t reach the AI. Check your connection, or use the on-device scan.', { cause: error });
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(MESSAGES[body.error] || 'The AI scan didn’t work this time. Try again, or enter the food yourself.');
  return body.result;
}
