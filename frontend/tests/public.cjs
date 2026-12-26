// Usage: node frontend/tests/public.cjs [static directory or single HTML file]
// Requires Playwright and Chrome. All test conversations are fictional.
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { statSync, readFileSync, realpathSync } = require('node:fs')
const { createServer } = require('node:http')
const { join, dirname, extname, sep } = require('node:path')
const { chromium } = require('playwright')

const entry = realpathSync(process.argv[2] || join(__dirname, '../dist-public'))
const index = statSync(entry).isDirectory() ? realpathSync(join(entry, 'index.html')) : entry
const root = dirname(index)
const prefix = '/love-kline/'
const contentTypes = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css',
  '.svg':'image/svg+xml', '.png':'image/png', '.ico':'image/x-icon', '.woff2':'font/woff2',
}

function staticPage(req, res) {
  try {
    if (req.method !== 'GET' || !req.url.startsWith(prefix)) throw Error()
    const name = decodeURIComponent(req.url.slice(prefix.length))
    const path = name ? realpathSync(join(root, name)) : index
    const type = contentTypes[extname(path)]
    if (!type || !path.startsWith(root + sep)) throw Error()
    const bytes = readFileSync(path)
    res.writeHead(200, {'Content-Type': type}).end(bytes)
  } catch {
    res.writeHead(404).end()
  }
}

