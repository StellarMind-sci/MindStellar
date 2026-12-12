export class AcademicUrlError extends Error {}
export function normalizeAcademicUrl(value){
 const input=String(value??'').trim();
 if(!input)throw new AcademicUrlError('请先选择学校入口或填写教务网址。');
 if(/\s/.test(input))throw new AcademicUrlError('网址不能包含空格，请粘贴完整的教务网址。');
 let url;try{url=new URL(/^[a-z][a-z\d+.-]*:/i.test(input)?input:'https://'+input);}catch{throw new AcademicUrlError('网址格式无效，请核对域名，例如 jw.example.edu.cn。');}
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||!url.hostname.includes('.')||url.hostname.endsWith('.')||!/^([a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z\d-]+$/i.test(url.hostname))throw new AcademicUrlError('请输入有效的 HTTP 或 HTTPS 教务网址，不要包含账号密码。');
 return url.href;
}
