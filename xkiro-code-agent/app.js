/* ══════════════════════════════════════════════════════════════════════
   xkode — web code agent (opencode-style) — vanilla JS, no build step
   Providers: xKiro (api.xkiro.com/v1) · NVIDIA NIM (integrate.api.nvidia.com/v1)
   CORS: optional pass-through xyzcorsproxy.blomsakalaka.workers.dev/?url=
   ══════════════════════════════════════════════════════════════════════ */
'use strict';

/* ───────────────────────── 1. CONFIG / TEMPLATES ───────────────────── */

const DEFAULT_CORS = 'https://xyzcorsproxy.blomsakalaka.workers.dev';

const PROVIDERS = {
  xkiro: {
    id: 'xkiro',
    name: 'xKiro (xkiro.com)',
    baseUrl: 'https://api.xkiro.com/v1',
    chatPath: '/chat/completions',
    modelsPath: '/models',
    auth: 'bearer',
    cors: false,              // xKiro sends CORS headers; proxy optional
    defaultModel: 'qwen/qwen3.8-max',
    keyHint: 'xkiro dashboard → API keys',
  },
  nvidia: {
    id: 'nvidia',
    name: 'NVIDIA NIM (build.nvidia.com)',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    chatPath: '/chat/completions',
    modelsPath: '/models',
    auth: 'bearer',
    cors: true,               // NIM has no browser CORS → proxy on by default
    defaultModel: 'nvidia/llama-3.3-nemotron-super-49b-v1.5',
    keyHint: 'build.nvidia.com → Get API Key (nvapi-…)',
  },
  nim_local: {
    id: 'nim_local',
    name: 'NIM self-hosted (localhost:8000)',
    baseUrl: 'http://localhost:8000/v1',
    chatPath: '/chat/completions',
    modelsPath: '/models',
    auth: 'bearer',
    cors: false,
    defaultModel: 'meta/llama-3.1-8b-instruct',
    keyHint: 'usually not required',
  },
  custom: {
    id: 'custom',
    name: 'Custom OpenAI-compatible',
    baseUrl: 'https://api.openai.com/v1',
    chatPath: '/chat/completions',
    modelsPath: '/models',
    auth: 'bearer',
    cors: true,
    defaultModel: '',
    keyHint: 'any /v1/chat/completions endpoint',
  },
};

/* Bundled fallback catalog — used before/if GET /v1/models fails.
   Snapshot of the live xKiro catalog (2026-08-28) + NVIDIA NIM catalog. */
