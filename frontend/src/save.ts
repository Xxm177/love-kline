import type { Row } from './local'
import { reportText, type Summary } from './report'

export function download(blob:Blob, name:string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.download = name
  link.href = url
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),15000)
}
export function saveDetails(rows:Row[], english=false) {
  const quote=(value:string)=>{
    const safe=/^\s*[=+\-@＝＋－＠]/u.test(value) ? "'"+value : value
    return '"'+safe.replaceAll('"','""')+'"'
  }
  const csv=rows.map((r,i)=>[i+1,quote(r.time),quote(r.sender),quote(r.message),r.score ?? (english?'Unscored':'未评分'),
    quote(reportText(r.dimension,english)),quote(reportText(r.reason,english))].join(','))
  const header=english?'No.,Time,Sender,Message,Score,Tone,Note':'序号,时间,昵称,原文,评分,语气,说明'
  download(new Blob(['\ufeff'+header+'\r\n',csv.join('\r\n')], {type:'text/csv;charset=utf-8'}),english?'chat-details.csv':'聊天明细.csv')
}
async function drawSVG(ctx:CanvasRenderingContext2D, text:string, x:number, y:number, width:number,height:number) {
  const img=new Image()
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(text)
  await img.decode()
  ctx.drawImage(img,x,y,width,height)
}
// Deliberately draw only summary fields and the plot. Never rasterize a chat or a name.
export async function saveCard(summary:Summary, svg:string, art:SVGSVGElement, label:string, english=false) {
  const canvas=document.createElement('canvas')
  canvas.width=1680
  canvas.height=1280
  const ctx=canvas.getContext('2d')!
  ctx.scale(2,2)
  ctx.fillStyle='#fff6ea'
  ctx.fillRect(0,0,840,640)
  const font=' "Microsoft YaHei",sans-serif'
  ctx.fillStyle='#d83350'
  ctx.font='bold 21px Arial'
  ctx.fillText('♥  Love Kline',52,59)
  ctx.fillStyle='#352926'
  ctx.font=(english?'bold 38px':'bold 42px')+font
  ctx.fillText(english?summary.titleEn:summary.title,50,124,350)
  ctx.fillStyle='#78605a'
  ctx.font=(english?'16px':'18px')+font
  const count=english?summary.scored+' scored'+(summary.missing?', '+summary.missing+' missing':'')
    :summary.scored+' 条已评分'+(summary.missing?'，缺 '+summary.missing+' 条':'')
  ctx.fillText(label+'   /   '+count,52,169,350)
  ctx.fillStyle='#fff'
  ctx.beginPath()
  ctx.roundRect(34,192,772,380,25)
  ctx.fill()
  await drawSVG(ctx,new XMLSerializer().serializeToString(art),416,10,356,198)
  const w=Number(/viewBox="0 0 ([\d.]+)/.exec(svg)?.[1]||640)
  const plotWidth = Math.min(w * 1.3,722)
  const plotHeight = Math.min(260*722/w,275)
  const plot = svg.replace('width="100%"','width="'+w+'"')
  await drawSVG(ctx,plot,(840-plotWidth)/2,208,plotWidth,plotHeight)
  ctx.fillStyle='#3f302f'
  ctx.font='bold 19px'+font
  ctx.textAlign='center'
  const metrics=english?['Warmer','Steady','Cooler','Total']:['升温','平稳','降温','累计']
  const values=[summary.positive,summary.neutral,summary.negative,summary.total]
  ctx.fillText(metrics.map((name,i)=>name+'  '+values[i]).join('    ·    '),420,530,730)
  ctx.fillStyle='#917b73'
  ctx.font='16px'+font
  ctx.fillText(english?summary.factEn:summary.fact,420,610,745)
  const blob=await new Promise<Blob | null>(resolve=>canvas.toBlob(resolve))
  if (!blob) throw Error('图片生成失败')
  return blob
}