async function check(browser, url, mobile, wechat=false) {
  const context = await browser.newContext({
    viewport: mobile ? {width:375,height:812} : {width:1366,height:820},
    userAgent: mobile ? 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'+(wechat?' MicroMessenger/8.0':'') : undefined,
    isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce', serviceWorkers:'block',
  })
  const failures = []
  let loading = true
  try {
    // Only static GETs are expected, and only while loading the app.
    await context.route('**/*', route => {
      const req = route.request()
      if (/^(blob|data):/.test(req.url())) return route.continue()
      if (loading && req.method() === 'GET' && req.url().startsWith(url) &&
          !new URL(req.url()).search && ['document','script','stylesheet','image','font'].includes(req.resourceType())) {
        return route.continue()
      }
      failures.push('Unexpected ' + req.method() + ' ' + req.resourceType())
      return route.abort()
    })
    if (context.routeWebSocket) await context.routeWebSocket('**/*', socket => {
      failures.push('Unexpected WebSocket')
      socket.close()
    })
    const page = await context.newPage()
    await page.addInitScript(() => {
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
        writeText:async value=>{window.copied=value},
      }})
      Object.defineProperty(navigator,'share',{value:async options=>{window.shared=options}})
    })
    page.setDefaultTimeout(8000)
    page.on('pageerror', error => failures.push(error.message))
    const click = name => page.getByRole('button',{name,exact:true}).click()
    const field = page.locator('#talk')
    async function deniedCopy(name,expected) {
      await page.evaluate(()=>{
        window.originalWrite=navigator.clipboard.writeText
        navigator.clipboard.writeText=async()=>{throw new DOMException('denied','NotAllowedError')}
      })
      await click(name)
      const selected=await page.locator('dialog .copy-field').evaluate(el=>[document.activeElement===el,el.value.slice(el.selectionStart,el.selectionEnd)])
      assert.deepEqual(selected,[true,expected])
      await page.evaluate(()=>{navigator.clipboard.writeText=window.originalWrite})
    }
    const start = async () => {
      await click('生成心动曲线')
      await page.locator('.moods').waitFor()
      await checkState()
    }
    const clear = async () => {
      await click('清空退出')
      assert.equal(await field.inputValue(), '')
      assert.equal(await page.locator('.report').count(), 0)
      await checkState()
    }
    async function checkState() {
      assert.equal(await page.getByRole('button',{name:/精读|付费|解锁/}).count(), 0)
      assert.equal(await page.getByRole('link',{name:/精读|付费|解锁/}).count(), 0)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      assert.deepEqual(await page.evaluate(async () => [
        localStorage.length, sessionStorage.length, (await indexedDB.databases()).length,
        (await caches.keys()).length,
      ]), [0,0,0,0])
      assert.deepEqual(await context.cookies(), [])
      assert.deepEqual(failures, [])
    }
    async function load() {
      loading = true
      await page.goto(url)
      await field.waitFor()
      loading = false
      assert.equal(await field.inputValue(), '')
      await checkState()
    }
    async function upload(name, text) {
      await page.locator('input[type=file]').setInputFiles({
        name, mimeType:'text/plain', buffer:Buffer.from(text),
      })
      await page.waitForFunction(value => document.querySelector('#talk')?.value === value, text)
    }

    await load()
    await require('./clipboard.cjs')(page,mobile)
    if (!mobile) await require('./charts.cjs')(page)
    await click('试试示例')
    await page.locator('blockquote').waitFor()
    await checkState()
    await clear()

    await page.evaluate(() => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain',
        '青梅\n2026年6月1日 9:15\n早安\n\n饭团\n2026年6月1日 9:15\n[动画表情] 早\n\n青梅\n2026年6月1日 9:16\n[图片] 测试.jpg')
      document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}))
    })
    await start()
    await page.locator('.details > button').click()
    const rows = page.locator('.msg')
    assert.equal(await rows.count(), 3)
    assert.match(await rows.nth(1).innerText(), /09:15\s*饭团\s*\[动画表情\] 早/)
    assert.match(await rows.last().innerText(), /09:16\s*青梅\s*\[图片\] 测试.jpg/)
    await page.evaluate(()=>history.replaceState(null,'',location.pathname+'?from=trial#private'))
    await click('邀请朋友')
    await click('复制体验链接')
    assert.equal(await page.evaluate(()=>window.copied),url)
    assert.equal(await page.evaluate(()=>window.shared),undefined)
    await deniedCopy('复制体验链接',url)
    await click('系统分享链接')
    assert.deepEqual(await page.evaluate(()=>window.shared),{url})
    await click('关闭')
    await click('给点反馈')
    await click('挺有趣')
    await click('分享卡片')
    await click('复制反馈')
    assert.equal(await page.evaluate(()=>window.copied),'心动曲线体验反馈 · 挺有趣 · 希望改进分享卡片')
    await deniedCopy('复制反馈','心动曲线体验反馈 · 挺有趣 · 希望改进分享卡片')
    await click('关闭')
    await checkState()
    if (wechat) {
      await click('保存心动卡片')
      assert.ok(await page.locator('.card-preview').evaluate(async el=>{await el.decode();return el.naturalWidth>300 && el.naturalHeight>300}))
      await click('关闭')
    } else {
      const [download] = await Promise.all([page.waitForEvent('download'), click('保存心动卡片')])
      assert.match(download.suggestedFilename(), /\.png$/i)
      const chunks = []
      for await (const chunk of await download.createReadStream()) chunks.push(chunk)
      const png = Buffer.concat(chunks)
      assert.equal(png.subarray(0,8).toString('hex'), '89504e470d0a1a0a')
      assert.ok(png.length > 1024 && png.readUInt32BE(16) > 300 && png.readUInt32BE(20) > 300)
    }
    await clear()

    await upload('first.txt','甲：旧文件内容')
    await upload('second.txt','小鱼：你真好\n星星：哈哈哈')
    await start()
    await page.locator('.details > button').click()
    assert.equal(await rows.count(), 2)
    assert.match(await rows.first().innerText(), /小鱼\s*你真好/)
    assert.doesNotMatch(await page.locator('body').innerText(), /旧文件内容|first\.txt/)
    await load() // Reopen without first clicking clear.
    assert.deepEqual(failures, [])
    console.log('PASS public ' + (wechat ? 'WeChat UA' : mobile ? 'Android UA' : 'desktop') + ': demo, paste, PNG, replace, reset, privacy')
  } finally {
    await context.close()
  }
}

async function main() {
  const server = createServer(staticPage).listen(0, '127.0.0.1')
  await once(server,'listening')
  let browser
  try {
    const url = 'http://127.0.0.1:' + server.address().port + prefix
    browser = await chromium.launch({channel:'chrome',headless:true})
    await check(browser,url,true,true)
    for (const mobile of [true,false]) await check(browser,url,mobile)
  } finally {
    server.close()
    await browser?.close()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
