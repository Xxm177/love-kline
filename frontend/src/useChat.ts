import {ref, shallowRef, nextTick, onUnmounted} from 'vue'
import LocalWorker from './worker?worker&inline'
import {example} from './examples'
import { en } from './i18n'
import type {Row} from './local'

export function useChat(beforeReset?: () => void) {
  const draft = ref('')
  const filename = ref('')
  const error = ref('')
  const local = shallowRef<Row[]>([])
  const skipped = ref(0)
  const sample = ref(false)
  const busy = ref(false)
  let worker: Worker | undefined
  let story = 0
  function scrollUp(){
    nextTick(()=>window.scrollTo({top:0,behavior:'instant'}))
  }
  function analyze(demo=false) {
    if (busy.value) return
    if(demo) {
      draft.value = example(story++, en.value)
      filename.value = ''
    }
    error.value = ''
    if (new Blob([draft.value]).size > 10*1024*1024) {
      error.value='内容超过 10 MB，分成几段试试。'
      return
    }
    sample.value = demo
    busy.value=true
    const fail=() => {stop();error.value='暂时读不到这段聊天，请用手机自带浏览器或新版 Chrome 再试一次。'}
    try {
      worker = new LocalWorker()
      worker.onmessage = ({data}) => {
        stop()
        if (data.error) {error.value = data.error; return}
        skipped.value = data.skipped
        local.value = data.rows
        scrollUp()
      }
      worker.onerror=fail
      worker.postMessage(draft.value)
    } catch { fail() }
  }
  function reset(clear=true) {
    error.value=''
    beforeReset?.()
    local.value=[]
    sample.value=false
    skipped.value=0
    if(clear) {draft.value='';filename.value=''}
    scrollUp()
  }
  function nextStory(){reset();analyze(true)}
  function stop(){
    worker?.terminate()
    worker=undefined
    busy.value=false
  }
  window.addEventListener('pagehide',stop)
  onUnmounted(()=>{window.removeEventListener('pagehide',stop);stop()})
  return {draft,filename,error,local,skipped,sample,busy,scrollUp,analyze,reset,nextStory}
}
