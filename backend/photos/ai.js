const sharp = require('sharp');
const {createHash} = require('node:crypto');
const {readFile} = require('node:fs/promises');
const path = require('node:path');
const {fail} = require('../middleware/access');
const presets = require('../../shared/photoStudioPresets.json');

const MAX_PROMPT = 1200;
const MAX_RESPONSE = 24 * 1024 * 1024;
const DEFAULT_MODEL = 'gpt-image-2.5-sunburst';
const DEFAULT_GEMINI_MODEL = 'gemini-nano-banana-2.1';
const CLOUDFLARE_MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const PROVIDER_LABELS = {gemini: 'Google Gemini', openai: 'OpenAI', cloudflare: 'Cloudflare Workers AI'};
let active = 0;

function providerKey(provider, env) {
  const keys = {
    gemini: [env.GEMINI_API_KEY, env.GOOGLE_API_KEY],
    openai: [env.OPENAI_API_KEY],
    cloudflare: [env.CLOUDFLARE_AI_API_TOKEN],
  }[provider];
  return keys.map(key => key?.trim()).find(key => key && !/^(your[_ -]|replace|sk-your|example)/i.test(key));
}

function configuration(env = process.env) {
  const requested = (env.PHOTO_AI_PROVIDER || '').trim().toLowerCase();
  const provider = requested || (providerKey('gemini', env) || !providerKey('openai', env) ? 'gemini' : 'openai');
  const validProvider = Object.hasOwn(PROVIDER_LABELS, provider);
  const key = validProvider && providerKey(provider, env);
  const genericModel = (env.PHOTO_AI_MODEL || '').trim();
  let model = '';
  let configurationError = '';
  switch (provider) {
    case 'gemini':
      model = env.GEMINI_IMAGE_MODEL?.trim() || (genericModel.startsWith('gemini-') ? genericModel : DEFAULT_GEMINI_MODEL);
      if (!/^gemini-[a-z0-9._-]+$/i.test(model) || !/image|banana/i.test(model)) configurationError = 'Choose a Gemini model that supports image generation and editing.';
      break;
    case 'openai':
      model = env.OPENAI_IMAGE_MODEL?.trim() || (genericModel.startsWith('gpt-image-') ? genericModel : DEFAULT_MODEL);
      break;
    case 'cloudflare':
      model = CLOUDFLARE_MODEL;
      if (!/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID?.trim() || '') || !key) configurationError = 'Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_API_TOKEN in the backend environment.';
      break;
    default:
      configurationError = 'Set PHOTO_AI_PROVIDER to cloudflare, gemini or openai.';
  }
  return {
    provider,
    providerLabel: validProvider ? PROVIDER_LABELS[provider] : 'AI image service',
    configured: Boolean(key && !configurationError),
    configurationError,
    model,
    apiVersion: provider === 'gemini' && model.endsWith('-preview') ? 'v1beta' : 'v1',
    quality: provider === 'openai' ? (env.PHOTO_AI_QUALITY === 'medium' ? 'medium' : 'high') : '1K',
    timeoutMs: Math.min(300000, Math.max(30000, Number(env.PHOTO_AI_TIMEOUT_MS) || 180000)),
    maxPromptLength: MAX_PROMPT,
  };
}

