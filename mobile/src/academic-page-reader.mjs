import {systemForUrl} from '../../web/academic-bridge/systems.mjs';
import {collectEams} from '../../web/academic-bridge/collect-eams.mjs';
import {captureTables} from '../../web/academic-bridge/capture.mjs';

export async function read(expected){
  if(location.href!==expected)throw Error('页面已跳转，请重新选择读取当前页。');
  const config=systemForUrl(expected);
  if(config)return collectEams(config);
  const capture=captureTables();
  if(!capture.tables.length)throw Error(capture.blockedFrames?'请从教务网站打开课表所在页面后重试。':'未识别到课表，请进入个人课表或选择课表文件。');
  return {schema:capture.schema,tables:capture.tables.map(table=>table.html)};
}
