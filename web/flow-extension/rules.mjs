export function validateRules(rules){
 if(!Array.isArray(rules)||rules.length>500)throw new Error('invalid_rules');
 return rules.map(rule=>{
  if(!rule||!['application','website'].includes(rule.kind)||!['allow','block','grey'].includes(rule.classification)||typeof rule.value!=='string'||rule.value.length>2048)throw new Error('invalid_rules');
  if(rule.kind==='website'){
   const url=new URL(rule.value.includes('://')?rule.value:'https://'+rule.value);
   if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.port||url.search||url.hash)throw new Error('invalid_rules');
   return {...rule,value:url.hostname+(url.pathname==='/'?'':url.pathname.replace(/\/$/,''))};
  }return {...rule};
 });
}
export function classifyWebsite(value,rules){
 const url=new URL(value);
 return rules.filter(rule=>{if(rule.kind!=='website')return false;const parsed=new URL('https://'+rule.value);return parsed.hostname===url.hostname&&(parsed.pathname==='/'||url.pathname===parsed.pathname||url.pathname.startsWith(parsed.pathname+'/'));}).sort((a,b)=>b.value.length-a.value.length)[0]?.classification??'grey';
}
