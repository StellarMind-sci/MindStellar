import {registerPlugin} from '@capacitor/core';
import {createBackgroundWorker} from '../../web/modules/ai-advisor-background.mjs';
import {readAdvisorContext,getAdvisorTools} from '../../web/modules/ai-advisor-domain.mjs';

export const NATIVE_ADVISOR_PLUGIN = 'MindStellarAdvisor';
export const NATIVE_ADVISOR_ACTIONS = Object.freeze(['status','configure','listModels','testConnection','chat','usage','disconnect','syncBackground','pollBackground','transcribe','uninstall','requestNotificationPermission']);
export const MAX_ADVISOR_AUDIO_BYTES = 20 * 1024 * 1024;
const secretFields = new Set(['key','apikey','sttapikey','usageapikey','token','sessiontoken','accesstoken','refreshtoken','idtoken','credential','credentials','authorization','cookie','cookies','password','clientsecret','secret','secretkey']);
const secretField = key => secretFields.has(key.toLowerCase().replace(/[^a-z0-9]/g,''));
let sequence = 0;

function jsonOnly(value, {rejectSecrets = false, omitSecrets = false} = {}, ancestors = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'object' || !value || ancestors.has(value)) throw new TypeError('Advisor payload must be JSON serializable');
  if (!Array.isArray(value) && ![Object.prototype,null].includes(Object.getPrototypeOf(value))) throw new TypeError('Advisor payload must be JSON serializable');
  ancestors.add(value);
  try {
    if (Array.isArray(value)) return value.map(item => jsonOnly(item,{rejectSecrets,omitSecrets},ancestors));
    const result = {};
    for (const [key,item] of Object.entries(value)) {
      if (secretField(key)) {
        if (rejectSecrets) throw new TypeError('Credentials belong only in configure.credential');
        if (omitSecrets) continue;
      }
      if (item === undefined) continue;
      Object.defineProperty(result,key,{value:jsonOnly(item,{rejectSecrets,omitSecrets},ancestors),enumerable:true,writable:true,configurable:true});
    }
    return result;
  } finally { ancestors.delete(value); }
}

export function sanitizeNativeAdvisorResponse(value) {
  return jsonOnly(value,{omitSecrets:true});
}

export async function encodeAdvisorAudio(payload) {
  const {audioBlob,audio,audioBase64,mimeType,filename,...result} = payload;
  const blob = audioBlob ?? (audio instanceof Blob ? audio : undefined);
  const encoded = {audioBase64:audio?.data ?? audioBase64,mimeType:audio?.mimeType ?? audio?.mime ?? mimeType,filename:audio?.filename ?? filename};
  if (blob !== undefined) {
    if (typeof blob?.arrayBuffer !== 'function' || !Number.isFinite(blob.size) || blob.size < 1 || blob.size > MAX_ADVISOR_AUDIO_BYTES) throw new TypeError('Invalid or oversized advisor audio');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (bytes.length > MAX_ADVISOR_AUDIO_BYTES) throw new TypeError('Oversized advisor audio');
    let binary = '';
    for (let offset=0;offset<bytes.length;offset+=16384) binary += String.fromCharCode(...bytes.subarray(offset,offset+16384));
    encoded.audioBase64 = btoa(binary);
    encoded.mimeType ??= blob.type || 'audio/webm';
  }
  if (typeof encoded.audioBase64 !== 'string' || encoded.audioBase64.length < 4 || encoded.audioBase64.length > Math.ceil(MAX_ADVISOR_AUDIO_BYTES/3)*4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded.audioBase64)) throw new TypeError('Invalid advisor audio base64');
  const byteLength = encoded.audioBase64.length/4*3 - (encoded.audioBase64.endsWith('==')?2:encoded.audioBase64.endsWith('=')?1:0);
  if (byteLength > MAX_ADVISOR_AUDIO_BYTES) throw new TypeError('Oversized advisor audio');
  encoded.mimeType ??= 'audio/webm';
  const type = encoded.mimeType.split(';')[0];
  if (!/^audio\/[a-zA-Z0-9.+-]+(?:;codecs=[a-zA-Z0-9., -]+)?$/.test(encoded.mimeType)) throw new TypeError('Invalid advisor audio MIME type');
  encoded.filename ??= 'voice.' + ({'audio/webm':'webm','audio/wav':'wav','audio/mpeg':'mp3','audio/mp4':'m4a','audio/ogg':'ogg'}[type] || 'bin');
  if (!/^[A-Za-z0-9_.-]{1,100}$/.test(encoded.filename)) throw new TypeError('Invalid advisor audio filename');
  result.audio = {data:encoded.audioBase64,mimeType:encoded.mimeType,filename:encoded.filename};
  return result;
}