function requestOptions(body) {
  const preset = presets.find(item => item.id === (body.preset || 'catalogue'));
  if (!preset) fail(400, 'Choose an available photo style.');
  if (body.prompt !== undefined && typeof body.prompt !== 'string') fail(400, 'Describe your photo using text.');
  const prompt = (body.prompt || '').trim();
  if (prompt.length > MAX_PROMPT || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(prompt)) fail(400, `Keep your photo instructions within ${MAX_PROMPT} characters.`);
  const color = body.color || '#c8d8c9';
  if (typeof color !== 'string' || !/^#[a-f0-9]{6}$/i.test(color)) fail(400, 'Choose a valid background colour.');
  const productName = typeof body.productName === 'string' ? body.productName.trim().slice(0, 180) : '';
  const productCategory = typeof body.productCategory === 'string' ? body.productCategory.trim().slice(0, 80) : '';
  return {preset: preset.id, prompt, color, productName, productCategory};
}

function buildPrompt(options, hasStage = false) {
  const preset = presets.find(item => item.id === options.preset);
  if (!preset) fail(400, 'Choose an available photo style.');
  return [
    'Edit the supplied photograph into one sharp, photorealistic square ecommerce photograph. The uploaded image is the source of truth for the product.',
    ...(hasStage ? ['Image 0 is the merchant’s actual product. Place that product within the presentation of image 1. Image 1 is an empty reference set for light, surfaces, composition and depth. Adapt its setting to the product category, selected colour and instructions.'] : []),
    preset.prompt,
    ...(options.preset === 'brand' ? [`Apply ${options.color} to the set, backdrop and platforms while retaining the product’s original colours.`] : []),
    ...(options.productName ? [`Product name for context: ${JSON.stringify(options.productName)}. Keep it out of the photograph unless it appears on the original label.`] : []),
    ...(options.productCategory ? [`Product category for context: ${JSON.stringify(options.productCategory)}.`] : []),
    ...(options.prompt ? [`Shopkeeper's styling instructions, subject to product fidelity: ${JSON.stringify(options.prompt)}`] : []),
    'Preserve the product’s actual shape, colours, proportions, material, condition, quantity, logos and included parts. Keep all visible product text exactly as in the source image. Retain the original view wherever a new angle would expose unseen features. Avoid added accessories, people, text overlays, watermarks, fake reflections, cutout halos and floating objects.',
  ].join('\n\n');
}

async function prepareImage(buffer) {
  let metadata;
  try { metadata = await sharp(buffer, {limitInputPixels: 24000000, animated: false}).metadata(); }
  catch { fail(400, 'This photo could not be opened. Choose another JPEG, PNG or WebP.'); }
  if (!['jpeg', 'png', 'webp'].includes(metadata.format) || (metadata.pages || 1) > 1 || Math.min(metadata.width, metadata.height) < 160) fail(400, 'Choose a still JPEG, PNG or WebP photo with at least 160 pixels on each side.');
  return sharp(buffer, {limitInputPixels: 24000000}).rotate().resize(1600, 1600, {fit: 'inside', withoutEnlargement: true}).flatten({background: '#fff'}).jpeg({quality: 94}).toBuffer();
}

function providerError(status, code, provider = 'openai', details = []) {
  if (provider === 'cloudflare') {
    if (Number(code) === 3036) return 'Cloudflare Workers AI has used its daily free allocation. Try again after it resets at 00:00 UTC.';
    if (status === 401 || status === 403) return 'Cloudflare could not authorize image editing. Ask the administrator to check the Account ID and Workers AI token permissions.';
    if (status === 429 || Number(code) === 3040) return 'Cloudflare Workers AI is busy. Wait a moment, then try again.';
    if (status === 400 || status === 413) return 'Cloudflare could not edit this photo. Try a different image or simpler instructions.';
  }
  if (provider === 'gemini') {
    const reasons = Array.isArray(details) ? details.map(item => item.reason) : [];
    if (status === 401 || reasons.includes('API_KEY_INVALID')) return 'The Gemini API key could not be verified. Ask the administrator to update it.';
    if (reasons.some(reason => /^API_KEY_/.test(reason || '')) || reasons.includes('SERVICE_DISABLED')) return 'Gemini access is blocked by this API key’s service or application restrictions. Ask the administrator to check the Google AI project settings.';
    if (status === 429 || code === 'RESOURCE_EXHAUSTED') return 'The Gemini image quota or request limit has been reached. Check the project’s quota and billing before trying again.';
    if (code === 'FAILED_PRECONDITION') return 'Gemini image editing is not enabled for this project. Ask the administrator to check billing, supported region and image-model access.';
    if (status === 403 || status === 404) return 'This Gemini image model is not available to the configured project. Ask the administrator to check model access and the selected model.';
    if (status === 400) return 'Gemini could not accept this image-editing request. Check the configured image model and try a clearer photo or simpler instructions.';
  }
  if (code === 'insufficient_quota' || code === 'billing_hard_limit_reached') return 'AI photo credits are unavailable. Ask the administrator to check the image service billing.';
  if (status === 401) return 'The image service key could not be verified. Ask the administrator to update it.';
  if (status === 403 || status === 404) return 'This image model is not available to the configured account. Ask the administrator to check model access and verification.';
  if (status === 429) return 'The image service is busy. Wait a moment, then try again.';
  if (['moderation_blocked', 'content_policy_violation', 'image_generation_user_error'].includes(code)) return 'The image service could not edit this photo or prompt. Try a clearer product photo or simpler instructions.';
  return 'The image service could not finish this photo. Your original is safe; please try again later.';
}

async function editRequest(config, buffer, options, env) {
  if (config.provider === 'cloudflare') {
    // Keep both reference dimensions below Cloudflare's 512-pixel limit, without cropping.
    const reference = await sharp(buffer).resize(504, 504, {fit: 'inside', withoutEnlargement: true}).jpeg({quality: 94}).toBuffer();
    const {stage} = presets.find(item => item.id === options.preset) || {};
    const stageImage = stage ? await readFile(path.join(__dirname, '../../shared/photo-studio-stages', `${stage}.jpg`)).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    }) : undefined;
    const body = new FormData();
    body.set('prompt', buildPrompt(options, Boolean(stageImage)));
    body.set('input_image_0', new Blob([reference], {type: 'image/jpeg'}), 'product.jpg');
    if (stageImage) body.set('input_image_1', new Blob([stageImage], {type: 'image/jpeg'}), 'studio-stage.jpg');
    body.set('width', '1024');
    body.set('height', '1024');
    return {
      url: `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID.trim()}/ai/run/${config.model}`,
      headers: {Authorization: `Bearer ${providerKey('cloudflare', env)}`},
      body,
    };
  }
  const prompt = buildPrompt(options);
  if (config.provider === 'gemini') {
    return {
      url: `https://generativelanguage.googleapis.com/${config.apiVersion}/models/${encodeURIComponent(config.model)}:generateContent`,
      headers: {'x-goog-api-key': providerKey('gemini', env), 'Content-Type': 'application/json'},
      body: {
        contents: [{role: 'user', parts: [{text: prompt}, {inlineData: {mimeType: 'image/jpeg', data: buffer.toString('base64')}}]}],
        generationConfig: {
          responseModalities: ['IMAGE'],
          imageConfig: {aspectRatio: '1:1', ...(config.model.startsWith('gemini-2.5-') ? {} : {imageSize: '1K'})},
        },
      },
    };
  }
  return {
    url: 'https://api.openai.com/v1/images/edits',
    headers: {'Authorization': `Bearer ${providerKey('openai', env)}`, 'Content-Type': 'application/json'},
    body: {
      model: config.model,
      images: [{image_url: 'data:image/jpeg;base64,' + buffer.toString('base64')}],
      prompt,
      quality: config.quality,
      size: '1024x1024',
      output_format: 'jpeg',
      output_compression: 92,
      n: 1,
      safety_identifier: createHash('sha256').update('localfind-photo:' + options.accountId).digest('hex'),
    },
  };
}

