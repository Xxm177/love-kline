import { maskText, type Row, type Score } from '../local'
export type Progress = { current:number; total:number }
type Status = {
  status: 'pending' | 'processing' | 'done' | 'error' | 'not_found'
  progress?: Progress
  error?: string
  result?: {total:number; skipped:number; scores: Omit<Score,'reason'>[] }
}
export const onlineMode = location.protocol.startsWith('http')
export async function request<T>(path:string, settings:RequestInit = {}):Promise<T> {
  const response = await fetch('/api'+path, {
    cache:'no-store', ...settings,
    signal:AbortSignal.any([AbortSignal.timeout(30000), ...(settings.signal ? [settings.signal] : [])])
  })
  const data = await response.json()
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : '请求失败，请稍后重试。')
  return data
}
export function redact(rows:Row[]) {
  const names = [...new Set(rows.map(r=>r.sender).filter(s=>s.length>=2))].sort((a,b)=>b.length-a.length)
  const matchNames = names.length && names.length <= 100
    ? new RegExp(names.map(name=>name.replace(/[.*+?^{}$()|[\]\\]/g,'\\$&')).join('|'),'g') : null
  return rows.map(({message})=>{
    const line = maskText(message.replace(/[\u0000-\u001f\u0085\u2028\u2029]+/g,' ')).trim()
    return matchNames ? line.replace(matchNames,'[昵称]') : line
  }).join('\n')
}
export function makePayload(rows:Row[], preview:string) {
  const lines = preview.split('\n')
  if (lines.length!==rows.length || lines.some(line=>!line.trim() || /[\u0000-\u001f\u0085\u2028\u2029]/.test(line)))
    throw new Error('请保留每句话的位置，保持 '+rows.length+' 个非空行。需要删除的内容可以改成「略」。')
  const content = lines.map((line,i)=>(rows[i].time || '2000-01-01 00:00')+' 访客：'+line.trim()).join('\n')
  const form = new FormData()
  const file = new Blob([content], {type:'text/plain'})
  if (file.size > 10*1024*1024) throw new Error('处理后超过了 10 MB，请分段精读。')
  form.append('file',file,'chat.txt')
  return form
}
async function pause(signal: AbortSignal, delay:number) {
  signal.throwIfAborted()
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {signal.removeEventListener('abort',cancel); resolve()},delay)
    function cancel(){ clearTimeout(timer); reject(signal.reason) }
    signal.addEventListener('abort', cancel, {once:true})
  })
}
export async function poll(id:string,rows:Row[],signal:AbortSignal,onProgress:(progress:Progress)=>void) {
  let errors = 0
  while(true) {
    signal.throwIfAborted()
    let task:Status
    try {
      task = await request<Status>('/task/'+id+'?summary=true&scores=true',{signal})
      errors = 0
    } catch {
      signal.throwIfAborted()
      if (++errors > 3) throw new Error('连接中断了，请检查网络后重新精读。')
      await pause(signal, 750 * 2**(errors-1))
      continue
    }
    if (task.status==='error' || task.status==='not_found')
      throw new Error(task.error || '这次精读已失效，可以重新开始。')
    if (task.status==='done') {
      const data = task.result
      if (!data || data.skipped || data.total!==rows.length || data.scores?.length!==rows.length)
        throw new Error('精读返回的条数不一致，已保留本机结果。')
      return rows.map((row,i)=>({...row,...data.scores[i],reason:''}))
    }
    if (!task.progress || !['pending','processing'].includes(task.status)) throw new Error('进度信息缺失，请再试一次。')
    onProgress(task.progress)
    await pause(signal,1300)
  }
}
export async function discard(id:string) {
  if (!id) return true
  try {
    const response=await fetch('/api/task/'+id,{method:'DELETE',keepalive:true,signal:AbortSignal.timeout(5000)})
    return response.ok || response.status===404
  } catch { return false }
}
