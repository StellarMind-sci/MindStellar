// Official provider identification only; marks do not imply product endorsement.
const rows = [
  ['openai','OpenAI','openai','https://api.openai.com/v1','https://platform.openai.com/api-keys','https://platform.openai.com/usage'],
  ['anthropic','Anthropic','anthropic','https://api.anthropic.com/v1','https://platform.claude.com/settings/keys','https://platform.claude.com/settings/usage'],
  ['deepseek','DeepSeek','openai','https://api.deepseek.com','https://platform.deepseek.com/api_keys','https://platform.deepseek.com/usage'],
  ['zai','GLM','openai','https://api.z.ai/api/paas/v4','https://z.ai/manage-apikey/apikey-list','https://z.ai/manage-apikey/usage'],
  ['google','Google Gemini','google','https://generativelanguage.googleapis.com/v1beta','https://aistudio.google.com/apikey','https://aistudio.google.com/usage'],
  ['openrouter','OpenRouter','openai','https://openrouter.ai/api/v1','https://openrouter.ai/settings/keys','https://openrouter.ai/settings/activity'],
  ['ollama','Ollama','openai','http://127.0.0.1:11434/v1','https://docs.ollama.com/api/openai-compatibility',null],
  ['lmstudio','LM Studio','openai','http://127.0.0.1:1234/v1','https://lmstudio.ai/docs/developer/openai-compat',null],
  ['vllm','vLLM','openai','http://127.0.0.1:8000/v1','https://docs.vllm.ai/en/latest/serving/openai_compatible_server/',null],
  ['custom-openai','自定义 OpenAI 兼容','openai',null,null,null],
  ['custom-anthropic','自定义 Anthropic 兼容','anthropic',null,null,null]
];
const subscriptions = {
  openai: { status:'codex_app_server', supported:true, platforms:['local-web-backend'], url:'https://learn.chatgpt.com/docs/app-server#auth-endpoints', explanation:'网页版本机服务通过 Codex App Server 独立登录 ChatGPT，授权与模型任务由 Codex 管理。直接双击 HTML 不支持订阅登录；请使用“打开知星网页版.cmd”。账户资格、模型和额度以官方结果为准。' },
  anthropic: { status:'not_permitted', supported:false, url:'https://code.claude.com/docs/en/legal-and-compliance', verifiedAt:'2026-10-12', explanation:'Claude Pro / Max 等会员订阅用于 Anthropic 官方产品；当前不提供知星第三方顾问的会员登录与额度授权。请使用 Claude Console API Key（与会员订阅分开计费），或在官方 Claude / Claude Code 使用会员权益。' },
  zai: { status:'restricted_tools', supported:false, verifiedAt:'2026-10-12', url:'https://docs.bigmodel.cn/cn/coding-plan/tool/others', globalUrl:'https://docs.z.ai/devpack/tool/others', explanation:'GLM Coding Plan 使用套餐 API Key 和专用端点，并非通用账号 OAuth。中国站与国际站均限定官方列出的工具环境；知星尚不在支持名单内，因此不能在此使用套餐额度。可连接普通 GLM API Key（按 API 账户计费），或前往官方支持的工具使用套餐。' }
};
const brands={
  openai:{logo:'assets/vendor/openai.svg',logoSource:'https://openai.com/brand/',logoTerms:'https://openai.com/brand/',attribution:'OpenAI logo belongs to OpenAI; provider identification only, no endorsement.'},
  openrouter:{logo:'assets/vendor/openrouter.svg',logoSource:'https://openrouter.ai/brand/logos/transparent/glyph/svg/glyph-ink.svg',logoTerms:'https://openrouter.ai/brand',attribution:'OpenRouter mark belongs to OpenRouter; unaltered official Ink glyph.'},
  anthropic:{logo:'assets/vendor/anthropic.png',logoSource:'https://www.anthropic.com/',logoTerms:'https://www.anthropic.com/legal/trademark-guidelines'},
  deepseek:{logo:'assets/vendor/deepseek.svg',logoSource:'https://api-docs.deepseek.com/img/favicon.svg',logoTerms:'https://cdn.deepseek.com/policies/zh-CN/deepseek-open-platform-terms-of-service.html'},
  zai:{logo:'assets/vendor/zai.png',logoSource:'https://docs.z.ai/',logoTerms:'https://chat.z.ai/legal-agreement/terms-of-service'},
  google:{logo:'assets/vendor/google.png',logoSource:'https://gemini.google.com/',logoTerms:'https://about.google/brand-resource-center/guidance/apis/'}
};
export const AI_PROVIDER_CATALOG = Object.freeze(rows.map(([id,name,protocol,baseUrl,consoleUrl,usageUrl]) => Object.freeze({
  id, providerId:id, name, protocol, baseUrl, consoleUrl, usageUrl, logo:brands[id]?.logo??null, logoKind:brands[id]?.logo?'bundled':'text',logoVerifiedAt:brands[id]?'2026-10-08':null,...brands[id],
  authModes: Object.freeze(['ollama','lmstudio','vllm','custom-openai','custom-anthropic'].includes(id) ? ['local','apiKey'] : ['apiKey']),
  regions: id==='zai' ? Object.freeze({global:{baseUrl,consoleUrl},cn:{baseUrl:'https://open.bigmodel.cn/api/paas/v4',consoleUrl:'https://bigmodel.cn/usercenter/proj-mgmt/apikeys'}}) : null,
  subscription: subscriptions[id] ? Object.freeze(subscriptions[id]) : null,
  capabilities: Object.freeze({models:'live-or-manual',chat:true,tools:'model-dependent',usage:['deepseek','openrouter'].includes(id)?'live':'unsupported',stt:'own-endpoint'})
})));
export const PROVIDERS = AI_PROVIDER_CATALOG;
export function getProviderCatalog() { return structuredClone(AI_PROVIDER_CATALOG); }
export function getProvider(id) { return AI_PROVIDER_CATALOG.find(p=>p.id===id) ?? null; }