function resultImage(data, provider) {
  if (provider === 'cloudflare') return data.result?.image;
  if (provider !== 'gemini') return data.data?.[0]?.b64_json;
  const candidate = data.candidates?.[0];
  if (data.promptFeedback?.blockReason || ['SAFETY', 'IMAGE_SAFETY', 'PROHIBITED_CONTENT', 'IMAGE_PROHIBITED_CONTENT', 'BLOCKLIST', 'RECITATION'].includes(candidate?.finishReason)) throw new Error('Gemini could not edit this photo or prompt. Try a clearer product photo or simpler instructions.');
  // Thinking images are not final product photos. Only accept the model's output image.
  for (const part of candidate?.content?.parts || []) {
    const image = part.inlineData || part.inline_data;
    if (!part.thought && image?.data && /^image\/(png|jpeg|webp)$/.test(image.mimeType || image.mime_type || '')) return image.data;
  }
  throw new Error('Gemini did not return an edited photo. Try simpler instructions or ask the administrator to check the image model.');
}

async function responseJson(response) {
  if (!response.body?.getReader) return response.json();
  const reader = response.body.getReader();
  let size = 0;
  const chunks = [];
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_RESPONSE) { await reader.cancel(); throw new Error('The image service returned an oversized response. Please try again.'); }
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } finally { reader.releaseLock(); }
}

