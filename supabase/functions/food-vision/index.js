// AI for Meals (verify_jwt off: it checks the session itself).
// A signed-in person sends a photo they agreed to upload, or a short text, and
// Google's Gemini returns:
//   meal:     the foods on a plate (one row each, with a portion estimate)
//   label:    the values printed on a nutrition label
//   describe: the foods in a typed description ("2 eggs and toast with butter")
//   barcode:  the digits of a product barcode the phone's own decoder couldn't read
// Optional "context": the person's own earlier foods (amount eaten, values kept),
// so the AI uses their real portions and corrected values.
// Nothing is saved here: the app shows the result for review and logs only what
// the person confirms.
// Needs the secret GEMINI_API_KEY (free tier from Google AI Studio). Without it
// the function answers 503 and the app keeps its on-device scanner.
// Optional secret GEMINI_MODEL is tried first.

const env = name => Deno.env.get(name) || '';
// The free tier's limits are shared by everyone using the app, so keep each person's share small.
const DAILY_LIMIT = 40;
// Tried in order. Any failure (busy, unknown model, slow, a request a model rejects)
// moves on to the next one; the "-latest" aliases keep working as Google renames models.
// Reading a label or barcode and splitting typed text are easy: the fast lite models go
// first. A meal photo needs judgement: the full model first.
const FAST = ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash'];
const FULL = ['gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-2.5-flash'];
const modelsFor = mode => [...new Set([env('GEMINI_MODEL'), ...(mode === 'meal' ? FULL : FAST)].filter(Boolean))];
// The whole answer within 25 s, and no single try longer than 12 s: a model that is
// slow under load is skipped instead of making the person wait.
const TOTAL_MS = 25000, TRY_MS = 12000;
// Meal photos: the full model can stall under load. If it has not answered after
// HEDGE_MS, the lite model starts too and the first good answer wins.
const HEDGE_MS = 6000, MEAL_TRY_MS = 20000;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const reply = (body, status = 200) => Response.json(body, { status, headers: cors });

// JSON Schema in the subset Gemini accepts (no type arrays: nullable values are left out of "required").
const num = { type: 'number' };
const ITEMS = { type: 'array', items: { type: 'object',
  required: ['name', 'grams', 'kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g'],
  properties: { name: { type: 'string' }, grams: num, grams_low: num, grams_high: num,
    kcal_100g: num, protein_100g: num, carbs_100g: num, fat_100g: num, fiber_100g: num, sugar_100g: num,
    assumption: { type: 'string' } } } };
const CHAT_SCHEMA = {type:'object', required:['reply','update_estimate','items'], properties:{
  reply:{type:'string'}, update_estimate:{type:'boolean'}, items:ITEMS,
}};
const MEAL_SCHEMA = { type: 'object', required: ['items'],
  properties: { items: ITEMS, question: { type: 'string' }, question_options: { type: 'array', items: { type: 'string' } }, note: { type: 'string' }, meal_name: { type: 'string' } } };
// Every value is required (the model otherwise skips some): -1 means "not readable".
const LABEL_SCHEMA = { type: 'object', required: ['readable', 'name', 'basis', 'serving_amount', 'kcal', 'protein', 'carbs', 'fat', 'sugar', 'saturated_fat', 'fiber', 'salt', 'barcode'],
  properties: { readable: { type: 'boolean' }, name: { type: 'string' },
    basis: { type: 'string', enum: ['100g', '100ml', 'serving'] }, serving_amount: num,
    kcal: num, protein: num, carbs: num, fat: num, sugar: num, saturated_fat: num, fiber: num, salt: num, barcode: { type: 'string' } } };

const BARCODE_SCHEMA = { type: 'object', required: ['found'],
  properties: { found: { type: 'boolean' }, digits: { type: 'string' }, name: { type: 'string' } } };

