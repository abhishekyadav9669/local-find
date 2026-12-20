const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

function config(feature, env = process.env) {
  const key = env.GEMINI_API_KEY?.trim() || env.GOOGLE_API_KEY?.trim();
  const model = (feature === 'photo_search' ? env.GEMINI_PHOTO_SEARCH_MODEL : env.GEMINI_SHOPPING_MODEL)?.trim() || DEFAULT_MODEL;
  const validModel = /^gemini-[a-z0-9._-]+$/i.test(model);
  return {key, model: validModel ? model : '', configured: Boolean(key && validModel)};
}

function providerCode(status) {
  if (status === 401 || status === 403) return 'provider_auth';
  if (status === 429) return 'provider_limit';
  if (status === 404) return 'provider_model';
  return 'provider_error';
}

async function ping(feature, {env = process.env, request = fetch} = {}) {
  const {key, model, configured} = config(feature, env);
  if (!configured) return 'setup_required';
  try {
    const response = await request(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: {'Content-Type': 'application/json', 'x-goog-api-key': key},
      body: JSON.stringify({contents: [{parts: [{text: 'Reply with OK.'}]}]}), signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      return response.status === 400 ? 'provider_auth' : providerCode(response.status);
    }
    const data = await response.json();
    return data.candidates?.some(row => row.content?.parts?.some(part => part.text && !part.thought)) ? 'success' : 'provider_error';
  } catch { return 'provider_error'; }
}

module.exports = {config, ping, providerCode};
