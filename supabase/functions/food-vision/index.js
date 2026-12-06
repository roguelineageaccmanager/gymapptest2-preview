// Food photo analysis for Meals (deployed 6 Dec 2026, verify_jwt off: it checks the session itself).
// A signed-in person sends one photo they agreed to upload; Google's Gemini
// returns either the foods on a plate (one row each, with a portion estimate)
// or the values on a nutrition label. Nothing is saved here: the app shows the
// result for review and logs only what the person confirms.
// Needs the secret GEMINI_API_KEY (free tier from Google AI Studio). Without it
// the function answers 503 and the app keeps its on-device scanner.
// Optional secret GEMINI_MODEL overrides the model.

const env = name => Deno.env.get(name) || '';
// The free tier's limits are shared by everyone using the app, so keep each person's share small.
const DAILY_LIMIT = 25;
// Tried in order; the next one is used when a model is unknown, busy or out of free quota.
const MODELS = [env('GEMINI_MODEL'), 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'].filter(Boolean);
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body, status = 200) => Response.json(body, { status, headers: cors });

const n = { type: ['number', 'null'] };
const MEAL_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['items', 'question', 'question_options', 'note'],
  properties: {
    items: { type: 'array', items: { type: 'object', additionalProperties: false,
      required: ['name', 'grams', 'grams_low', 'grams_high', 'kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g', 'assumption'],
      properties: { name: { type: 'string' }, grams: { type: 'number' }, grams_low: n, grams_high: n,
        kcal_100g: { type: 'number' }, protein_100g: { type: 'number' }, carbs_100g: { type: 'number' }, fat_100g: { type: 'number' },
        assumption: { type: ['string', 'null'] } } } },
    question: { type: ['string', 'null'] },
    question_options: { type: 'array', items: { type: 'string' } },
    note: { type: ['string', 'null'] },
  },
};
const LABEL_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['readable', 'name', 'basis', 'serving_amount', 'kcal', 'protein', 'carbs', 'fat', 'sugar', 'saturated_fat', 'salt', 'barcode'],
  properties: { readable: { type: 'boolean' }, name: { type: ['string', 'null'] },
    basis: { type: 'string', enum: ['100g', '100ml', 'serving'] }, serving_amount: n,
    kcal: n, protein: n, carbs: n, fat: n, sugar: n, saturated_fat: n, salt: n, barcode: { type: ['string', 'null'] } },
};
const MEAL_PROMPT = `You estimate what is in a meal photo for a calorie tracker. The person reviews and corrects every row before anything is logged.
List each separately visible food as its own row (chicken, rice and vegetables are three rows). Use common names in the language of the person's note, or English.
For each row give your best portion in grams with a plausible low/high range, and typical nutrition per 100 g for that food as prepared (cooked rice, grilled chicken, and so on).
Judge size from plate, cutlery, hands and packaging. Mention in "assumption" only what changes the calories a lot (fried vs grilled, sauce, skin on, oil).
If one short question would change the estimate a lot (for example "Was it cooked in oil?"), put it in "question" with 2-4 short answer options; otherwise null and an empty list.
If there is no food in the photo, return no items and say so in "note".`;
const LABEL_PROMPT = `Read the nutrition facts table in this photo for a calorie tracker. Copy the printed numbers exactly; never estimate.
Use the per 100 g (or 100 ml) column when there is one; otherwise per serving, with the serving size in serving_amount (grams or ml).
Energy in kcal (not kJ). Keep fat separate from saturated fat and carbohydrates separate from sugars. Decimal commas are decimal points.
A value that is printed as 0 is 0; a value you cannot read is null. If no nutrition table is readable, set readable to false.
Also give the product name if printed, and the barcode digits if a barcode number is legible.`;

// One request to the Gemini Interactions API. store:false keeps Google from keeping the
// conversation object; free-tier inputs may still be used to improve Google's products.
async function ask(model, mode, media, image, note) {
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST', signal: AbortSignal.timeout(50000),
    headers: { 'x-goog-api-key': env('GEMINI_API_KEY'), 'Content-Type': 'application/json', 'Api-Revision': '2026-05-20' },
    body: JSON.stringify({
      model, store: false,
      system_instruction: mode === 'label' ? LABEL_PROMPT : MEAL_PROMPT,
      input: [
        { type: 'image', data: image, mime_type: media },
        { type: 'text', text: note ? 'Note from the person: ' + note : (mode === 'label' ? 'Read the label.' : 'What is in this meal?') },
      ],
      generation_config: { thinking_level: 'low', max_output_tokens: 4000 },
      response_format: { type: 'text', mime_type: 'application/json', schema: mode === 'label' ? LABEL_SCHEMA : MEAL_SCHEMA },
    }),
  });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

// The text answer: output_text when present, otherwise the text of the model's output steps.
const answerText = body => typeof body?.output_text === 'string' && body.output_text ? body.output_text
  : (body?.steps || []).filter(step => step?.type === 'model_output')
    .flatMap(step => step.content || []).filter(part => part?.type === 'text').map(part => part.text).join('');

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (request.method !== 'POST') return reply({ error: 'method' }, 405);
  if (!env('GEMINI_API_KEY')) return reply({ error: 'not_configured' }, 503);
  // Who is asking: the person's own session token.
  const auth = request.headers.get('authorization') || '';
  const who = await fetch(env('SUPABASE_URL') + '/auth/v1/user', { headers: { Authorization: auth, apikey: env('SUPABASE_ANON_KEY') }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  const user = who?.ok ? await who.json() : null;
  if (!user?.id) return reply({ error: 'sign_in' }, 401);
  let body;
  try { body = await request.json(); } catch { return reply({ error: 'bad_request' }, 400); }
  const mode = body?.mode === 'label' ? 'label' : 'meal';
  const image = typeof body?.image === 'string' ? body.image : '';
  const media = ['image/jpeg', 'image/png', 'image/webp'].includes(body?.media_type) ? body.media_type : '';
  if (!media || !/^[A-Za-z0-9+/]+=*$/.test(image) || image.length > 7_000_000) return reply({ error: 'bad_image' }, 400);
  const note = String(body?.note || '').slice(0, 300);
  // Daily limit per person, counted by the database.
  const quota = await fetch(env('SUPABASE_URL') + '/rest/v1/rpc/claim_food_vision', { method: 'POST',
    headers: { apikey: env('SUPABASE_SERVICE_ROLE_KEY'), Authorization: 'Bearer ' + env('SUPABASE_SERVICE_ROLE_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_user: user.id, p_limit: DAILY_LIMIT }), signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!quota?.ok) return reply({ error: 'unavailable' }, 503);
  if ((await quota.json()) !== true) return reply({ error: 'limit', limit: DAILY_LIMIT }, 429);

  try {
    let result = null;
    for (const model of MODELS) {
      result = await ask(model, mode, media, image, note);
      if (![404, 429, 500, 503].includes(result.status)) break;
    }
    const { status, body: answer } = result;
    if (status === 429) return reply({ error: 'busy' }, 503);
    if (status >= 400) return reply({ error: 'ai_error', status }, 502);
    if (answer?.status && answer.status !== 'completed') return reply({ error: answer.status === 'failed' ? 'declined' : 'ai_error' }, 422);
    const text = answerText(answer);
    if (!text) return reply({ error: 'declined' }, 422);
    return reply({ mode, result: JSON.parse(text) });
  } catch {
    return reply({ error: 'unavailable' }, 503);
  }
});
