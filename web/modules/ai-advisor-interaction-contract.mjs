const text=(max=2000)=>({type:'string',maxLength:max});
const cardItem={type:'object',additionalProperties:false,required:['label','value'],properties:{label:text(100),value:text(2000)}};
const cardField={type:'object',additionalProperties:false,required:['id','label','type'],properties:{id:{type:'string',pattern:'^[a-zA-Z][a-zA-Z0-9_-]{0,39}$'},label:text(100),type:{type:'string',enum:['text','choice','boolean']},options:{type:'array',maxItems:20,items:text(200)},value:{anyOf:[text(2000),{type:'boolean'}]}}};
export const PRESENT_CARD_TOOL={type:'function',function:{name:'present_card',description:'展示可交互的建议、选项或结果卡片，供用户批准、编辑、取消。此工具不修改业务数据；修改任务、报告等必须使用对应业务工具。不要在正文输出卡片JSON。',parameters:{type:'object',additionalProperties:false,required:['title','summary'],properties:{title:text(100),summary:text(4000),items:{type:'array',maxItems:20,items:cardItem},fields:{type:'array',maxItems:12,items:cardField}}}}};
export const ATTACHMENT_READ_TOOL={type:'function',function:{name:'attachment_read',description:'继续读取本次用户已附加的本地文本文件。offset为UTF-8字节偏移；使用返回的nextOffset分页。不支持任意路径或未附加文件。',parameters:{type:'object',additionalProperties:false,required:['id'],properties:{id:text(100),offset:{type:'integer',minimum:0},limit:{type:'integer',minimum:1,maximum:80000}}}}};
function bounded(value,max,required=false){if(typeof value!=='string'||value.length>max||required&&!value.trim())throw new Error('卡片文字无效或过长');return value.trim();}
export function normalizeInteractionCard(value){
 if(!value||Array.isArray(value)||typeof value!=='object')throw new Error('卡片格式无效');
 const title=bounded(value.title,100,true),summary=bounded(value.summary,4000),items=value.items??[],fields=value.fields??[];
 if(!Array.isArray(items)||items.length>20||!Array.isArray(fields)||fields.length>12)throw new Error('卡片项目过多');
 const ids=new Set();
 return {title,summary,items:items.map(item=>({label:bounded(item.label,100,true),value:bounded(item.value,2000)})),fields:fields.map(field=>{
  const id=bounded(field.id,40,true);if(!/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(id)||ids.has(id)||['constructor','prototype','__proto__'].includes(id)||!['text','choice','boolean'].includes(field.type))throw new Error('卡片字段无效');ids.add(id);
  const result={id,label:bounded(field.label,100,true),type:field.type};
  if(field.type==='boolean'){if(field.value!==undefined&&typeof field.value!=='boolean')throw new Error('请选择有效的开关值');result.value=field.value??false;}
  else{result.value=bounded(field.value??'',2000);if(field.type==='choice'){if(!Array.isArray(field.options)||!field.options.length||field.options.length>20)throw new Error('卡片选项无效');result.options=field.options.map(v=>bounded(v,200,true));if(result.value&&!result.options.includes(result.value))throw new Error('卡片选项无效');}}
  return result;
 })};
}