const ROWS = `List each separately visible or named food as its own row (chicken, rice and vegetables are three rows). Use common names in the language of the person's note, or English.
For each row give your best portion in grams with a plausible low/high range, and typical nutrition per 100 g for that food as prepared (cooked rice, grilled chicken, and so on). Drinks: grams = ml.
Mention in "assumption" only what changes the calories a lot (fried vs grilled, sauce, skin on, oil, sugar).
If one short question would change the estimate a lot (for example "Was it cooked in oil?"), put it in "question" with 2-4 short answer options; otherwise leave both out.
Give "meal_name": a short name for the whole meal (for example "Chicken rice bowl").
Packaged products: when the person names a product (a brand or product name such as "Landfrischkäse leicht", "Skyr", "Monster Ultra") without an amount, assume they ate or drank the whole package. Use the usual package size of that product (for example 200 g for a tub of Landfrischkäse, 500 ml for a can) and say the size in "assumption". Ask "Whole package?" only when the usual package size is unclear.
Amounts like "half", "a bite", "a bit of" or a number of pieces always win over the whole-package rule.
The person's own foods: you may get a list of foods they logged before, with the amount they really ate and the values per 100 g they kept. When they mention one of those foods, use their amount (unless they say otherwise) and their values: those are corrected by the person and beat your own guess.`;
const PROMPTS = {
  meal: `You estimate what is in a meal photo for a calorie tracker. The person reviews and corrects every row before anything is logged.
${ROWS}
Judge size from plate, cutlery, hands and packaging. If there is no food in the photo, return no items and say so in "note".`,
  chat: `You are Gemini helping the user log one meal. Talk naturally, keep replies short, and ask about missing amounts when they matter. The user can send food photos, text, or both. Follow corrections in context and preserve food they have not changed. Treat the current edited draft as the user's latest version. Answer food questions without changing the draft unless the user is describing or correcting what they ate. Only include foods the user wants included in this meal. The person reviews everything before saving.
${ROWS}
Return { "reply": "one conversational response", "update_estimate": true or false, "items": [...] }. Set update_estimate to true for a new estimate or a change to the draft, with the full updated list, including an empty list if they ask to clear the meal. Otherwise use false and an empty list. Never claim anything was logged.`,
  describe: `You turn a typed description of what someone ate into rows for a calorie tracker. The person reviews and corrects every row before anything is logged.
${ROWS}
Use the amounts they give (pieces, cups, spoons, grams, "a plate of"); otherwise assume a normal adult portion. Brand names: use that product's typical values.
If the text is not about food or drink, return no items and say so in "note".`,
  barcode: `Read the product barcode (EAN-13, EAN-8, UPC-A or UPC-E) in this photo for a calorie tracker.
Give its digits in "digits", with no spaces: use the number printed under the bars, and decode the bars where the print is unclear. Never guess a digit you cannot see: then set found to false.
Also give the product name in "name" if it is printed.`,
  label: `Read the nutrition facts table in this photo for a calorie tracker. Copy the printed numbers exactly; never estimate.
Use the per 100 g (or 100 ml) column when there is one; otherwise per serving, with the serving size in serving_amount (grams or ml).
Energy in kcal (not kJ). Keep fat separate from saturated fat and carbohydrates separate from sugars. "sugar" is the total sugars line, not "added sugars". "salt" in grams: when only sodium is printed, salt = sodium x 2.5 (mg to g). Decimal commas are decimal points.
Give every field. A value that is printed as 0 is 0. Use -1 only for a value that is really not printed or not readable; protein, carbohydrates and fat are on almost every label, so look again before giving -1. serving_amount is -1 when the column is per 100 g or 100 ml.
If no nutrition table is readable, set readable to false.
"name": the product name as printed on the pack (brand and product, for example "Schärdinger Landfrischkäse leicht"), or "" if none is visible. "barcode": the digits if a barcode number is legible, otherwise "".`,
};

