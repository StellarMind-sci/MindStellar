// One capability list is shared by the settings surfaces and execution gates.
export const LIBRARY_CAPABILITIES = [
 ['library_list','资料列表','read'],['library_search','检索片段','read'],['library_read','读取正文','read'],
 ['library_update','内容修改建议','review'],['library_format','排版建议','review'],
 ['library_create','创建笔记','write'],['library_annotate','添加批注','write'],
 ['library_import','导入公开资料','write'],['library_delete','移入回收站','write'],['library_restore','恢复资料','write'],
];
export const LIBRARY_CAPABILITY_NAMES=LIBRARY_CAPABILITIES.map(([name])=>name);
export const moduleForCapability=name=>name.startsWith('skill_')?'skill-tree':name.startsWith('library_')||name.startsWith('knowledge_')?'knowledge-base':null;
export function libraryCapabilities(config){
 // A saved allowlist (including an empty or malformed one) overrides legacy defaults.
 if(Object.hasOwn(config??{},'capabilities'))return Array.isArray(config.capabilities)?config.capabilities.filter(name=>LIBRARY_CAPABILITY_NAMES.includes(name)):[];
 // The pre-allowlist library used an explicit global plugin grant. A missing
 // version alone is not consent; a versioned config without its list fails closed.
 return config?.libraryPermissionsVersion==null&&config?.permissions?.plugins===true?[...LIBRARY_CAPABILITY_NAMES]:[];
}
export function libraryCapabilityAllowed(config,name,{autonomous=false}={}){
 if(config?.permissions?.plugins!==true||!LIBRARY_CAPABILITY_NAMES.includes(name))return false;
 if(!libraryCapabilities(config).includes(name))return false;
 if(!autonomous)return true;
 return config.autonomy?.enabled===true&&config.autonomy?.capabilities?.includes(name)&&!['library_update','library_format'].includes(name);
}
export const libraryReadAllowed=config=>libraryCapabilityAllowed(config,'library_read')&&libraryCapabilityAllowed(config,'library_search');
export function moduleHistoryAllowed(message,config){
 const plugins=new Set(message.contextPluginIds||[]);
 for(const ref of message.references||[])if(ref.kind?.startsWith('knowledge')||ref.sourcePluginId==='knowledge-base')plugins.add('knowledge-base');else if(ref.kind==='skill-tree')plugins.add('skill-tree');
 if(plugins.has('knowledge-base')&&!libraryReadAllowed(config))return false;
 if(plugins.has('skill-tree')&&!['skill_tree_read','skill_domain_read','skill_node_read','skill_route_read'].every(name=>config.capabilities?.includes(name)))return false;
 return true;
}
export function setModuleCapability(config,name,enabled,{autonomous=false}={}){
 const inherited=libraryCapabilities(config);
 config.capabilities=Array.isArray(config.capabilities)?config.capabilities:inherited;
 config.autonomy||={enabled:false,capabilities:[]};config.autonomy.capabilities||=[];
 config.libraryPermissionsVersion=1;
 const owner=autonomous?config.autonomy:config;
 owner.capabilities=owner.capabilities.filter(value=>value!==name);
 if(enabled&&(!autonomous||config.capabilities.includes(name)))owner.capabilities.push(name);
 if(!enabled&&!autonomous)config.autonomy.capabilities=config.autonomy.capabilities.filter(value=>value!==name);
}
