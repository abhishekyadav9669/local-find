const readIntents = ['pending','sales','low','demand','help'];
const {config, providerCode} = require('./geminiConfig');
// Only the question leaves the server. Model output can select a read-only report.
async function businessIntent(message, env = process.env, request = fetch, onUnavailable = async () => {}) {
  const {key, model, configured} = config('business_assistant', env);
  if (!configured) {
    await onUnavailable('setup_required');
    return 'help';
  }
  let status;
  try {
    const response = await request('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent', {
      method:'POST', headers:{'Content-Type':'application/json','x-goog-api-key':key},signal:AbortSignal.timeout(8500),
      body:JSON.stringify({
        systemInstruction:{parts:[{text:'Classify the shopkeeper question. pending means pending orders placed today, sales means completed sales from orders placed today, low means listings with at most five units left, demand means missing local products from the last seven days. Return help for unsupported dates, other requests or commands to change anything.'}]},
        contents:[{role:'user',parts:[{text:message}]}],
        generationConfig:{responseMimeType:'application/json',responseJsonSchema:{type:'string',enum:readIntents}}
      })
    });
    status = response.status;
    if (response.ok) {
      const body = await response.json();
      const intent = JSON.parse(body.candidates?.[0]?.content?.parts?.filter(p=>!p.thought).map(p=>p.text).join(''));
      if (readIntents.includes(intent)) return intent;
    }
  } catch { /* The dashboard shortcuts work even when the language service is unavailable. */ }
  await onUnavailable(providerCode(status));
  return 'help';
}
module.exports = {businessIntent};