async function editPhoto(buffer, options, progress = () => {}, {fetchImpl = globalThis.fetch, env = process.env} = {}) {
  const config = configuration(env);
  if (!config.configured) fail(503, config.configurationError || 'AI photo editing needs an image service key. Ask the administrator to complete setup.');
  if (active >= 2) fail(429, 'Photo studio is busy. Please try again shortly.');
  active += 1;
  try {
    progress('Editing your product photo');
    // One provider request per preview. A timed-out generation may still count towards quota.
    const request = await editRequest(config, buffer, options, env);
    const response = await fetchImpl(request.url, {
      method: 'POST',
      headers: request.headers,
      signal: AbortSignal.timeout(config.timeoutMs),
      body: request.body instanceof FormData ? request.body : JSON.stringify(request.body),
    });
    let data;
    try { data = await responseJson(response); }
    catch { throw new Error('The image service returned an unreadable result. Please try again later.'); }
    if (config.provider === 'cloudflare' && (!response.ok || data.success === false)) throw new Error(providerError(response.status, data.errors?.[0]?.code, config.provider));
    if (!response.ok) throw new Error(providerError(response.status, config.provider === 'gemini' ? data.error?.status : data.error?.code, config.provider, data.error?.details));
    const encoded = resultImage(data, config.provider);
    if (typeof encoded !== 'string' || encoded.length > 16 * 1024 * 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new Error('The image service did not return a valid photo. Please try again.');
    progress('Preparing your preview');
    const output = Buffer.from(encoded, 'base64');
    const metadata = await sharp(output, {limitInputPixels: 24000000}).metadata();
    if (!['jpeg', 'png', 'webp'].includes(metadata.format) || (metadata.pages || 1) > 1 || metadata.width !== metadata.height || metadata.width < 512) throw new Error('The image service returned an unexpected photo size. Please try again.');
    // Keep the actual generated resolution; do not advertise upscaled output as extra detail.
    const image = await sharp(output, {limitInputPixels: 24000000}).rotate().flatten({background: '#fff'}).jpeg({quality: 90, mozjpeg: true}).toBuffer();
    return {imageUrl: 'data:image/jpeg;base64,' + image.toString('base64'), width: metadata.width, height: metadata.height, mode: 'ai', style: 'ai', provider: config.provider, preset: options.preset, warning: 'AI can alter fine details. Compare the label, colour and shape with your original before using this photo.'};
  } catch (error) {
    if (['TimeoutError', 'AbortError'].includes(error.name)) throw new Error('The image service timed out. Your original is safe. This request will not be retried automatically.');
    if (error instanceof TypeError) throw new Error('The image service could not be reached. Please try again later.');
    throw error;
  } finally { active -= 1; }
}

module.exports = {configuration, requestOptions, buildPrompt, prepareImage, editPhoto, isBusy: () => active >= 2};