export async function prepareNativeAdvisorPayload(action,payload={}) {
  if (!NATIVE_ADVISOR_ACTIONS.includes(action)) throw new TypeError('Unsupported advisor action');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new TypeError('Advisor payload must be an object');
  const {signal,credential,...nonSecret} = payload;
  if (credential !== undefined && action !== 'configure') throw new TypeError('Credentials belong only in configure.credential');
  let prepared = action === 'transcribe' ? await encodeAdvisorAudio(nonSecret) : nonSecret;
  if (action==='syncBackground') prepared = {...prepared,state:prepareNativeAdvisorState(prepared)};
  const result = jsonOnly(prepared,{rejectSecrets:true});
  if (action === 'configure' && credential !== undefined) {
    if (typeof credential !== 'string' && (!credential || Array.isArray(credential) || typeof credential !== 'object')) throw new TypeError('Invalid advisor credential');
    result.credential = jsonOnly(credential);
  }
  return result;
}

export function prepareNativeAdvisorState({state={},config={},jobs=[],enabled=false,events=[]}={}) {
  const advisorConfig=state.aiAdvisor?.config ?? config;
  const worker=createBackgroundWorker({readContext:readAdvisorContext});
  const snapshot=worker.snapshot({state:{...state,aiAdvisor:{...state.aiAdvisor,config:advisorConfig}},jobs,enabled,events});
  snapshot.state.__advisorNativeContext=worker.context(snapshot);
  snapshot.state.__advisorNativeTools=getAdvisorTools(advisorConfig);
  return snapshot.state;
}

function abortError() { const error=new Error('Advisor request aborted');error.name='AbortError';return error; }
function nativeFailure(error) {
  const allowed = /^(?:HTTP_\d{3}|ADVISOR_[A-Z_]+|UNIMPLEMENTED|UNAVAILABLE|ABORTED)$/;
  const failure = new Error('Native advisor request failed');
  failure.code = allowed.test(error?.code || '') ? error.code : 'ADVISOR_NATIVE_ERROR';
  return failure;
}

export function createNativeAdvisorBridge({plugin}={}) {
  const nativePlugin = plugin || registerPlugin(NATIVE_ADVISOR_PLUGIN);
  return {async request(action,payload={}) {
    if (action && typeof action === 'object') { payload=action.payload ?? {};action=action.action; }
    if(typeof action==='string'&&action.startsWith('auth'))throw Object.assign(new Error('chatgpt_native_unsupported'),{code:'chatgpt_native_unsupported'});
    const signal = payload?.signal;
    if (signal != null && !(signal instanceof AbortSignal)) throw new TypeError('Invalid advisor AbortSignal');
    if (signal?.aborted) throw abortError();
    const prepared = await prepareNativeAdvisorPayload(action,payload);
    if (signal?.aborted) throw abortError();
    const requestId = globalThis.crypto?.randomUUID?.() || 'advisor-'+Date.now()+'-'+(++sequence);
    prepared.requestId = requestId;
    let listener;
    let aborted;
    const abortPromise = new Promise((resolve,reject) => {
      aborted = reject;
      listener = () => {
        reject(abortError());
        Promise.resolve().then(()=>nativePlugin.request({action:'status',payload:{cancelRequestId:requestId}})).catch(()=>{});
      };
      signal?.addEventListener('abort',listener,{once:true});
    });
    try {
      if (signal?.aborted) { aborted(abortError());throw abortError(); }
      const operation = Promise.resolve().then(()=>nativePlugin.request({action,payload:prepared})).catch(error=>{throw nativeFailure(error);});
      const result = sanitizeNativeAdvisorResponse(await Promise.race([operation,abortPromise]));
      if(action==='testConnection')return {...result,ok:result?.ok===true||result?.connected===true};
      return action==='listModels' && Array.isArray(result?.models) ? result.models : result;
    } finally { signal?.removeEventListener('abort',listener); }
  }};
}
