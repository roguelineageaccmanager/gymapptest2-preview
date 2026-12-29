// AI food photo scans (Meals). Off unless the server is set up for it
// (cloud-config `foodVision: true`) and the person is signed in. Every photo is
// sent only after the person agrees; results are suggestions to review.
import { supabase } from './client.js';
import { account } from './sync.js';

const cfg = window.GYM_CLOUD_CONFIG || {};
const endpoint = cfg.url?.replace(/\/$/, '') + '/functions/v1/food-vision';
let availability = 'checking', pending, checkedAt = 0;
export function foodVisionStatus() {
  if (cfg.foodVision !== true || !cfg.url) return 'disabled';
  if (navigator.onLine === false) return 'offline';
  if (!account.user) return 'signedOut';
  return account.ready ? availability : 'connecting';
}
export const foodVisionReady = () => foodVisionStatus() === 'ready';

// Never block the offline food tools on a model connection. Recheck on
// reopening Add food so a new server key works without another app update.
export async function checkFoodVision(force = false) {
  if (!['checking','ready','disconnected','unreachable'].includes(foodVisionStatus())) return foodVisionStatus();
  if (!force && Date.now()-checkedAt < 60000) return foodVisionStatus();
  pending ??= fetch(endpoint,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(6000)})
    .then(async response=>{
      if (!response.ok) return 'unreachable';
      const {ready}=await response.json();
      return ready===true ? 'ready' : ready===false ? 'disconnected' : 'unreachable';
    })
    .catch(()=>'unreachable')
    .then(status=>{ availability=status; checkedAt=Date.now(); pending=null; });
  await pending;
  return foodVisionStatus();
}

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
 * description of a meal. mode: 'meal' | 'barcode' | 'label' | 'describe'. Returns the
 * result object or throws an Error with a readable message.
 */
async function requestFoodVision(body, signal) {
  if (!foodVisionReady()) throw Error(navigator.onLine === false ? 'You’re offline. Enter the food manually or try again when connected.' : MESSAGES.not_configured);
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw Error(MESSAGES.sign_in);
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000),
      headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + data.session.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (error) {
    if (error?.name === 'AbortError' && signal?.aborted) throw error;
    throw Error('Couldn’t reach Gemini. Check your connection and try again.', { cause: error });
  }
  const payload = await response.json().catch(() => ({}));
  if (payload.error === 'not_configured') { availability='disconnected'; checkedAt=0; }
  if (!response.ok) throw Object.assign(Error(MESSAGES[payload.error] || 'Gemini couldn’t answer. Try again or enter the food yourself.'), {code: payload.error});
  return payload.result;
}

export async function analyzeFood(file, mode, note = '', signal, context = '') {
  const image = await photoData(file);
  return requestFoodVision({mode, image, media_type:'image/jpeg', note: String(note).slice(0, 300), context: String(context).slice(0, 2000)}, signal);
}

let chatEndpointSupported = true;
const encodedPhotos = new WeakMap();

export async function talkToGemini(turns, file, photoAt, draft, signal, context = '') {
  const limit = 11;
  const recent = turns.slice(-limit);
  const position = photoAt - (turns.length - recent.length);
  if (file && !encodedPhotos.has(file)) encodedPhotos.set(file, photoData(file).catch(error => {
    encodedPhotos.delete(file);
    throw error;
  }));
  const image = file ? await encodedPhotos.get(file) : '';
  if (signal?.aborted) throw signal.reason;
  const priorFood = String(context).slice(0, 2000);
  if (chatEndpointSupported) {
    try {
      return await requestFoodVision({mode:'chat', turns:recent, image, image_turn:position,
        media_type:'image/jpeg', context:priorFood, draft:String(draft).slice(0, 2000)}, signal);
    } catch (error) {
      // The former endpoint treats unknown modes as invalid meal-photo requests.
      if (error.code !== 'bad_image') throw error;
      chatEndpointSupported = false;
    }
  }

  // Older deployments can still refine the same meal with the existing text or
  // image estimator. Send the recent corrections and the last edited estimate.
  const text = recent.at(-1)?.text || '';
  const history = recent.slice(0, -1).map(turn => (turn.role === 'user' ? 'I said: ' : 'Gemini: ') + turn.text).join('\n');
  const prompt = [draft && 'Current meal draft: ' + draft, history && 'Previous turns:\n' + history, priorFood].filter(Boolean).join('\n\n');
  const payload = file
    ? {mode:'meal', image, media_type:'image/jpeg', note:text.slice(0, 300), context:prompt.slice(0, 2000)}
    : {mode:'describe', note:text.slice(0, 600), context:prompt.slice(0, 2000)};
  const result = await requestFoodVision(payload, signal);
  return {
    ...result,
    reply: result.question || result.note || (result.items?.length ? 'Here’s the updated estimate. You can correct anything here.' : 'Tell me a little more about what you ate.'),
    update_estimate: !!result.items?.length,
  };
}
