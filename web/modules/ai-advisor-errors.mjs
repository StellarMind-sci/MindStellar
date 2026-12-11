// Deliberately finite: remote error messages can contain credentials or model input.
import {safeDiagnostic,diagnosticText} from './ai-provider-diagnostics.mjs';
export const ADVISOR_ERRORS=Object.freeze({
  github_project_unavailable:'GitHub 项目暂时无法读取，请检查公开项目名称、文件路径或稍后重试。',
  knowledge_download_url:"请使用公开网站的 HTTP/HTTPS 文档地址，不支持本机、私网或带登录信息的链接。",
  knowledge_download_large:"在线文档超过 20 MiB，请下载后通过打开文件导入。",
  knowledge_download_failed:"资料载入失败，请检查链接是否公开可访问，或下载后手动打开。",
  knowledge_download_format:"此链接未返回可读取的文档，请选择 PDF、Office、文本文件或公开网页。",
  max_tokens_invalid:'回复 token 上限请填写正整数，或留空表示不限制。',
  model_output_limit_required:'此服务要求指定输出上限，但未提供模型上限。请在模型连接中填写每次回复最大 token 后重试。',
  attachment_open_name_invalid:'附件文件名无效，请下载原文件后打开。',
  attachment_open_type_unsupported:'此文件类型不能自动调用系统应用，请下载完整原文件后自行打开。',
  attachment_open_size_invalid:'文件大小超出系统打开限制（最大 500 MB），请下载原文件。',
  attachment_open_incomplete:'原文件传输未完成，未打开不完整文件；请重试或下载。',
  attachment_open_unavailable:'当前环境不能调用系统默认应用，请下载原文件后打开。',
  attachment_open_failed:'系统未能打开文件，请检查默认文件关联，或下载原文件后打开。',
  web_search_input_invalid:'搜索词须为 1–500 个字符，结果数量须为 1–10。',
  web_search_unavailable:'联网搜索暂时不可用，请检查网络或稍后重试。',
  web_search_response_invalid:'搜索未返回可用来源（可能无匹配结果、验证页面或页面结构变化），请换词重试。',
  web_search_backend_required:'联网搜索需要本机网页版服务，请使用“打开知星网页版.cmd”启动。',
  provider_request_invalid:'请求参数或接口协议不兼容（HTTP 400/422），请核对厂商区域、模型 ID 和输出长度。',
  provider_quota_exhausted:'账户余额或套餐额度不足，请到厂商用量页检查；订阅额度与 API 余额分别计算。',
  request_timeout:'请求超时，已停止等待；请检查网络后重试。',
  cancelled:'操作已取消。',
  server_busy:'当前连接服务正忙，请稍后重试。',
  endpoint_invalid:'接口地址格式无效，请输入完整 HTTP(S) 基础地址。',
  endpoint_requires_https:'远程接口需使用 HTTPS；本机模型可使用回环 HTTP 地址。',
  official_endpoint_fixed:'官方厂商地址与所选区域不一致；其他服务请选择自定义接口。',
  model_required:'请先读取模型列表或手动填写模型 ID。',
  model_invalid:'模型 ID 格式不正确，请核对厂商返回的名称。',
  model_pagination_incomplete:'模型目录未能完整读取，请重试或手动填写模型 ID。',
  codex_not_found:'未找到 Codex 可执行文件。请安装官方 Codex，或通过 MINDSTELLAR_CODEX_PATH 指定 codex.exe 后重启网页版服务。',
  codex_executable_invalid:'请配置真正的 codex.exe 路径，不能使用 CMD、BAT 或 PowerShell 包装脚本。',
  codex_keyring_unavailable:'Codex 无法使用系统凭据库，请检查 Windows 凭据管理器后重新登录。',
  codex_login_port_busy:'Codex 登录回调端口被占用，请完成或取消另一个登录窗口后重试。',
  codex_process_closed:'Codex App Server 已关闭，请重试连接；仍失败时重启网页版服务。',
  codex_request_timeout:'Codex App Server 响应超时，请重试或重启网页版服务。',
  codex_request_failed:'Codex App Server 拒绝了请求。请检查账户、模型权限与 Codex 版本后重试。',
  codex_response_invalid:'Codex App Server 返回了不兼容的响应，请核对 Codex 版本。',
  codex_profile_invalid:'知星的 Codex 配置目录无效，无法安全启动。',
  codex_account_limit:'已达到 8 个账户上限，请退出不再使用的账户。',
  not_configured:'尚未配置模型连接，请先应用连接设置。',
  provider_credentials_rejected:'凭据无效或已过期，请重新登录或更新 API Key。',
  provider_permission_denied:'当前账户没有访问权限，请检查模型与账户授权。',
  provider_model_not_found:'模型不存在或当前账户不可访问，请重新读取模型列表。',
  provider_rate_limited:'供应商请求限流，请稍后重试并检查用量。',
  provider_unreachable:'无法连接模型供应商，请检查网络和接口地址。直接打开 HTML 时也可能受浏览器跨域限制，请使用网页版启动入口。',
  provider_failed:'供应商服务异常，请稍后重试。',
  provider_output_incomplete:'模型输出未完整结束，未计为连接成功。请提高输出 token 上限，或缩短输入后重试。',
  provider_output_empty:'模型没有返回文本或工具调用，未计为连接成功。请检查模型能力和输出 token 上限。',
  provider_response_invalid:'供应商返回了无法识别的响应。',
  provider_stream_incomplete:'模型响应未完整结束，本次未视为成功。',
  provider_unsupported:'供应商不支持此接口，可手动填写模型 ID。',
  configuration_mismatch:'连接配置已变化，请重新应用设置。',
  advisor_runtime_closed:'应用连接已关闭，请重新打开知星。',
  vault_unavailable:'系统安全凭据存储不可用，请检查 Windows 用户环境。',
  credential_invalid:'凭据格式无效，请重新输入。',
  chatgpt_runtime_required:'请双击 web 文件夹中的“打开知星网页版.cmd”，在本机网页入口登录；直接双击 HTML 不具备授权后端。',
  personal_backend_unreachable:'本机连接服务不可用或页面会话已过期，请重新打开“打开知星网页版.cmd”并刷新网页。',
  chatgpt_login_required:'ChatGPT 授权已失效，请重新登录。',
  chatgpt_plan_permission_required:'已登录，但未授权使用 ChatGPT 套餐；请重新授权。',
  chatgpt_authorization_denied:'已取消或拒绝 ChatGPT 授权。',
  chatgpt_identity_invalid:'ChatGPT 身份校验未通过，请重新登录。',
  chatgpt_login_expired:'登录等待已超时，请重新登录。',
  chatgpt_network_failed:'ChatGPT 授权服务不可达，请检查网络后重试。',
  chatgpt_browser_failed:'无法打开系统浏览器，请检查默认浏览器。',
  chatgpt_native_unsupported:'Android 暂未接入 ChatGPT 订阅登录，请使用 API Key 或 Windows 版知星。',
  subscription_sharing_usage_limit_exceeded:'ChatGPT 套餐用量已达限制，请打开管理用量。',
  subscription_sharing_usage_unavailable:'当前无法使用 ChatGPT 套餐，请打开管理用量检查授权。'
});
export function advisorError(code,fallback='模型服务请求失败。',diagnostic){const details=safeDiagnostic(diagnostic),suffix=diagnosticText(details);const error=new Error((ADVISOR_ERRORS[code]??fallback)+(suffix?'\n'+suffix:''));error.code=Object.hasOwn(ADVISOR_ERRORS,code)?code:'advisor_failed';if(Object.keys(details).length)error.diagnostic=details;return error;}