const CATALOG = {
  xkiro: [
    // ── requested / headline models ──────────────────────────────
    { id:'qwen/qwen3.8-max',                  name:'Qwen3.8 Max',            tier:'premium', ctx:1000000, vision:true,  tools:true, reasoning:true },
    { id:'qwen/qwen3.8-max:free',             name:'Qwen3.8 Max (Free)',     tier:'free',    ctx:1000000, vision:true,  tools:true, reasoning:true },
    { id:'deepseek/deepseek-v4-flash-0731',   name:'DeepSeek V4 Flash 0731', tier:'premium', ctx:1048576, vision:false, tools:true, reasoning:true },
    { id:'moonshotai/kimi-k3',                name:'Kimi K3',                tier:'premium', ctx:1000000, vision:true,  tools:true, reasoning:true,
      efforts:{ levels:['low','high','max'], default:'max' } },
    // ── qwen ─────────────────────────────────────────────────────
    { id:'qwen/qwen3.7-max',        name:'Qwen3.7 Max',        tier:'premium', ctx:1000000, tools:true, reasoning:true },
    { id:'qwen/qwen3.7-max:free',   name:'Qwen3.7 Max (Free)', tier:'free',    ctx:1000000, tools:true, reasoning:true },
    { id:'qwen/qwen3.7-plus',       name:'Qwen3.7 Plus',       tier:'premium', ctx:1000000, vision:true, tools:true, reasoning:true },
    { id:'qwen/qwen3.6-plus',       name:'Qwen3.6 Plus',       tier:'premium', ctx:1000000, vision:true, tools:true, reasoning:true },
    { id:'qwen/qwen3.6-max-preview:free', name:'Qwen3.6 Max Preview (Free)', tier:'free', ctx:262144, tools:true, reasoning:true },
    { id:'qwen/qwen3.5-plus',       name:'Qwen3.5 Plus',       tier:'premium', ctx:1000000, vision:true, tools:true, reasoning:true },
    { id:'qwen/qwen3.5-flash:free', name:'Qwen3.5 Flash (Free)', tier:'free',  ctx:1000000, vision:true, tools:true, reasoning:true },
    { id:'qwen/qwen3-coder-plus:free', name:'Qwen3 Coder Plus (Free)', tier:'free', ctx:1048576, vision:true, tools:true, reasoning:true },
    { id:'qwen/qwen3-max:free',     name:'Qwen3 Max (Free)',   tier:'free',    ctx:262144, vision:true, tools:true, reasoning:true },
    { id:'qwen/qwen3-vl-plus:free', name:'Qwen3 VL Plus (Free)', tier:'free',  ctx:262144, vision:true, tools:true, reasoning:true },
    // ── deepseek ─────────────────────────────────────────────────
    { id:'deepseek/deepseek-v4-pro',            name:'DeepSeek V4 Pro',       tier:'free',    ctx:1048576, tools:true, reasoning:true },
    { id:'deepseek/deepseek-v4-pro-0813',       name:'DeepSeek V4 Pro 0813',  tier:'premium', ctx:1048576, tools:true, reasoning:true },
    { id:'deepseek/deepseek-v4-flash',          name:'DeepSeek V4 Flash',     tier:'free',    ctx:1048576, tools:true, reasoning:true },
    { id:'deepseek/deepseek-v4-flash-vision-exp', name:'DeepSeek V4 Flash Vision', tier:'premium', ctx:1048576, vision:true, tools:true, reasoning:true },
    { id:'deepseek/deepseek-v3.2',              name:'DeepSeek V3.2',         tier:'free',    ctx:131072, tools:true, reasoning:true },
    { id:'deepseek/deepseek-chat-v3.1',         name:'DeepSeek V3.1',         tier:'free',    ctx:163840, tools:true, reasoning:true },
    // ── moonshot / kimi ──────────────────────────────────────────
    { id:'moonshotai/kimi-k2.7-code', name:'Kimi K2.7 Code', tier:'premium', ctx:262144, vision:true, tools:true, reasoning:true },
    { id:'moonshotai/kimi-k2.6',      name:'Kimi K2.6',      tier:'paid',    ctx:262144, vision:true, tools:true, reasoning:true },
    { id:'moonshotai/kimi-k2.5',      name:'Kimi K2.5',      tier:'paid',    ctx:262144, vision:true, tools:true, reasoning:true },
    // ── openai ───────────────────────────────────────────────────
    { id:'openai/gpt-5.6-sol',   name:'GPT-5.6 Sol',   tier:'paid', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high','xhigh','max'],default:'medium'} },
    { id:'openai/gpt-5.6-terra', name:'GPT-5.6 Terra', tier:'paid', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high','xhigh','max'],default:'medium'} },
    { id:'openai/gpt-5.6-luna',  name:'GPT-5.6 Luna',  tier:'paid', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high','xhigh','max'],default:'medium'} },
    { id:'openai/gpt-5.5',       name:'GPT-5.5',       tier:'paid', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high','xhigh'],default:'xhigh'} },
    { id:'openai/gpt-5.4',       name:'GPT-5.4',       tier:'paid', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high','xhigh'],default:'medium'} },
    { id:'openai/gpt-5.4-mini',  name:'GPT-5.4 Mini',  tier:'paid', ctx:400000,  vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high','xhigh'],default:'medium'} },
    // ── anthropic ────────────────────────────────────────────────
    { id:'anthropic/claude-opus-5',     name:'Opus 5',    tier:'paid', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high','xhigh','max'],default:'high'} },
    { id:'anthropic/claude-opus-4.8',   name:'Opus 4.8',  tier:'paid', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high','xhigh','max'],default:'high'} },
    { id:'anthropic/claude-opus-4.7',   name:'Opus 4.7',  tier:'paid', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high','xhigh','max'],default:'xhigh'} },
    { id:'anthropic/claude-sonnet-5',   name:'Sonnet 5',  tier:'paid', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high','xhigh','max'],default:'high'} },
    { id:'anthropic/claude-sonnet-4.6', name:'Sonnet 4.6',tier:'paid', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high','max'],default:'low'} },
    { id:'anthropic/claude-haiku-4.5',  name:'Haiku 4.5', tier:'paid', ctx:200000,  vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high'],default:'low'} },
    { id:'anthropic/claude-fable-5',    name:'Fable 5',   tier:'paid', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high','xhigh','max'],default:'high'} },
    // ── z-ai / glm ───────────────────────────────────────────────
    { id:'z-ai/glm-5.3',        name:'GLM-5.3',       tier:'paid', ctx:1000000, tools:true, reasoning:true, efforts:{levels:['low','high','max'],default:'low'} },
    { id:'z-ai/glm-5.3-flash',  name:'GLM-5.3 Flash', tier:'paid', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','high','max'],default:'low'} },
    { id:'z-ai/glm-5.2',        name:'GLM-5.2',       tier:'paid', ctx:1000000, tools:true, reasoning:true, efforts:{levels:['none','minimal','low','medium','high','xhigh','max'],default:'none'} },
    { id:'z-ai/glm-5',          name:'GLM-5',         tier:'paid', ctx:200000,  tools:true, reasoning:true, efforts:{levels:['off','on'],default:'off'} },
    { id:'z-ai/glm-4.7',        name:'GLM-4.7',       tier:'paid', ctx:200000,  tools:true, reasoning:true, efforts:{levels:['off','on'],default:'off'} },
    { id:'z-ai/glm-4.6',        name:'GLM-4.6',       tier:'paid', ctx:200000,  tools:true, reasoning:true, efforts:{levels:['off','on'],default:'off'} },
    // ── x-ai / grok ──────────────────────────────────────────────
    { id:'x-ai/grok-4.6',       name:'Grok 4.6',      tier:'paid', ctx:500000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high','xhigh'],default:'medium'} },
    { id:'x-ai/grok-4.5',       name:'Grok 4.5',      tier:'paid', ctx:500000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high'],default:'medium'} },
    { id:'x-ai/grok-build-0.1', name:'Grok Build 0.1',tier:'paid', ctx:256000, vision:true, tools:true },
    // ── google ───────────────────────────────────────────────────
    { id:'google/gemini-3.7-flash', name:'Gemini 3.7 Flash', tier:'premium', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['low','medium','high'],default:'medium'} },
    { id:'google/gemini-3.6-flash', name:'Gemini 3.6 Flash', tier:'premium', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['minimal','low','medium','high'],default:'medium'} },
    { id:'google/gemini-3.1-pro',   name:'Gemini 3.1 Pro',   tier:'premium', ctx:1000000, vision:true, tools:true, reasoning:true },
    { id:'google/gemini-3-flash',   name:'Gemini 3 Flash',   tier:'premium', ctx:1000000, vision:true, tools:true, reasoning:true },
    // ── nvidia nemotron (via xKiro) ──────────────────────────────
    { id:'nvidia/nemotron-3-ultra', name:'Nemotron 3 Ultra', tier:'paid', ctx:1000000, tools:true, reasoning:true, efforts:{levels:['off','on'],default:'off'} },
    { id:'nvidia/nemotron-3-super', name:'Nemotron 3 Super', tier:'paid', ctx:1000000, tools:true, reasoning:true, efforts:{levels:['off','on'],default:'off'} },
    { id:'nvidia/nemotron-3-nano',  name:'Nemotron 3 Nano',  tier:'paid', ctx:1000000, tools:true, reasoning:true, efforts:{levels:['off','on'],default:'off'} },
    { id:'nvidia/nemotron-3-nano-omni', name:'Nemotron 3 Nano Omni', tier:'paid', ctx:256000, vision:true, tools:true, reasoning:true, efforts:{levels:['off','on'],default:'off'} },
    { id:'nvidia/llama-3.3-nemotron-super-49b', name:'Llama 3.3 Nemotron Super 49B', tier:'paid', ctx:131072, tools:true, reasoning:true, efforts:{levels:['off','on'],default:'off'} },
    // ── minimax / mistral / misc ─────────────────────────────────
    { id:'minimax/minimax-m3',    name:'MiniMax M3',   tier:'paid', ctx:1000000, vision:true, tools:true, reasoning:true, efforts:{levels:['adaptive','disabled'],default:'disabled'} },
    { id:'minimax/minimax-m2.7',  name:'MiniMax M2.7', tier:'free', ctx:204800, tools:true, reasoning:true },
    { id:'minimax/minimax-m2.5',  name:'MiniMax M2.5', tier:'free', ctx:204800, tools:true, reasoning:true },
    { id:'mistralai/codestral-2508',    name:'Codestral',       tier:'free', ctx:256000, tools:true },
    { id:'mistralai/devstral-medium',   name:'Devstral 2',      tier:'free', ctx:256000, tools:true },
    { id:'mistralai/mistral-large-2512',name:'Mistral Large 3', tier:'free', ctx:256000, vision:true, tools:true },
    { id:'mistralai/mistral-medium-3.5',name:'Mistral Medium 3.5', tier:'free', ctx:256000, vision:true, tools:true, reasoning:true, efforts:{levels:['none','high'],default:'none'} },
    { id:'xiaomi/mimo-v2.5-pro',  name:'MiMo v2.5 Pro', tier:'premium', ctx:1050000, tools:true, reasoning:true },
    { id:'tencent/hy3',           name:'Hy3',           tier:'premium', ctx:262144, tools:true, reasoning:true },
    { id:'meta/muse-spark-1.2-contributor', name:'Muse Spark 1.2', tier:'premium', ctx:1048576, vision:true, tools:true, reasoning:true },
  ],
  nvidia: [
    { id:'nvidia/llama-3.3-nemotron-super-49b-v1.5', name:'Llama 3.3 Nemotron Super 49B v1.5', tier:'free', ctx:131072, tools:true, reasoning:true },
    { id:'nvidia/llama-3.1-nemotron-ultra-253b-v1',  name:'Llama 3.1 Nemotron Ultra 253B',     tier:'free', ctx:131072, tools:true, reasoning:true },
    { id:'nvidia/llama-3.1-nemotron-nano-8b-v1',     name:'Llama 3.1 Nemotron Nano 8B',        tier:'free', ctx:131072, tools:true, reasoning:true },
    { id:'nvidia/llama-3.1-nemotron-70b-instruct',   name:'Llama 3.1 Nemotron 70B Instruct',   tier:'free', ctx:131072, tools:true },
    { id:'nvidia/nemotron-4-340b-instruct',          name:'Nemotron 4 340B Instruct',          tier:'free', ctx:4096,   tools:false },
    { id:'nvidia/nemotron-nano-9b-v2',               name:'Nemotron Nano 9B v2',               tier:'free', ctx:131072, tools:true, reasoning:true },
    { id:'meta/llama-3.3-70b-instruct',              name:'Llama 3.3 70B Instruct',            tier:'free', ctx:131072, tools:true },
    { id:'meta/llama-3.1-405b-instruct',             name:'Llama 3.1 405B Instruct',           tier:'free', ctx:131072, tools:true },
    { id:'meta/llama-3.1-70b-instruct',              name:'Llama 3.1 70B Instruct',            tier:'free', ctx:131072, tools:true },
    { id:'meta/llama-3.1-8b-instruct',               name:'Llama 3.1 8B Instruct',             tier:'free', ctx:131072, tools:true },
    { id:'meta/llama-4-maverick-17b-128e-instruct',  name:'Llama 4 Maverick 17B',              tier:'free', ctx:1000000, vision:true, tools:true },
    { id:'meta/llama-4-scout-17b-16e-instruct',      name:'Llama 4 Scout 17B',                 tier:'free', ctx:1000000, vision:true, tools:true },
    { id:'deepseek-ai/deepseek-r1',                  name:'DeepSeek R1',                       tier:'free', ctx:131072, reasoning:true },
    { id:'deepseek-ai/deepseek-v3.1',                name:'DeepSeek V3.1',                     tier:'free', ctx:131072, tools:true, reasoning:true },
    { id:'qwen/qwen3-coder-480b-a35b-instruct',      name:'Qwen3 Coder 480B A35B',             tier:'free', ctx:262144, tools:true },
    { id:'qwen/qwen3-235b-a22b',                     name:'Qwen3 235B A22B',                   tier:'free', ctx:131072, tools:true, reasoning:true },
    { id:'qwen/qwen2.5-coder-32b-instruct',          name:'Qwen2.5 Coder 32B',                 tier:'free', ctx:32768,  tools:true },
    { id:'moonshotai/kimi-k2-instruct-0905',         name:'Kimi K2 Instruct 0905',             tier:'free', ctx:262144, tools:true },
    { id:'openai/gpt-oss-120b',                      name:'GPT-OSS 120B',                      tier:'free', ctx:131072, tools:true, reasoning:true },
    { id:'openai/gpt-oss-20b',                       name:'GPT-OSS 20B',                       tier:'free', ctx:131072, tools:true, reasoning:true },
    { id:'mistralai/codestral-22b-instruct-v0.1',    name:'Codestral 22B',                     tier:'free', ctx:32768 },
    { id:'mistralai/mistral-large-2-instruct',       name:'Mistral Large 2',                   tier:'free', ctx:131072, tools:true },
    { id:'google/gemma-3-27b-it',                    name:'Gemma 3 27B IT',                    tier:'free', ctx:131072, vision:true },
    { id:'microsoft/phi-4-mini-instruct',            name:'Phi-4 Mini Instruct',               tier:'free', ctx:131072 },
    { id:'zai-org/glm-4.5-air',                      name:'GLM-4.5 Air',                       tier:'free', ctx:131072, tools:true, reasoning:true },
  ],
  nim_local: [],
  custom: [],
};

const EFFORT_FALLBACK = ['none','minimal','low','medium','high','xhigh','max'];

/* ───────────────────────── 2. STATE ─────────────────────────────────── */

const LS = 'xkode.v1';
const state = {
  provider : 'xkiro',
  baseUrl  : PROVIDERS.xkiro.baseUrl,
  keys     : { xkiro:'', nvidia:'', nim_local:'', custom:'' },
  corsOn   : false,
  corsUrl  : DEFAULT_CORS,
  model    : 'qwen/qwen3.8-max',
  effort   : 'max',
  temp     : 0.3,
  steps    : 12,
  tools    : true,
  stream   : true,
  autoRun  : true,
  models   : { xkiro:null, nvidia:null, nim_local:null, custom:null }, // live catalogs
  sessions : [],
  current  : null,
  files    : {},   // virtual FS: path -> content
  openFile : null,
  busy     : false,
  abort    : null,
};

const $  = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function save(){
  const d = {...state};
  delete d.abort; delete d.busy;
  try{ localStorage.setItem(LS, JSON.stringify(d)); }catch(e){ log('localStorage full','warn'); }
}
function load(){
  try{
    const d = JSON.parse(localStorage.getItem(LS) || 'null');
    if(d) Object.assign(state, d, { busy:false, abort:null });
  }catch(e){}
}

/* ───────────────────────── 3. URL / CORS PLUMBING ───────────────────── */

function needProxy(){
  return !!state.corsOn;
}
function wrap(url){
  if(!needProxy()) return url;
  const base = (state.corsUrl || DEFAULT_CORS).replace(/\/+$/,'');
  return base + '/?url=' + encodeURIComponent(url);
}
function endpoint(path){
  const base = (state.baseUrl || PROVIDERS[state.provider].baseUrl).replace(/\/+$/,'');
  return wrap(base + path);
}
function authHeaders(){
  const h = { 'Content-Type':'application/json', 'Accept':'application/json' };
  const key = (state.keys[state.provider] || '').trim();
  if(key){
    h['Authorization'] = 'Bearer ' + key;
    if(state.provider === 'xkiro') h['x-api-key'] = key;   // xKiro accepts both dialects
  }
  return h;
}

/* ───────────────────────── 4. MODEL CATALOG ─────────────────────────── */

function catalog(){
  const live = state.models[state.provider];
  if(live && live.length) return live;
  return CATALOG[state.provider] || [];
}
function modelMeta(id){
  return catalog().find(m => m.id === id) || null;
}
function normaliseLive(raw){
  return (raw || []).map(m => ({
    id: m.id,
    name: m.display_name || m.name || m.id,
    tier: m.access_tier || (m.pricing && m.pricing.input === 0 ? 'free' : 'paid'),
    ctx: m.context_length || m.max_model_len || 0,
    vision: !!(m.capabilities && m.capabilities.vision),
    tools: m.capabilities ? !!m.capabilities.tools : true,
    reasoning: !!(m.capabilities && m.capabilities.reasoning),
    efforts: m.reasoning_efforts || null,
    price: m.pricing || null,
  })).sort((a,b) => a.id.localeCompare(b.id));
}
async function fetchModels(silent){
  const p = PROVIDERS[state.provider];
  if(!silent) setStatus('busy','models…');
  try{
    const r = await fetch(endpoint(p.modelsPath), { headers: authHeaders() });
    const j = await r.json();
    const list = j.data || j.models || [];
    if(!Array.isArray(list) || !list.length) throw new Error('empty catalog');
    state.models[state.provider] = normaliseLive(list);
    save();
    renderModels();
    $('#modelSrc').textContent = 'catalog: live · ' + state.provider;
    if(!silent) setStatus('ok','ready');
    log(`✓ live catalog loaded: ${list.length} models from ${p.name}`,'ok');
  }catch(e){
    $('#modelSrc').textContent = 'catalog: bundled (live fetch failed)';
    if(!silent) setStatus('err','catalog fail');
    log('✗ /models failed: ' + e.message + (needProxy() ? '' : ' — try enabling the CORS proxy'), 'err');
  }
}

function effortsFor(id){
  const m = modelMeta(id);
  if(m && m.efforts && m.efforts.levels) return m.efforts.levels;
  if(/kimi-k3|glm-5\.3/.test(id)) return ['low','high','max'];
  if(m && m.reasoning === false) return ['auto'];
  return EFFORT_FALLBACK;
}
function defaultEffort(id){
  if(/kimi-k3/.test(id)) return 'max';                    // requested: K3 default = max
  const m = modelMeta(id);
  if(m && m.efforts && m.efforts.default) return m.efforts.default;
  return 'auto';
}

/* ───────────────────────── 5. TOOLS (agent capabilities) ────────────── */

const TOOLS = [
  { type:'function', function:{ name:'list_files', description:'List every file in the workspace with its size.',
      parameters:{ type:'object', properties:{}, required:[] } } },
  { type:'function', function:{ name:'read_file', description:'Read the full contents of a workspace file.',
      parameters:{ type:'object', properties:{ path:{type:'string'} }, required:['path'] } } },
  { type:'function', function:{ name:'write_file', description:'Create or overwrite a workspace file with the given content.',
      parameters:{ type:'object', properties:{ path:{type:'string'}, content:{type:'string'} }, required:['path','content'] } } },
  { type:'function', function:{ name:'edit_file', description:'Replace the first occurrence of old_str with new_str inside a file.',
      parameters:{ type:'object', properties:{ path:{type:'string'}, old_str:{type:'string'}, new_str:{type:'string'} }, required:['path','old_str','new_str'] } } },
  { type:'function', function:{ name:'delete_file', description:'Delete a workspace file.',
      parameters:{ type:'object', properties:{ path:{type:'string'} }, required:['path'] } } },
  { type:'function', function:{ name:'search_files', description:'Grep the workspace for a substring or regex; returns matching lines.',
      parameters:{ type:'object', properties:{ query:{type:'string'}, regex:{type:'boolean'} }, required:['query'] } } },
  { type:'function', function:{ name:'run_javascript', description:'Run JavaScript in a sandboxed worker and return console output / the returned value. No DOM, 5s timeout.',
      parameters:{ type:'object', properties:{ code:{type:'string'} }, required:['code'] } } },
  { type:'function', function:{ name:'preview_html', description:'Render an HTML file from the workspace in the Preview tab.',
      parameters:{ type:'object', properties:{ path:{type:'string'} }, required:['path'] } } },
];

const TOOL_IMPL = {
  list_files(){
    const ks = Object.keys(state.files);
    if(!ks.length) return 'workspace is empty';
    return ks.map(k => `${k}  (${state.files[k].length} bytes)`).join('\n');
  },
  read_file({path}){
    if(!(path in state.files)) return `ERROR: no such file: ${path}`;
    return state.files[path];
  },
  write_file({path, content}){
    state.files[path] = String(content ?? '');
    renderFiles(); save();
    return `wrote ${path} (${state.files[path].length} bytes)`;
  },
  edit_file({path, old_str, new_str}){
    if(!(path in state.files)) return `ERROR: no such file: ${path}`;
    const src = state.files[path];
    if(!src.includes(old_str)) return `ERROR: old_str not found in ${path}`;
    state.files[path] = src.replace(old_str, new_str);
    renderFiles(); save();
    return `edited ${path}`;
  },
  delete_file({path}){
    if(!(path in state.files)) return `ERROR: no such file: ${path}`;
    delete state.files[path]; renderFiles(); save();
    return `deleted ${path}`;
  },
  search_files({query, regex}){
    const out = [];
    let re;
    try{ re = regex ? new RegExp(query,'g') : null; }catch(e){ return 'ERROR: bad regex: '+e.message; }
    for(const [p, c] of Object.entries(state.files)){
      c.split('\n').forEach((line,i) => {
        const hit = re ? re.test(line) : line.includes(query);
        if(re) re.lastIndex = 0;
        if(hit) out.push(`${p}:${i+1}: ${line.trim().slice(0,180)}`);
      });
    }
    return out.length ? out.slice(0,200).join('\n') : 'no matches';
  },
  preview_html({path}){
    if(!(path in state.files)) return `ERROR: no such file: ${path}`;
    state.openFile = path;
    $('#prevName').textContent = path;
    $('#preview').srcdoc = state.files[path];
    setView('split'); setTab('preview');
    return `rendered ${path} in the Preview tab`;
  },
  run_javascript({code}){
    return new Promise(resolve => {
      const src = `
        const __out=[];
        const push=(k,a)=>__out.push(k+': '+a.map(v=>{try{return typeof v==='object'?JSON.stringify(v):String(v)}catch(e){return String(v)}}).join(' '));
        console={log:(...a)=>push('log',a),error:(...a)=>push('error',a),warn:(...a)=>push('warn',a),info:(...a)=>push('info',a)};
        self.onmessage=async e=>{
          try{ const r=await eval(e.data); if(r!==undefined) __out.push('=> '+(typeof r==='object'?JSON.stringify(r,null,2):String(r)));
          }catch(err){ __out.push('THROWN: '+err); }
          self.postMessage(__out.join('\\n')||'(no output)');
        };`;
      let w;
      try{ w = new Worker(URL.createObjectURL(new Blob([src], {type:'text/javascript'}))); }
      catch(e){ return resolve('ERROR: worker unavailable: '+e.message); }
      const t = setTimeout(() => { w.terminate(); resolve('ERROR: timeout after 5s'); }, 5000);
      w.onmessage = ev => { clearTimeout(t); w.terminate(); resolve(String(ev.data).slice(0,6000)); };
      w.onerror   = ev => { clearTimeout(t); w.terminate(); resolve('ERROR: '+ev.message); };
      w.postMessage(code);
    });
  },
};

const SYSTEM_PROMPT = () => `You are xkode, an autonomous coding agent running in the user's browser.

WORKSPACE
You own a virtual file system. Use the tools to inspect and change it — never claim a file was written unless the write_file tool actually returned success.

RULES
1. Plan briefly, then act with tools. Prefer doing over describing.
2. Read before you edit. Use list_files / read_file first when touching existing code.
3. Write complete, runnable files — no "// rest of the code" placeholders.
4. After writing an HTML app, call preview_html so the user sees it.
5. Verify logic with run_javascript when it is cheap to do so.
6. Finish with a short summary: what changed, which files, how to run it.
7. Match the user's language (Indonesian in, Indonesian out).

Current model: ${state.model} · provider: ${PROVIDERS[state.provider].name}
Workspace files: ${Object.keys(state.files).join(', ') || '(empty)'}`;

/* ───────────────────────── 6. SESSIONS ──────────────────────────────── */

function newSession(){
  const s = { id: uid(), title:'New session', created: Date.now(), msgs: [] };
  state.sessions.unshift(s);
  state.current = s.id;
  save(); renderSessions(); renderChat();
  return s;
}
function session(){
  let s = state.sessions.find(x => x.id === state.current);
  if(!s) s = newSession();
  return s;
}
function renderSessions(){
  const el = $('#sessionList');
  el.innerHTML = state.sessions.map(s => `
    <div class="session ${s.id===state.current?'on':''}" data-id="${s.id}">
      <span>◦</span><span class="s-title">${esc(s.title)}</span><span class="s-del" data-del="${s.id}">✕</span>
    </div>`).join('') || '<div class="f-empty">no sessions yet</div>';
  el.querySelectorAll('.session').forEach(n => n.onclick = e => {
    if(e.target.dataset.del){
      state.sessions = state.sessions.filter(x => x.id !== e.target.dataset.del);
      if(state.current === e.target.dataset.del) state.current = state.sessions[0]?.id || null;
      save(); renderSessions(); renderChat(); return;
    }
    state.current = n.dataset.id; save(); renderSessions(); renderChat();
  });
}

/* ───────────────────────── 7. MARKDOWN ──────────────────────────────── */

function md(src){
  let s = esc(src || '');
  const blocks = [];
  s = s.replace(/```(\w+)?\n?([\s\S]*?)```/g, (_, lang, code) => {
    blocks.push(`<pre><button class="copy-btn">copy</button><code data-lang="${lang||''}">${code.replace(/\n$/,'')}</code></pre>`);
    return `\u0000B${blocks.length-1}\u0000`;
  });
  s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  s = s.replace(/^### (.*)$/gm, '<h3>$1</h3>').replace(/^## (.*)$/gm, '<h2>$1</h2>').replace(/^# (.*)$/gm, '<h1>$1</h1>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|\W)\*([^*\n]+)\*/g, '$1<i>$2</i>');
  s = s.replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  s = s.replace(/^\s*[-*] (.*)$/gm, '<li>$1</li>').replace(/(<li>[\s\S]*?<\/li>)(?![\s\S]*<li>)/, '<ul>$1</ul>');
  s = s.split(/\n{2,}/).map(p => /^<(h\d|ul|ol|pre|blockquote)/.test(p.trim()) || p.includes('\u0000B') ? p : `<p>${p.replace(/\n/g,'<br>')}</p>`).join('');
  s = s.replace(/\u0000B(\d+)\u0000/g, (_, i) => blocks[+i]);
  return s;
}

/* ───────────────────────── 8. CHAT RENDER ───────────────────────────── */

function renderChat(){
  const box = $('#messages');
  const s = state.sessions.find(x => x.id === state.current);
  if(!s || !s.msgs.length){ box.innerHTML = emptyState(); bindEmpty(); updateCtx(); return; }
  box.innerHTML = s.msgs.map(m => msgHtml(m)).join('');
  bindMsgs(); updateCtx(); box.scrollTop = box.scrollHeight;
}
function emptyState(){
  return `<div class="empty">
    <h2>What should we build?</h2>
    <p>Agent koding di browser — xKiro & NVIDIA NIM, tool-calling, virtual workspace, live preview.</p>
    <div class="grid">
      <div class="card" data-p="Buatkan aplikasi todo list single-file (index.html) dengan localStorage, dark theme, lalu preview.">
        <b>◼ Todo app</b><span>single-file HTML + CSS + JS, dark theme, preview otomatis</span></div>
      <div class="card" data-p="Tulis fungsi JavaScript quicksort + benchmark 100k elemen, jalankan dengan run_javascript.">
        <b>⚡ Algorithm + bench</b><span>tulis kode, jalankan di worker sandbox, laporkan hasilnya</span></div>
      <div class="card" data-p="Scaffold REST API Express: server.js, routes/users.js, README.md. Tulis semua filenya.">
        <b>⌗ Scaffold project</b><span>multi-file scaffolding lewat tool write_file</span></div>
      <div class="card" data-p="Jelaskan perbedaan reasoning_effort low / high / max di Kimi K3 dan kapan pakai yang mana.">
        <b>◈ Ask anything</b><span>chat biasa tanpa tool</span></div>
    </div></div>`;
}
function bindEmpty(){
  $$('.card').forEach(c => c.onclick = () => { $('#input').value = c.dataset.p; $('#input').focus(); autoGrow(); });
}
function msgHtml(m){
  if(m.role === 'tool') return '';
  const who = { user:'YOU', assistant:'AGENT', system:'SYSTEM' }[m.role] || m.role;
  const av  = { user:'U', assistant:'◼', system:'S' }[m.role] || '?';
  let body = '';
  if(m.reasoning) body += `<div class="think">${esc(m.reasoning)}</div>`;
  if(m.content)   body += `<div class="content">${m.role==='user' ? esc(m.content).replace(/\n/g,'<br>') : md(m.content)}</div>`;
  if(m.calls && m.calls.length){
    body += m.calls.map(c => `
      <div class="toolcard">
        <div class="tc-head"><span class="fn">${esc(c.name)}</span><span class="arg">${esc(oneline(c.args))}</span>
          <span class="st">${c.done ? '✓ '+(c.ms||0)+'ms' : '<span class="spin"></span>'}</span></div>
        <div class="tc-body" ${c.open?'':'style="display:none"'}>${esc(c.result || c.args)}</div>
      </div>`).join('');
  }
  const meta = m.meta ? `<span>${esc(m.meta)}</span>` : '';
  return `<div class="msg ${m.role}" data-id="${m.id}">
      <div class="avatar">${av}</div>
      <div class="bubble"><div class="who">${who}${meta}</div>${body}</div>
    </div>`;
}
function oneline(s){ return String(s||'').replace(/\s+/g,' ').slice(0,110); }
function bindMsgs(){
  $$('.tc-head').forEach(h => h.onclick = () => {
    const b = h.nextElementSibling; b.style.display = b.style.display === 'none' ? 'block' : 'none';
  });
  $$('.copy-btn').forEach(b => b.onclick = () => {
    navigator.clipboard.writeText(b.parentElement.querySelector('code').textContent);
    b.textContent = 'copied'; setTimeout(() => b.textContent = 'copy', 1200);
  });
}
function updateCtx(){
  const s = state.sessions.find(x => x.id === state.current);
  const n = s ? s.msgs.filter(m => m.role !== 'tool').length : 0;
  const chars = s ? s.msgs.reduce((a,m) => a + (m.content||'').length, 0) : 0;
  $('#ctxHint').textContent = `${n} msg · ~${Math.round(chars/4)} tok`;
}

/* ───────────────────────── 9. API CALL + STREAMING ──────────────────── */

function apiMessages(){
  const s = session();
  const out = [{ role:'system', content: SYSTEM_PROMPT() }];
  for(const m of s.msgs){
    if(m.role === 'user')      out.push({ role:'user', content:m.content });
    else if(m.role === 'tool') out.push({ role:'tool', tool_call_id:m.tool_call_id, content:m.content });
    else if(m.role === 'assistant'){
      const a = { role:'assistant', content: m.content || '' };
      if(m.calls && m.calls.length) a.tool_calls = m.calls.map(c => ({
        id:c.id, type:'function', function:{ name:c.name, arguments:c.args }
      }));
      out.push(a);
    }
  }
  return out;
}

function buildBody(){
  const body = {
    model: state.model,
    messages: apiMessages(),
    temperature: state.temp,
    stream: state.stream,
  };
  const meta = modelMeta(state.model);
  const supportsEffort = !meta || meta.reasoning !== false;
  if(state.effort && state.effort !== 'auto' && supportsEffort) body.reasoning_effort = state.effort;
  if(state.tools && (!meta || meta.tools !== false)){ body.tools = TOOLS; body.tool_choice = 'auto'; }
  return body;
}

async function callModel(onDelta){
  const body = buildBody();
  state.abort = new AbortController();
  const res = await fetch(endpoint(PROVIDERS[state.provider].chatPath), {
    method:'POST', headers: authHeaders(), body: JSON.stringify(body), signal: state.abort.signal,
  });
  if(!res.ok){
    let t = await res.text();
    try{ const j = JSON.parse(t); t = j.error?.message || j.message || t; }catch(e){}
    throw new Error(`HTTP ${res.status} — ${String(t).slice(0,400)}`);
  }
  if(!body.stream){
    const j = await res.json();
    const m = j.choices?.[0]?.message || {};
    return {
      content: m.content || '',
      reasoning: m.reasoning_content || m.reasoning || '',
      calls: (m.tool_calls || []).map(c => ({ id:c.id||uid(), name:c.function.name, args:c.function.arguments||'{}' })),
      usage: j.usage || null,
    };
  }
  /* ── SSE stream ── */
  const rd = res.body.getReader(); const dec = new TextDecoder();
  let buf = '', content = '', reasoning = '', usage = null;
  const calls = [];
  while(true){
    const { done, value } = await rd.read();
    if(done) break;
    buf += dec.decode(value, { stream:true });
    const lines = buf.split('\n'); buf = lines.pop();
    for(const raw of lines){
      const line = raw.trim();
      if(!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if(data === '[DONE]') continue;
      let j; try{ j = JSON.parse(data); }catch(e){ continue; }
      if(j.usage) usage = j.usage;
      const d = j.choices?.[0]?.delta; if(!d) continue;
      if(d.reasoning_content || d.reasoning){ reasoning += (d.reasoning_content || d.reasoning); onDelta({reasoning, content, calls}); }
      if(d.content){ content += d.content; onDelta({reasoning, content, calls}); }
      if(d.tool_calls){
        for(const tc of d.tool_calls){
          const i = tc.index ?? calls.length;
          calls[i] = calls[i] || { id: tc.id || uid(), name:'', args:'' };
          if(tc.id) calls[i].id = tc.id;
          if(tc.function?.name) calls[i].name += tc.function.name;
          if(tc.function?.arguments) calls[i].args += tc.function.arguments;
          onDelta({reasoning, content, calls});
        }
      }
    }
  }
  return { content, reasoning, calls: calls.filter(Boolean), usage };
}

/* ───────────────────────── 10. AGENT LOOP ───────────────────────────── */

async function send(text){
  if(state.busy) return;
  const s = session();
  if(text){
    s.msgs.push({ id:uid(), role:'user', content:text });
    if(s.title === 'New session'){ s.title = text.slice(0,42); renderSessions(); }
  }
  renderChat(); save();
  state.busy = true; $('#btnSend').disabled = true; $('#btnStop').hidden = false;

  try{
    for(let step = 0; step < state.steps; step++){
      setStatus('busy', `step ${step+1}`);
      const am = { id:uid(), role:'assistant', content:'', reasoning:'', calls:[], meta:`${state.model.split('/').pop()}` };
      s.msgs.push(am); renderChat();
      const node = $(`.msg[data-id="${am.id}"] .bubble`);

      const t0 = performance.now();
      let out;
      try{
        out = await callModel(p => {
          am.reasoning = p.reasoning; am.content = p.content;
          am.calls = p.calls.map(c => ({...c, done:false}));
          node.innerHTML = `<div class="who">AGENT<span>${esc(am.meta)}</span></div>` +
            (am.reasoning ? `<div class="think">${esc(am.reasoning)}</div>` : '') +
            `<div class="content">${md(am.content)}<span class="cursor-blink"></span></div>` +
            am.calls.map(c => `<div class="toolcard"><div class="tc-head"><span class="fn">${esc(c.name)}</span>
                <span class="arg">${esc(oneline(c.args))}</span><span class="st"><span class="spin"></span></span></div></div>`).join('');
          $('#messages').scrollTop = $('#messages').scrollHeight;
        });
      }catch(e){
        if(e.name === 'AbortError'){ am.content += '\n\n_[dihentikan user]_'; renderChat(); break; }
        throw e;
      }

      am.content = out.content; am.reasoning = out.reasoning;
      am.calls = (out.calls || []).map(c => ({ ...c, done:false, result:'' }));
      const dt = Math.round(performance.now() - t0);
      am.meta = `${state.model.split('/').pop()} · ${dt}ms` + (out.usage ? ` · ${out.usage.total_tokens||0} tok` : '');
      renderChat(); save();

      if(!am.calls.length){ setStatus('ok','done'); break; }
      if(!state.autoRun){ setStatus('ok','tools pending'); break; }

      for(const c of am.calls){
        const t1 = performance.now();
        let args = {};
        try{ args = JSON.parse(c.args || '{}'); }catch(e){ args = {}; }
        let result;
        try{
          const fn = TOOL_IMPL[c.name];
          result = fn ? await fn(args) : `ERROR: unknown tool ${c.name}`;
        }catch(e){ result = 'ERROR: ' + e.message; }
        c.result = String(result); c.done = true; c.ms = Math.round(performance.now() - t1);
        log(`⚙ ${c.name}(${oneline(c.args)}) → ${oneline(c.result)}`);
        s.msgs.push({ id:uid(), role:'tool', tool_call_id:c.id, name:c.name, content:c.result });
      }
      renderChat(); save();
      if(step === state.steps - 1) log('⚠ max agent steps reached','warn');
    }
  }catch(e){
    session().msgs.push({ id:uid(), role:'system', content:'**Request failed** — ' + e.message +
      (needProxy() ? '' : '\n\nKalau ini CORS/network error, aktifkan **Route via CORS proxy** di sidebar.') });
    renderChat(); setStatus('err','error'); log('✗ ' + e.message, 'err');
  }finally{
    state.busy = false; state.abort = null;
    $('#btnSend').disabled = false; $('#btnStop').hidden = true;
    save(); renderChat();
  }
}

/* ───────────────────────── 11. WORKSPACE UI ─────────────────────────── */

function renderFiles(){
  const el = $('#fileTree'); const ks = Object.keys(state.files).sort();
  if(!ks.length){ el.innerHTML = '<div class="f-empty">Workspace kosong.<br>Agent akan menulis file di sini.</div>'; return; }
  el.innerHTML = ks.map(k => `
    <div class="f-row ${k===state.openFile?'on':''}" data-f="${esc(k)}">
      <span>${/\.(html?|htm)$/.test(k)?'◧':/\.(js|ts|jsx|tsx|mjs)$/.test(k)?'◈':/\.(css)$/.test(k)?'◇':/\.(json)$/.test(k)?'⌗':'▪'}</span>
      <span>${esc(k)}</span><span class="sz">${state.files[k].length}b</span><span class="del" data-d="${esc(k)}">✕</span>
    </div>`).join('');
  el.querySelectorAll('.f-row').forEach(r => r.onclick = e => {
    if(e.target.dataset.d){ delete state.files[e.target.dataset.d]; renderFiles(); save(); return; }
    openFile(r.dataset.f);
  });
}
function openFile(p){
  state.openFile = p; $('#edName').textContent = p; $('#editor').value = state.files[p] ?? '';
  renderFiles(); setTab('editor');
}
function setTab(t){
  $$('.wk-tabs button[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('.wk-view').forEach(v => v.classList.toggle('on', v.dataset.view === t));
  if($('#stage').className === '') setView('split');
}
function setView(v){
  $('#stage').className = v === 'chat' ? '' : v;
  $$('#viewSeg button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
}
function log(msg, kind){
  const el = $('#logs');
  const cls = kind ? ` class="log-${kind}"` : '';
  el.insertAdjacentHTML('beforeend', `<span${cls}>[${new Date().toLocaleTimeString()}] ${esc(msg)}</span>\n`);
  el.scrollTop = el.scrollHeight;
}
function setStatus(kind, txt){
  const p = $('#statusPill'); p.className = 'status ' + (kind||''); p.textContent = txt || kind;
}

/* ───────────────────────── 12. MODEL COMBOBOX ───────────────────────── */

let modelFilter = 'all', modelQuery = '', cursorIdx = 0;

function filteredModels(){
  const q = modelQuery.trim().toLowerCase();
  return catalog().filter(m => {
    if(modelFilter === 'free'      && m.tier !== 'free') return false;
    if(modelFilter === 'tools'     && m.tools === false) return false;
    if(modelFilter === 'vision'    && !m.vision) return false;
    if(modelFilter === 'reasoning' && !m.reasoning) return false;
    if(!q) return true;
    const hay = (m.id + ' ' + (m.name||'')).toLowerCase();
    // fuzzy subsequence match, so "k3" hits "kimi-k3"
    let i = 0; for(const ch of q.replace(/\s/g,'')){ i = hay.indexOf(ch, i); if(i < 0) return false; i++; }
    return true;
  });
}
function renderModels(){
  const list = filteredModels();
  if(cursorIdx >= list.length) cursorIdx = 0;
  $('#modelList').innerHTML = list.map((m,i) => `
    <div class="m-item ${m.id===state.model?'on':''} ${i===cursorIdx?'cursor':''}" data-id="${esc(m.id)}">
      <span class="dot ${m.tier||''}"></span>
      <div class="m-main">
        <div class="m-id">${esc(m.id)}</div>
        <div class="m-sub">
          <span>${esc(m.name||'')}</span>
          ${m.ctx?`<span class="tag">${Math.round(m.ctx/1000)}k ctx</span>`:''}
          ${m.tier==='free'?'<span class="tag free">free</span>':`<span class="tag">${esc(m.tier||'')}</span>`}
          ${m.tools!==false?'<span class="tag t">tools</span>':''}
          ${m.vision?'<span class="tag v">vision</span>':''}
          ${m.reasoning?`<span class="tag r">effort: ${(m.efforts?.levels||effortsFor(m.id)).join('·')}</span>`:''}
        </div>
      </div>
    </div>`).join('') || '<div class="f-empty">no model matches</div>';
  $('#modelCount').textContent = `${list.length} / ${catalog().length} models`;
  $('#modelList').querySelectorAll('.m-item').forEach(n => n.onclick = () => pickModel(n.dataset.id));
  $('#modelLabel').textContent = state.model;
  const meta = modelMeta(state.model);
  $('#modelDot').className = 'dot ' + (meta?.tier || '');
}
function pickModel(id){
  state.model = id;
  state.effort = defaultEffort(id);
  $('#modelPop').hidden = true;
  save(); renderModels(); renderEfforts();
  log(`model → ${id} (effort: ${state.effort})`);
}
function renderEfforts(){
  const levels = effortsFor(state.model);
  $('#effortLabel').textContent = state.effort || 'auto';
  $('#effortList').innerHTML = ['auto', ...levels].map(l => `
    <div class="m-item ${l===state.effort?'on':''}" data-e="${l}">
      <span class="dot ${l==='max'?'premium':l==='auto'?'':'paid'}"></span>
      <div class="m-main"><div class="m-id">${l}</div>
      <div class="m-sub">${l==='auto'?'kirim tanpa reasoning_effort':'reasoning_effort: "'+l+'"'}</div></div>
    </div>`).join('');
  $('#effortHint').textContent = modelMeta(state.model)?.reasoning === false
    ? 'model ini abaikan reasoning' : 'levels: ' + levels.join(' · ');
  $('#effortList').querySelectorAll('.m-item').forEach(n => n.onclick = () => {
    state.effort = n.dataset.e; $('#effortPop').hidden = true; save(); renderEfforts();
  });
}

/* ───────────────────────── 13. ZIP EXPORT (store, no deps) ──────────── */

function crc32(bytes){
  let c, table = crc32.t || (crc32.t = (() => {
    const t = new Uint32Array(256);
    for(let n = 0; n < 256; n++){ c = n; for(let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })());
  let crc = 0xFFFFFFFF;
  for(let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ table[(crc ^ bytes[i]) & 0xFF];
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function zip(files){
  const enc = new TextEncoder(); const chunks = []; const central = [];
  let offset = 0;
  const u16 = n => [n & 255, (n >> 8) & 255];
  const u32 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255];
  for(const [name, content] of Object.entries(files)){
    const nb = enc.encode(name), db = enc.encode(content), crc = crc32(db);
    const local = [...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
      ...u32(crc), ...u32(db.length), ...u32(db.length), ...u16(nb.length), ...u16(0)];
    chunks.push(new Uint8Array(local), nb, db);
    central.push([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
      ...u32(crc), ...u32(db.length), ...u32(db.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
      ...u32(0), ...u32(offset)], nb);
    offset += local.length + nb.length + db.length;
  }
  const cd = []; let cdLen = 0;
  for(let i = 0; i < central.length; i += 2){
    const h = new Uint8Array(central[i]); cd.push(h, central[i+1]); cdLen += h.length + central[i+1].length;
  }
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0),
    ...u16(Object.keys(files).length), ...u16(Object.keys(files).length), ...u32(cdLen), ...u32(offset), ...u16(0)]);
  return new Blob([...chunks, ...cd, end], { type:'application/zip' });
}
function download(blob, name){
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ───────────────────────── 14. WIRING ───────────────────────────────── */

function autoGrow(){
  const t = $('#input'); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 220) + 'px';
}

function boot(){
  load();

  // provider select
  $('#providerSel').innerHTML = Object.values(PROVIDERS).map(p =>
    `<option value="${p.id}">${p.name}</option>`).join('');
  $('#providerSel').value = state.provider;
  $('#baseUrlInp').value  = state.baseUrl;
  $('#apiKeyInp').value   = state.keys[state.provider] || '';
  $('#corsChk').checked   = state.corsOn;
  $('#corsInp').value     = state.corsUrl;
  $('#toolsChk').checked  = state.tools;
  $('#streamChk').checked = state.stream;
  $('#autoRunChk').checked= state.autoRun;
  $('#stepsRange').value  = state.steps;  $('#stepsVal').textContent = state.steps;
  $('#tempRange').value   = Math.round(state.temp * 10); $('#tempVal').textContent = state.temp.toFixed(1);

  $('#providerSel').onchange = e => {
    state.provider = e.target.value;
    const p = PROVIDERS[state.provider];
    state.baseUrl = p.baseUrl; $('#baseUrlInp').value = p.baseUrl;
    $('#apiKeyInp').value = state.keys[state.provider] || '';
    state.corsOn = p.cors; $('#corsChk').checked = p.cors;
    if(p.defaultModel) { state.model = p.defaultModel; state.effort = defaultEffort(p.defaultModel); }
    save(); renderModels(); renderEfforts();
    log(`provider → ${p.name} · ${p.baseUrl} · key: ${p.keyHint}`);
    fetchModels(true);
  };
  $('#baseUrlInp').oninput = e => { state.baseUrl = e.target.value.trim(); save(); };
  $('#apiKeyInp').oninput  = e => { state.keys[state.provider] = e.target.value.trim(); save(); };
  $('#btnEye').onclick     = () => { const i = $('#apiKeyInp'); i.type = i.type === 'password' ? 'text' : 'password'; };
  $('#corsChk').onchange   = e => { state.corsOn = e.target.checked; save(); log('cors proxy: ' + (state.corsOn ? state.corsUrl : 'off')); };
  $('#corsInp').oninput    = e => { state.corsUrl = e.target.value.trim() || DEFAULT_CORS; save(); };
  $('#toolsChk').onchange  = e => { state.tools = e.target.checked; save(); };
  $('#streamChk').onchange = e => { state.stream = e.target.checked; save(); };
  $('#autoRunChk').onchange= e => { state.autoRun = e.target.checked; save(); };
  $('#stepsRange').oninput = e => { state.steps = +e.target.value; $('#stepsVal').textContent = state.steps; save(); };
  $('#tempRange').oninput  = e => { state.temp = +e.target.value / 10; $('#tempVal').textContent = state.temp.toFixed(1); save(); };

  // sidebar
  $('#btnCollapse').onclick   = () => $('#sidebar').classList.add('collapsed');
  $('#btnOpenSidebar').onclick= () => $('#sidebar').classList.toggle('collapsed');
  $('#btnNewSession').onclick = () => newSession();
  $('#btnWipe').onclick = () => { if(confirm('Hapus semua session, file & setting?')){ localStorage.removeItem(LS); location.reload(); } };
  $('#btnExport').onclick = () => {
    const s = session();
    download(new Blob([JSON.stringify({ session:s, files:state.files }, null, 2)], {type:'application/json'}),
      `xkode-${s.id}.json`);
  };

  // model combobox
  const mp = $('#modelPop');
  $('#modelBtn').onclick = e => { e.stopPropagation(); mp.hidden = !mp.hidden; if(!mp.hidden){ renderModels(); $('#modelSearch').value = modelQuery; $('#modelSearch').focus(); } };
  $('#modelSearch').oninput = e => { modelQuery = e.target.value; cursorIdx = 0; renderModels(); };
  $('#modelSearch').onkeydown = e => {
    const list = filteredModels();
    if(e.key === 'ArrowDown'){ cursorIdx = Math.min(cursorIdx+1, list.length-1); renderModels(); e.preventDefault(); }
    if(e.key === 'ArrowUp'){ cursorIdx = Math.max(cursorIdx-1, 0); renderModels(); e.preventDefault(); }
    if(e.key === 'Enter' && list[cursorIdx]) pickModel(list[cursorIdx].id);
    if(e.key === 'Escape') mp.hidden = true;
  };
  $('#btnRefreshModels').onclick = e => { e.stopPropagation(); fetchModels(false); };
  const FILTERS = [['all','All'],['free','Free'],['tools','Tools'],['reasoning','Reasoning'],['vision','Vision']];
  $('#modelFilters').innerHTML = FILTERS.map(([k,l]) => `<button class="f-chip ${k==='all'?'on':''}" data-f="${k}">${l}</button>`).join('');
  $$('#modelFilters .f-chip').forEach(b => b.onclick = () => {
    modelFilter = b.dataset.f; $$('#modelFilters .f-chip').forEach(x => x.classList.toggle('on', x === b)); renderModels();
  });

  const ep = $('#effortPop');
  $('#effortBtn').onclick = e => { e.stopPropagation(); ep.hidden = !ep.hidden; if(!ep.hidden) renderEfforts(); };
  document.addEventListener('click', () => { mp.hidden = true; ep.hidden = true; });
  mp.onclick = e => e.stopPropagation(); ep.onclick = e => e.stopPropagation();

  // view segments / workspace
  $$('#viewSeg button').forEach(b => b.onclick = () => setView(b.dataset.view));
  $$('.wk-tabs button[data-tab]').forEach(b => b.onclick = () => setTab(b.dataset.tab));
  $('#btnNewFile').onclick = () => {
    const p = prompt('Nama file baru:', 'index.html'); if(!p) return;
    state.files[p] = state.files[p] ?? ''; renderFiles(); openFile(p); save();
  };
  $('#btnSaveFile').onclick = () => {
    if(!state.openFile) return;
    state.files[state.openFile] = $('#editor').value; renderFiles(); save(); log('saved ' + state.openFile,'ok');
  };
  $('#btnRunPreview').onclick = () => {
    const p = state.openFile && /\.html?$/.test(state.openFile) ? state.openFile
            : Object.keys(state.files).find(f => /\.html?$/.test(f));
    if(!p) return log('tidak ada file .html untuk dipreview','warn');
    $('#prevName').textContent = p; $('#preview').srcdoc = state.files[p]; setTab('preview');
  };
  $('#btnDownloadZip').onclick = () => {
    if(!Object.keys(state.files).length) return log('workspace kosong','warn');
    download(zip(state.files), 'xkode-workspace.zip');
  };

  // composer
  const inp = $('#input');
  inp.oninput = autoGrow;
  inp.onkeydown = e => {
    if(e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); doSend(); }
  };
  $('#btnSend').onclick = doSend;
  $('#btnStop').onclick = () => { state.abort?.abort(); log('aborted by user','warn'); };
  $$('.chip[data-prompt]').forEach(c => c.onclick = () => { inp.value = c.dataset.prompt; autoGrow(); inp.focus(); });

  $('#btnPing').onclick = async () => {
    setStatus('busy','ping');
    const t0 = performance.now();
    try{
      const r = await fetch(endpoint('/models'), { headers: authHeaders() });
      const ms = Math.round(performance.now() - t0);
      log(`◉ ping ${state.baseUrl} → HTTP ${r.status} in ${ms}ms${needProxy() ? ' (via proxy)' : ''}`, r.ok ? 'ok' : 'err');
      setStatus(r.ok ? 'ok' : 'err', r.ok ? ms + 'ms' : 'HTTP ' + r.status);
      if(r.ok) fetchModels(true);
    }catch(e){
      log('◉ ping failed: ' + e.message + ' — coba aktifkan CORS proxy','err'); setStatus('err','no route');
    }
  };

  function doSend(){
    const t = inp.value.trim(); if(!t || state.busy) return;
    if(!state.keys[state.provider] && state.provider !== 'nim_local'){
      log('⚠ API key belum diisi untuk ' + PROVIDERS[state.provider].name, 'warn');
    }
    inp.value = ''; autoGrow(); send(t);
  }

  // keyboard: ⌘K → model search
  document.addEventListener('keydown', e => {
    if((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'){ e.preventDefault(); $('#modelBtn').click(); }
    if((e.metaKey || e.ctrlKey) && e.key === 'b'){ e.preventDefault(); $('#sidebar').classList.toggle('collapsed'); }
  });

  if(!state.sessions.length) newSession();
  renderSessions(); renderChat(); renderFiles(); renderModels(); renderEfforts();
  setStatus('', 'idle');
  log('xkode ready · provider ' + PROVIDERS[state.provider].name + ' · model ' + state.model);
  log('tip: isi API key di sidebar, lalu ⟳ di model search untuk ambil katalog live (GET /v1/models).');
  fetchModels(true);
}

document.addEventListener('DOMContentLoaded', boot);
