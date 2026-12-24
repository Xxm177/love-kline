// Keep the normal dist for the server, plus a portable double-click copy.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
const isPublic = process.argv.includes('--public')
const dir = new URL(isPublic ? './.public-build/' : './dist/', import.meta.url)
let html = await readFile(new URL('index.html', dir), 'utf8')
for (const [tag, path] of html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="(\.\/assets\/[^"]+)"[^>]*>(?:<\/script>)?/g)) {
  const asset = await readFile(new URL(path, dir), 'utf8')
  const inline = path.endsWith('.js')
    ? '<script type="module">' + asset.replace(/<\/script/gi, '<\\/script') + '</script>'
    : '<style>' + asset + '</style>'
  html = html.replace(tag, () => inline)
}
if (html.includes('src="./assets/') || !html.includes('<style>')) throw new Error('Incomplete offline build')
if (isPublic) {
  const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; worker-src blob: data:; img-src data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
  html = html.replace('<head>', '<head>\n    <meta http-equiv="Content-Security-Policy" content="'+policy+'">\n    <meta name="robots" content="noindex, nofollow">\n    <meta name="referrer" content="no-referrer">\n    <meta name="description" content="复制几句微信或 QQ 聊天，免费画出你们的心动曲线。无需登录，聊天只在你的设备上处理。">')
  if (/DeepSeek|generate-kline|\/api\/|精读|DEEPSEEK_API_KEY/i.test(html)) throw new Error('Unexpected AI code in public build')
  const output = new URL('./dist-public/', import.meta.url)
  await mkdir(output, {recursive:true})
  await writeFile(new URL('index.html',output), html)
} else {
  await writeFile(new URL('../心动曲线.html', import.meta.url), html)
}
