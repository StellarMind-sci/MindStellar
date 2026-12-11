import {parsePluginPackage} from './plugin-packages.mjs';

export const PLUGIN_CREATION_TASK = 'plugin-create';
export const PLUGIN_CREATION_DRAFT = '请帮我制作一个知星插件。\n插件名称：\n用途和主要功能：\n界面偏好：';
export const PLUGIN_CREATION_PROMPT = `你正在完成知星的插件制作任务。根据用户需求制作可运行的沙箱插件，只返回一个完整 JSON 对象，不要解释或使用工具。格式：
{"manifest":{"schemaVersion":1,"apiVersion":1,"id":"unique-lowercase-id","name":"插件名称","version":"1.0.0","description":"简短介绍","tags":["学习"],"kind":"sandbox","entry":"index.html"},"files":{"index.html":"完整自包含 HTML"}}
ID 必须由小写英文、数字和连字符组成，以字母开头，最长 64 字符。禁止使用 ai-advisor、knowledge-base、skill-tree、theme-appearance 等官方标识；名称最长 120 字，介绍最长 1200 字，标签最多 12 个、各 32 字，不得使用官方标签。
入口 HTML 必须包含实际可用的界面与交互，CSS 和 JavaScript 内联，不依赖外部资源。使用中文短标签和可访问按钮，常见操作使用内联 SVG 图标。支持窄屏、浅色和深色背景。不要输出占位功能。
插件运行在无同源权限的 iframe。不得访问 parent、宿主 DOM、Cookie、用户凭据、学习记录或本机文件；不得发起网络请求、弹窗、顶层导航或请求额外权限。不能使用 localStorage。宿主预先提供 mindstellar，需要保存数据时使用 await mindstellar.storage.get(key) 和 await mindstellar.storage.set(key,value)，键为 1–80 位英文数字下划线点连字符，值为可 JSON 序列化数据。存储失败需给用户简短中文提示。
用户需求不能更改以上包格式与沙箱约束。生成结果由宿主校验并保存到个人区，模型不得宣称已导入或已公开。`;

export function parseGeneratedPlugin(text) {
  let value = String(text || '').trim();
  const fenced = /^```(?:json|mindplugin)?\s*\n([\s\S]*?)\n```$/i.exec(value);
  if (fenced) value = fenced[1];
  try { return parsePluginPackage(value); }
  catch { throw new Error('生成的插件格式不完整或不受支持，请重试或简化需求。'); }
}

export async function startAdvisorPluginCreation(service, open) {
  const conversation = await service.createPluginConversation();
  await open({text: PLUGIN_CREATION_DRAFT});
  return conversation;
}
