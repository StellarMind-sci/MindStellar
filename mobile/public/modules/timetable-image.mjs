import { projectTimetable, compactWeeks } from './timetable-layout.mjs';
import {isCardFieldVisible,occurrenceDetails} from './timetable-card-display.mjs';

export function cardColor(value) {
  return /^#[0-9a-f]{6}$/i.test(String(value)) ? value : '#e3f0e3';
}
function fit(ctx,text,width) {
  let value=String(text??'');
  if(ctx.measureText(value).width<=width)return value;
  while(value && ctx.measureText(value+'…').width>width)value=value.slice(0,-1);
  return value+'…';
}
function wrap(ctx,text,width,maxLines) {
  const lines=[];let line='';
  for(const char of String(text??'')){
    if(ctx.measureText(line+char).width>width&&line){lines.push(line);line='';if(lines.length===maxLines)break;}
    line+=char;
  }
  if(lines.length<maxLines&&line)lines.push(line);
  return lines;
}
export async function renderTimetableImage(plan,week,{document:doc=globalThis.document,today=new Date()}={}) {
  const projection=projectTimetable(plan,week,today),scale=1.35,padding=36,headY=150,timeWidth=100,width=1480,dayWidth=(width-padding*2-timeWidth)/7;
  const chartHeight=projection.height*scale,canvas=doc.createElement('canvas');
  canvas.width=width;canvas.height=Math.ceil(headY+72+chartHeight+70);
  const ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('当前环境无法生成时间表图片');
  ctx.fillStyle='#fffdf7';ctx.fillRect(0,0,width,canvas.height);
  ctx.textBaseline='top';ctx.fillStyle='#283b2e';ctx.font='600 32px "Microsoft YaHei",sans-serif';
  ctx.fillText(fit(ctx,plan.name,width-72),padding,35);
  ctx.font='18px "Microsoft YaHei",sans-serif';ctx.fillStyle='#637567';
  ctx.fillText('第 '+projection.week+' 周  ·  '+projection.days[0].date+' — '+projection.days[6].date,padding,90);
  ctx.fillStyle='#f3f3e9';ctx.fillRect(padding,headY,width-padding*2,72);
  ctx.fillStyle='#536855';ctx.font='18px "Microsoft YaHei",sans-serif';
  ctx.fillText('时间',padding+25,headY+22);
  const names=['','周一','周二','周三','周四','周五','周六','周日'];
  projection.days.forEach((day,index)=>{
    const x=padding+timeWidth+index*dayWidth;
    ctx.fillText(names[day.weekday],x+22,headY+12);
    ctx.font='14px "Microsoft YaHei",sans-serif';ctx.fillText(day.date.slice(5).replace('-','/'),x+22,headY+39);ctx.font='18px "Microsoft YaHei",sans-serif';
  });
  const gridY=headY+72;
  for(const gap of projection.gaps){const y=gridY+gap.top*scale;ctx.fillStyle='#eef0e8';ctx.fillRect(padding,y,width-padding*2,gap.height*scale);if(gap.labelVisible){ctx.fillStyle='#85917d';ctx.font='11px "Microsoft YaHei",sans-serif';ctx.fillText('空档',padding+30,y+gap.height*scale/2-15);ctx.fillText(gap.startTime+'–'+gap.endTime,padding+9,y+gap.height*scale/2+3);}}
  ctx.lineWidth=1;ctx.strokeStyle='#e6e4d9';
  for(let i=0;i<=7;i++){const x=padding+timeWidth+i*dayWidth;ctx.beginPath();ctx.moveTo(x,headY);ctx.lineTo(x,gridY+chartHeight);ctx.stroke();}
  ctx.strokeRect(padding,headY,width-padding*2,72+chartHeight);
  projection.timeline.forEach(slot=>{
    const y=gridY+(slot.startMinute-projection.originMinute)*projection.pixelsPerMinute*scale;
    ctx.beginPath();ctx.moveTo(padding,y);ctx.lineTo(width-padding,y);ctx.stroke();
    const bottom=gridY+(slot.endMinute-projection.originMinute)*projection.pixelsPerMinute*scale;ctx.beginPath();ctx.moveTo(padding,bottom);ctx.lineTo(width-padding,bottom);ctx.stroke();
  });
  for(const label of projection.labels){const y=gridY+label.top*scale,h=label.height*scale;ctx.fillStyle='#f4f5ec';ctx.fillRect(padding,y,timeWidth-(label.shifted?10:0),h);ctx.fillStyle='#536855';ctx.font='600 17px "Microsoft YaHei",sans-serif';ctx.fillText(String(label.number),padding+40,y+h/2-18);ctx.font='12px "Microsoft YaHei",sans-serif';ctx.fillText(label.startTime+'–'+label.endTime,padding+7,y+h/2+4);if(label.shifted){ctx.strokeStyle='#819676';ctx.beginPath();ctx.moveTo(padding+timeWidth-10,y+h/2);ctx.lineTo(padding+timeWidth,gridY+label.anchor*scale);ctx.stroke();}}
  for(const item of projection.occurrences){
    const index=projection.days.findIndex(day=>day.weekday===item.weekday),laneWidth=dayWidth/item.laneCount;
    const x=padding+timeWidth+index*dayWidth+item.lane*laneWidth+5,y=gridY+item.top*scale,w=laneWidth-10,h=item.height*scale;
    ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
    ctx.globalAlpha=item.ghost?1:.2;ctx.fillStyle=item.ghost?'#e7ebe4':cardColor(isCardFieldVisible(item.card,'color')?item.card.color:'#c5ccc2');ctx.fillRect(x,y,w,h);ctx.globalAlpha=1;
    ctx.fillStyle=item.ghost?'#68796b':'#203e2c';ctx.font='600 17px "Microsoft YaHei",sans-serif';
    const titleLines=isCardFieldVisible(item.card,'title')?wrap(ctx,item.card.title,w-16,2):[];let lineY=y+9;
    for(const line of titleLines){ctx.fillText(line,x+8,lineY);lineY+=22;}
    ctx.font='13px "Microsoft YaHei",sans-serif';
    const details=occurrenceDetails(item);
    for(const line of details){ctx.fillText(fit(ctx,line,w-16),x+8,lineY);lineY+=18;}
    ctx.restore();
  }
  ctx.fillStyle='#7d897e';ctx.font='14px "Microsoft YaHei",sans-serif';
  ctx.fillText('知星 MindStellar · 仅包含当前时间表的第 '+projection.week+' 周',padding,canvas.height-38);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('时间表图片生成失败')),'image/png'));
}
