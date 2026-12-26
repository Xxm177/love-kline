import { parseChat, scoreLocal } from './local'

self.onmessage = ({ data }: MessageEvent<string>) => {
  try {
    const { messages, skipped, undated } = parseChat(data)
    if (!messages.length) throw new Error('已收到文字，但没能识别出消息。请检查日期和时间后有没有正文，或只粘贴对话，每行一句。')
    self.postMessage({ rows: scoreLocal(messages), skipped, undated })
  } catch (err) {
    self.postMessage({ error: (err as Error).message })
  }
}
