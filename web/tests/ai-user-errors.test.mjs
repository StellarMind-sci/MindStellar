import test from 'node:test';
import assert from 'node:assert/strict';
import * as errors from '../modules/ai-advisor-errors.mjs';
test('user-facing failures are Chinese and do not echo raw browser or provider exceptions',()=>{
 assert.equal(typeof errors.userFacingError,'function');
 for(const [error,match] of [[new Error("Failed to execute 'remove' on 'Element': The node to be removed is no longer a child"),/界面/],[new TypeError('Failed to fetch'),/网络/],[new DOMException('Aborted','AbortError'),/取消/],[new Error('Invalid number arguments.dailyHours'),/数值/],[Object.assign(new Error('raw-private-token'),{code:'provider_credentials_rejected'}),/密钥|凭据/]]){
  const message=errors.userFacingError(error);assert.match(message,match);assert.doesNotMatch(message,/raw-private|Failed to|Invalid number/);
 }
 assert.equal(errors.userFacingError(new Error('请填写顾问名称与系统提示词')),'请填写顾问名称与系统提示词');
 assert.match(errors.userFacingError(new Error('unknown raw-private-token')),/未完成/);
});
