import { parseChat, scoreLocal } from './local'

self.onmessage = ({ data }: MessageEvent<string>) => {
  try {
    const { messages, skipped, undated } = parseChat(data)
    if (!messages.length) throw new Error('没找到聊天内容。试试复制几句对话，每句放一行。')
    self.postMessage({ rows: scoreLocal(messages), skipped, undated })
  } catch (err) {
    self.postMessage({ error: (err as Error).message })
  }
}