export function validateEndpoint(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('endpoint_invalid'); }
  if (!['http:','https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || /[\\\s]/.test(value)) throw new Error('endpoint_invalid');
  const local = ['127.0.0.1','localhost','[::1]'].includes(url.hostname);
  if (!local && url.protocol !== 'https:') throw new Error('endpoint_requires_https');
  if (url.hostname==='169.254.169.254' || url.hostname==='metadata.google.internal' || url.hostname==='0.0.0.0' || url.hostname==='[::]') throw new Error('endpoint_forbidden');
  return url.href.replace(/\/$/, '');
}
export function normalizeProviderConfig(input = {}) {
  const providerId = input.providerId ?? input.provider;
  const provider = getProvider(providerId);
  if (!provider || !['apiKey','api-key','local','chatgpt',undefined].includes(input.authMode) || (input.authMode==='chatgpt'&&providerId!=='openai')) throw new Error('provider_auth_unsupported');
  const secretName=/^(api[-_]?key|key|credential[s]?|token|session[-_]?token|access[-_]?token|refresh[-_]?token|secret|secret[-_]?key|authorization|password|sttApiKey|usageApiKey)$/i;
  function checkSecrets(value) { if(value&&typeof value==='object')for(const [key,item] of Object.entries(value)){if(secretName.test(key))throw new Error('secret_in_config');checkSecrets(item);} }
  checkSecrets(input);
  const region = providerId==='zai' ? (input.region ?? 'global') : null;
  if (region && !provider.regions[region]) throw new Error('region_invalid');
  const official = ['openai','anthropic','deepseek','zai','google','openrouter'].includes(providerId);
  const selectedBase = region ? provider.regions[region].baseUrl : provider.baseUrl;
  if (official && input.baseUrl && input.baseUrl.replace(/\/$/,'') !== selectedBase) throw new Error('official_endpoint_fixed');
  const baseUrl = validateEndpoint(official ? selectedBase : (input.baseUrl ?? selectedBase));
  const model = input.model ?? input.modelId ?? input.selectedModelId ?? '';
  if (typeof model !== 'string' || model.length>256 || /[\r\n?#\\]/.test(model)) throw new Error('model_invalid');
  const rawLimit=input.maxTokens;
  const maxTokens=rawLimit==null||typeof rawLimit==='string'&&!rawLimit.trim()?null:Number(rawLimit);
  if(maxTokens!==null&&(!['number','string'].includes(typeof rawLimit)||!Number.isSafeInteger(maxTokens)||maxTokens<1))throw new Error('max_tokens_invalid');
  const config = { providerId, protocol:provider.protocol, region, baseUrl, model, authMode:input.authMode ?? (official?'apiKey':'local'), maxTokens };
  if(input.connectionId){if(typeof input.connectionId!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(input.connectionId))throw new Error('configuration_mismatch');config.connectionId=input.connectionId;}
  if(config.authMode==='chatgpt'){if(typeof input.accountId!=='string'||! /^[a-zA-Z0-9_-]{1,100}$/.test(input.accountId))throw new Error('chatgpt_account_required');config.accountId=input.accountId;}
  if (input.stt) config.stt = { endpoint:validateEndpoint(input.stt.endpoint), model:String(input.stt.model ?? '').slice(0,256) };
  return config;
}
