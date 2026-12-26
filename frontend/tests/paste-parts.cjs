// Run with node tests/paste-parts.cjs [path/to/index.html] after building.
// All data are synthetic. Never access the operating system clipboard.
const assert=require('node:assert/strict')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')

async function checkParts(page, mobile) {
  const field=page.locator('#talk')
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const waitFor=value=>page.waitForFunction(v=>document.querySelector('#talk').value===v,value)
  const full='Alex: Good morning\n小果：晚安\n[图片]\nBo: See you soon'
  const html='<p>Alex: Good morning</p><div>小果：晚安</div><div><img src="https://example.invalid/test.png"></div><p>Bo: See you soon</p>'
  const paste=(plain,rich='',item='',opaque=false)=>page.locator('#next-talk, #talk:visible').evaluate((input,args)=>{
    const {plain,rich,item,opaque}=args
    const data=new DataTransfer()
    data.setData('text/plain',item || plain)
    if (rich) data.setData('text/html',rich)
    if (!opaque) data.items.add(new File(['test'],'pic.png',{type:'image/png'}))
    if (item) Object.defineProperty(data,'getData',{value:type=>type==='text/plain'?plain:''})
    const event=new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true})
    if (input.dispatchEvent(event) && opaque) {
      const opts={bubbles:true,inputType:'insertFromPaste',data:'Alex: Good'}
      input.dispatchEvent(new InputEvent('beforeinput',opts))
      input.value=opts.data
      input.dispatchEvent(new InputEvent('input',opts))
    }
  },{plain,rich,item,opaque})
  assert.equal(await page.locator('#mobile-note').count(), Number(mobile))
  if (mobile) assert.match(await page.locator('#mobile-note').innerText(), /图片.+识别不全/)
  for (const incomplete of ['某人 [图片]', 'ABC： [图片] example.jpg','小果\n2026年6月1日 10:30\n[图片]','Alex: Good morning\nBo: See you soon','Alex: Good…See you soon']) {
    await paste(incomplete,html)
    assert.equal(await field.inputValue(),full)
    await click('清空')
  }
  const text='你好\n某人 2026年6月1日 10:23 [图片]'
  await paste(text)
  assert.equal(await field.inputValue(),text)
  await click('清空')
  await paste('Alex: Good','',full)
  await waitFor(full)
  await click('清空')
  await paste('','',full)
  await waitFor(full)
  await click('清空')
  await page.evaluate(text=>{
    navigator.clipboard.read=async()=>[{
      types:['image/png','text/plain'],
      getType:async()=>new Blob(['Alex: Good morning\nBo: See you soon']),
    }]
    navigator.clipboard.readText=async()=>text
  },full)
  await click('一键粘贴')
  await waitFor(full)
  await page.locator('input[type=file]').setInputFiles({name:'empty.txt',mimeType:'text/plain',buffer:Buffer.alloc(0)})
  await page.locator('#input-state').waitFor()
  assert.equal(await field.inputValue(),full)
  await click('清空')
  if (mobile) {
    await paste('','',full,true)
    await waitFor(full)
    await click('清空')
    const keyboard=async text=>page.locator('#next-talk, #talk:visible').evaluate((input,text)=>{
      const options={bubbles:true,inputType:'insertFromPaste',data:text}
      input.dispatchEvent(new InputEvent('beforeinput',options))
      input.value='Alex: Good'
      input.dispatchEvent(new InputEvent('input',{...options,data:input.value}))
    },text)
    await keyboard(full)
    assert.equal(await field.inputValue(),full)
    await click('手动粘贴下一段')
    await keyboard(full)
    assert.equal(await field.inputValue(),full+'\n'+full)
    await click('核对末尾')
    assert.ok(await field.evaluate(el=>el.selectionEnd===el.value.length))
    await click('清空')
  }
  await paste('Alex: [图片]')
  await page.waitForFunction(()=>document.querySelector('#input-state')?.textContent.includes('只收到了图片'))
  assert.equal(await field.inputValue(),'')
  console.log('PASS partial / mixed / opaque paste:', mobile?'WeChat UA':'desktop')
}
module.exports=checkParts

if (require.main===module) (async()=>{
  const {chromium}=require('playwright')
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try {
    const html=pathToFileURL(resolve(process.argv[2] || resolve(__dirname,'../dist-public/index.html'))).href
    for (const mobile of [true,false]) {
      const page=await browser.newPage({
        userAgent:mobile?'Mozilla/5.0 (Linux; Android 14) Mobile MicroMessenger/8.0':undefined,
        hasTouch:mobile,isMobile:mobile,viewport:{width:mobile?375:1366,height:820},
      })
      const external=[]
      await page.route(/^https?:/,route=>{external.push(route.request().resourceType());return route.abort()})
      await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{},configurable:true}))
      page.setDefaultTimeout(4000)
      await page.goto(html)
      await checkParts(page,mobile)
      assert.deepEqual(external,[])
      await page.close()
    }
  } finally { await browser.close() }
})().catch(error=>{console.error(error);process.exitCode=1})
