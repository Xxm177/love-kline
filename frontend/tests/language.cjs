// Chrome smoke test for the portable HTML and the hosted single-file build.
const {chromium} = require('playwright')
const {pathToFileURL} = require('node:url')
const {resolve} = require('node:path')
const assert = require('node:assert/strict')
const url = process.argv[2] || pathToFileURL(resolve(__dirname, '../dist-public/index.html')).href
const offline = process.argv.includes('--offline')
const captures = process.env.CAPTURE_LANGUAGE
const sample = 'Rae: Good morning!\nMilo: [Image]\nRae: 早啊！\nMilo: I miss you'
async function check(browser, width) {
  const mobile = width < 780
  const page = await browser.newPage({
    viewport: {width,height:mobile ? 860 : 850}, hasTouch:mobile, isMobile:mobile,
    userAgent:mobile ? 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 MicroMessenger/8.0' : undefined,
    reducedMotion:'reduce'
  })
  try {
    page.setDefaultTimeout(6000)
    const failures = []
    const locator = name => page.locator(name)
    const click = name => page.getByRole('button',{name,exact:true}).click()
    const checkStar = async label => {
      const link = locator('a.github-star')
      assert.equal(await link.count(), label ? 1 : 0)
      if (!label) return
      assert.ok(await link.isVisible())
      assert.equal((await link.innerText()).trim(),label)
      assert.equal(await link.getAttribute('href'),'https://github.com/Xxm177/love-kline')
      assert.equal(await link.getAttribute('target'),'_blank')
      const rel = (await link.getAttribute('rel') || '').split(/\s+/)
      assert.ok(rel.includes('noopener') && rel.includes('noreferrer'))
    }
    page.on('pageerror',e=>failures.push(e.message))
    const response = await page.goto(url)
    if (/^https?:/.test(url)) assert.equal(response.status(),200)
    await locator('#talk').waitFor()
    page.on('request',r=>{ if(/^https?:/.test(r.url()))failures.push(r.method()+' '+r.resourceType()) })
    const layout = async label=>{
      const size = await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth])
      if (captures && [375,1366,320].includes(width)) await page.screenshot({path:resolve(captures,width+'-'+label+'.png')})
      assert.ok(size[0]<=width+1,width+' '+label+' overflow '+size)
    }
    await layout('zh')
    await checkStar()
    assert.equal(await locator('#mobile-note').count(),Number(mobile))
    if(mobile)assert.match(await locator('#mobile-note').innerText(),/图片.*识别不全/)
    await click('English')
    assert.equal(await locator('html').getAttribute('lang'),'en')
    if(mobile)assert.match(await locator('#mobile-note').innerText(),/photos/)
    await layout('en')
    await checkStar()
    await click('Help')
    await click('Got it')
    if(!offline){
      await click('Invite')
      assert.equal(await locator('.copy-field').inputValue(),await page.evaluate(()=>location.origin+location.pathname))
      await click('Close')
    }
    await locator('#talk').fill(sample)
    await click('中文')
    assert.equal(await locator('#talk').inputValue(),sample)
    await click('English')
    await page.locator('.actions .primary').click()
    await locator('.moods').waitFor()
    await checkStar('Star on GitHub')
    await locator('.details > button').click()
    assert.equal(await locator('.msg').count(),4)
    assert.match(await locator('.msg').nth(2).innerText(),/早啊/)
    await click('Edit chat')
    assert.equal(await locator('#talk').inputValue(),sample)
    await checkStar()
    await click('Clear')
    await click('Try a sample')
    await locator('.moods').waitFor()
    await checkStar('Star on GitHub')
    await layout('report')
    await click('Candles')
    await click('Zoom in')
    const range=()=>locator('.extent').innerText().then(s=>s.split(' / ')[0])
    const initial=await range()
    const q=await locator('blockquote').innerText()
    assert.match(q,/[A-Za-z]/)
    await click('中文')
    await checkStar('去 GitHub 点个 Star')
    assert.equal(await range(),initial)
    assert.equal(await locator('blockquote').innerText(),q)
    await click('English')
    await checkStar('Star on GitHub')
    assert.equal(await range(),initial)
    if(offline){
      await click('AI review')
      await click('Keep using local analysis')
    } else {
      await click('Feedback')
      await click('Fun')
      assert.match(await locator('.copy-field').inputValue(),/Fun/)
      await click('Close')
    }
    await click('Show all')
    assert.equal(await locator('.volume-bar').count(),10)
    await page.getByRole('button',{name:'Clear',exact:true}).first().click()
    await locator('#talk').waitFor()
    await checkStar()
    assert.deepEqual(failures,[])
    await page.reload()
    await page.getByRole('button',{name:'中文',exact:true}).waitFor()
    assert.equal(await locator('#talk').inputValue(),'')
    const prefs=await page.evaluate(()=>Object.entries(localStorage))
    assert.deepEqual(prefs,[['love-kline-language','en']])
    console.log('PASS bilingual UI',width,offline?'portable':'public')
  } finally { await page.close() }
}
;(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try {
    await Promise.all([1366,375,320,768].map(w=>check(browser,w)))
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