// UI boundary: preserve useful local validation, never print unknown remote exception text.
export function userFacingError(error,fallback='操作未完成，请重试。') {
 const code=error?.code;
 if(Object.hasOwn(ADVISOR_ERRORS,code))return advisorError(code,fallback,error?.diagnostic).message;
 const message=typeof error==='string'?error:String(error?.message??'');
 if(Object.hasOwn(ADVISOR_ERRORS,message))return advisorError(message,fallback,error?.diagnostic).message;
 if(error?.name==='AbortError'||/\bcancelled\b|\baborted\b/i.test(message))return '操作已取消，可以重新尝试。';
 if(error?.name==='TimeoutError'||/timeout|timed out/i.test(message))return '请求等待超时，请检查连接后重试。';
 if(/Failed to (?:fetch|load)|NetworkError|network request|ECONN|ENOTFOUND|fetch failed/i.test(message))return '网络连接未成功，请检查网络和本机服务后重试。';
 if(/Failed to execute.*(?:remove|replace)|no longer a child|NotFoundError/i.test(message))return '界面更新未完成，请重新打开当前编辑后重试。';
 if(/Data permission denied|Tool not allowed|capability|permission denied/i.test(message))return '当前权限不允许此操作，请在顾问设置中检查对应的数据和工具权限。';
 if(/changed since preview|conflict|stale proposal/i.test(message))return '相关数据已在预览后变化，请重新生成提案再确认。';
 if(/Record no longer exists|not found|no longer exists/i.test(message))return '对应记录已不存在或不可用，请刷新后重新选择。';
 if(/Invalid number|Expected finite|Invalid .*duration/i.test(message))return '填写的数值无效，请检查范围和数字格式。';
 if(/calendar date|HH:MM|timestamp|report range/i.test(message))return '日期或时间格式无效，请检查日期范围和时间。';
 if(/Unknown field|Missing arguments|Invalid type|Expected object|Invalid array|Tool arguments|Input nesting|Unsafe input|Unknown tool|Unsupported mutation|Unknown .*identifier/i.test(message))return '操作参数不符合要求，请检查填写内容或让顾问重新生成提案。';
 if(/QuotaExceededError|quota.*(?:storage|exceeded)|disk full/i.test(message))return '本地存储空间不足，请释放空间后重试。';
 if(/[\u3400-\u9fff]/.test(message)&&message.length<=700&&!/\b(?:stack|TypeError|ReferenceError|SyntaxError|access_token|refresh_token|authorization|Bearer)\b|sk-[A-Za-z0-9]/i.test(message))return message;
 return fallback;
}