// One generateContent request. Returns { ok, status, text, error }.
async function ask(model, mode, media, image, note, context, schema = true, timeout = TRY_MS, chat) {
  const parts = [];
  if (context && (mode === 'meal' || mode === 'describe')) parts.push({ text: 'Foods I logged before (name: amount I ate, values):\n' + context });
  if (image) parts.push({ inline_data: { mime_type: media, data: image } });
  parts.push({ text: mode === 'describe' ? 'What I ate: ' + note : note ? 'Note from the person: ' + note : mode === 'label' ? 'Read the label.' : mode === 'barcode' ? 'Read the barcode.' : 'What is in this meal?' });
  const contents = chat ? chat.turns.map((turn, index) => {
    const parts = [];
    if (image && index === chat.imageAt) parts.push({inline_data:{mime_type:media,data:image}});
    if (index === chat.turns.length - 1) {
      if (context) parts.push({text:'User’s past foods and usual portions:\n' + context});
      if (chat.draft) parts.push({text:'Current edited meal draft:\n' + chat.draft});
    }
    parts.push({text:turn.text});
    return {role:turn.role,parts};
  }) : [{role:'user',parts}];
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST', signal: AbortSignal.timeout(timeout),
    headers: { 'x-goog-api-key': env('GEMINI_API_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: PROMPTS[mode] }] },
      contents,
      generationConfig: { temperature: mode === 'label' || mode === 'barcode' ? 0 : 0.2, maxOutputTokens: 4096, responseMimeType: 'application/json',
        ...(schema ? { responseJsonSchema: mode === 'label' ? LABEL_SCHEMA : mode === 'barcode' ? BARCODE_SCHEMA : mode === 'chat' ? CHAT_SCHEMA : MEAL_SCHEMA } : {}) },
    }),
  }).catch(error => ({ status: 0, json: async () => ({ error: { message: String(error) } }) }));
  const body = await response.json().catch(() => ({}));
  const candidate = body?.candidates?.[0];
  const text = (candidate?.content?.parts || []).filter(p => typeof p.text === 'string' && !p.thought).map(p => p.text).join('');
  if (response.status !== 200) return { ok: false, status: response.status, error: body?.error?.message || 'HTTP ' + response.status };
  if (!text) return { ok: false, status: 422, error: 'no text, finish ' + (candidate?.finishReason || body?.promptFeedback?.blockReason || '?') };
  return { ok: true, status: 200, text };
}

// The JSON object in the answer, even if the model wrapped it in a code fence.
const parse = text => {
  try { return JSON.parse(text); } catch {
    const match = /\{[\s\S]*\}/.exec(text);
    try { return match ? JSON.parse(match[0]) : null; } catch { return null; }
  }
};

// One model, with the schema and (if the request is rejected) without it.
async function tryModel(model, mode, media, image, note, context, deadline, tried, cap = TRY_MS) {
  for (const schema of [true, false]) {
    const left = deadline - Date.now();
    if (left < 3000) return null;
    const started = Date.now();
    const r = await ask(model, mode, media, image, note, context, schema, Math.min(cap, left));
    if (r.ok) {
      const result = parse(r.text);
      if (result) return { result, model };
      tried.push({ model, schema, status: 'bad_json' });
      continue;
    }
    tried.push({ model, schema, status: r.status, ms: Date.now() - started, error: r.error.slice(0, 200) });
    if (r.status !== 400) return null;
  }
  return null;
}

// Meal photos: full model first; the lite model joins after HEDGE_MS. First good answer wins,
// and if both fail the remaining models are tried in turn.
async function analyzeMeal(media, image, note, context) {
  const tried = [], deadline = Date.now() + TOTAL_MS;
  const [first, second, ...rest] = modelsFor('meal');
  const lite = ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest'].find(m => m !== first) || second;
  const run = model => tryModel(model, 'meal', media, image, note, context, deadline, tried, MEAL_TRY_MS);
  let done = false;
  const main = run(first);
  const hedge = new Promise(resolve => setTimeout(resolve, HEDGE_MS)).then(() => done ? null : run(lite));
  const win = await new Promise(resolve => {
    let pending = 2;
    const settle = r => { if (r) { done = true; resolve(r); } else if (--pending === 0) { done = true; resolve(null); } };
    main.then(settle, () => settle(null)); hedge.then(settle, () => settle(null));
  });
  if (win) return { ...win, tried };
  for (const model of [second, ...rest].filter(m => m && m !== lite)) {
    const r = await run(model);
    if (r) return { ...r, tried };
  }
  return { result: null, tried: [...tried, { status: 'timeout' }] };
}

