import { computed, ref, watchEffect } from 'vue'

// Only an explicit language choice is remembered. Private browsers and
// file:// pages can deny storage access without affecting the switch.
const preference = 'love-kline-language'
const language = ref<'zh' | 'en'>('zh')
try { if (localStorage.getItem(preference) === 'en') language.value = 'en' } catch {}
export const en = computed(() => language.value === 'en')
export function t(zh: string, english: string) {
  return en.value ? english : zh
}
export function switchLanguage() {
  language.value = en.value ? 'zh' : 'en'
  try { localStorage.setItem(preference, language.value) } catch {}
}
watchEffect(() => {
  document.documentElement.lang = t('zh-CN', 'en')
  document.title = t('心动曲线 · Love Kline', 'Love Kline · Chart your chat')
})

// The local worker and file reader return the same errors in both builds.
const errors: Record<string, string> = {
  '文件超过 10 MB，分成几个小文件再试试。': 'This file is over 10 MB. Split it into smaller files.',
  '内容超过 10 MB，分成几段试试。': 'This chat is over 10 MB. Try a smaller section.',
  '读不懂这个文件，请另存为 UTF-8 格式的 TXT，或直接粘贴聊天内容。': 'Save the file as a UTF-8 TXT file or paste the chat directly.',
  '暂时读不到这段聊天，请用手机自带浏览器或新版 Chrome 再试一次。': 'Try opening this page in your default browser or the latest Chrome.',
  '已收到文字，但没能识别出消息。请检查日期和时间后有没有正文，或只粘贴对话，每行一句。': 'We received text but found no messages. Check for text after each date or paste one message per line.',
  '一次最多看 20 万条消息，请分段导入。': 'Import up to 200,000 messages at a time.',
}
export function translate(text: string) {
  return en.value ? (errors[text] ?? text) : text
}