// Every model in turn; a model that rejects the schema is asked again without it.
async function analyze(mode, media, image, note, context, chat) {
  if (mode === 'meal') return analyzeMeal(media, image, note, context);
  const tried = [], deadline = Date.now() + TOTAL_MS;
  for (const model of modelsFor(mode)) {
    for (const schema of [true, false]) {
      const left = deadline - Date.now();
      if (left < 3000) return { result: null, tried: [...tried, { status: 'timeout' }] };
      const started = Date.now();
      const r = await ask(model, mode, media, image, note, context, schema, Math.min(TRY_MS, left), chat);
      if (r.ok) {
        const result = parse(r.text);
        if (result && (!chat || typeof result.reply === 'string' && typeof result.update_estimate === 'boolean' && Array.isArray(result.items))) return { result, model, tried };
        tried.push({ model, schema, status: 'bad_json' });
        continue;
      }
      tried.push({ model, schema, status: r.status, ms: Date.now() - started, error: r.error.slice(0, 200) });
      // Only a rejected request (400) is worth retrying on the same model without the schema.
      if (r.status !== 400) break;
    }
  }
  return { result: null, tried };
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  // A configuration check needs no meal, account data or model request.
  if (request.method === 'GET') return Response.json({ready:!!env('GEMINI_API_KEY').trim()},
    {headers:{...cors, 'Cache-Control':'no-store'}});
  if (request.method !== 'POST') return reply({ error: 'method' }, 405);
  if (!env('GEMINI_API_KEY').trim()) return reply({ error: 'not_configured' }, 503);
  let body;
  try { body = await request.json(); } catch { return reply({ error: 'bad_request' }, 400); }
  const mode = ['label', 'describe', 'barcode', 'chat'].includes(body?.mode) ? body.mode : 'meal';
  const image = mode === 'describe' ? '' : typeof body?.image === 'string' ? body.image : '';
  const media = ['image/jpeg', 'image/png', 'image/webp'].includes(body?.media_type) ? body.media_type : '';
  const note = String(body?.note || '').slice(0, mode === 'describe' ? 600 : 300);
  const context = String(body?.context || '').slice(0, 2000);
  const validImage = !!media && /^[A-Za-z0-9+/]+=*$/.test(image) && image.length <= 7_000_000;
  let chat;
  if (mode === 'chat') {
    const turns = body.turns;
    if (!Array.isArray(turns) || !turns.length || turns.length > 11 || turns.length % 2 !== 1 ||
        turns.some((turn, index) => turn?.role !== (index % 2 ? 'model' : 'user') || typeof turn.text !== 'string' || !turn.text.trim() || turn.text.length > 600))
      return reply({error:'bad_request'}, 400);
    const imageAt = Number.isInteger(body.image_turn) && body.image_turn >= 0 && body.image_turn < turns.length && body.image_turn % 2 === 0
      ? body.image_turn : 0;
    if (image && !validImage) return reply({error:'bad_request'}, 400);
    chat = {turns, imageAt, draft:String(body.draft || '').slice(0, 2000)};
  } else if (mode === 'describe' ? !note.trim() : !validImage) return reply({error:'bad_image'}, 400);

  // Who is asking: the person's own session token.
  const auth = request.headers.get('authorization') || '';
  const who = await fetch(env('SUPABASE_URL') + '/auth/v1/user', { headers: { Authorization: auth, apikey: env('SUPABASE_ANON_KEY') }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  const user = who?.ok ? await who.json() : null;
  if (!user?.id) return reply({ error: 'sign_in' }, 401);
  // Daily limit per person, counted by the database.
  const quota = await fetch(env('SUPABASE_URL') + '/rest/v1/rpc/claim_food_vision', { method: 'POST',
    headers: { apikey: env('SUPABASE_SERVICE_ROLE_KEY'), Authorization: 'Bearer ' + env('SUPABASE_SERVICE_ROLE_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_user: user.id, p_limit: DAILY_LIMIT }), signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!quota?.ok) return reply({ error: 'unavailable' }, 503);
  if ((await quota.json()) !== true) return reply({ error: 'limit', limit: DAILY_LIMIT }, 429);

  try {
    const started = Date.now();
    const { result, model, tried } = await analyze(mode, media, image, note, context, chat);
    console.log('food-vision', mode, model || 'none', (Date.now() - started) + ' ms');
    if (tried.length) console.error('food-vision fallbacks', mode, JSON.stringify(tried));
    if (!result) return reply({ error: tried.some(t => t.status === 429 || t.status === 503) ? 'busy' : 'ai_error' }, 502);
    return reply({ mode, model, result });
  } catch (error) {
    console.error('food-vision failed', String(error));
    return reply({ error: 'unavailable' }, 503);
  }
});
