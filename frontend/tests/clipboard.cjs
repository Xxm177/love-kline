const assert=require('node:assert/strict')

module.exports=async function checkClipboard(page, mobile=false) {
  const field=page.locator('#talk')
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const paste=async(payload)=>{
    await field.evaluate((box,{plain,html,image})=>{
      const data=new DataTransfer()
      if(plain)data.setData('text/plain',plain)
      if(html)data.setData('text/html',html)
      if(image)data.items.add(new File(['fake'],'example.png',{type:'image/png'}))
      box.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
    },payload)
  }
  await page.evaluate(()=>{
    window.originalRead=navigator.clipboard.readText
    window.originalRichRead=navigator.clipboard.read
    navigator.clipboard.readText=async()=>' '
    navigator.clipboard.read=async()=>[{
      types:['text/plain','text/html'],
      getType:async type=>new Blob([type==='text/plain'?' ':'<div>甲</div><div>2026年6月1日 9:15</div><div>你好</div>'])
    }]
  })
  await click('一键粘贴')
  const first='甲\n2026年6月1日 9:15\n你好'
  const second='乙\n2026年6月1日 9:16\n再见'
  await page.waitForFunction(text=>document.querySelector('#talk').value===text,first)
  await paste({plain:second})
  assert.equal(await field.inputValue(),first+'\n'+second)
  await field.evaluate(el=>el.setSelectionRange(el.value.length-2,el.value.length))
  await paste({plain:'晚安'})
  assert.equal(await field.inputValue(),first+'\n'+second.slice(0,-2)+'晚安')
  await click('生成心动曲线')
  await page.locator('.details > button').click()
  assert.equal(await page.locator('.msg').count(),2)
  await click('清空退出')
  await page.evaluate(()=>{
    navigator.clipboard.read=window.originalRichRead
    navigator.clipboard.readText=async()=>{throw new DOMException('permission denied','NotAllowedError')}
  })
  await click('一键粘贴')
  assert.equal(await field.evaluate(el=>document.activeElement===el&&!el.readOnly),true)
  assert.match(await page.locator('#input-state').innerText(),mobile?/长按/:/Ctrl/)
  await paste({plain:'加油\n我生气了',image:true})
  assert.equal(await field.inputValue(),'加油\n我生气了')
  await paste({image:true})
  assert.equal(await field.inputValue(),'加油\n我生气了')
  await page.evaluate(()=>{navigator.clipboard.readText=()=>new Promise(resolve=>{window.finishRead=resolve})})
  await click('继续粘贴')
  await paste({html:'<div>嗯</div><div>我爱你</div><script>window.wrong=true</script>'})
  await page.evaluate(()=>window.finishRead('不要重复添加'))
  assert.equal(await page.evaluate(()=>window.wrong),undefined)
  assert.equal(await field.inputValue(),'加油\n我生气了\n嗯\n我爱你')
  await click('生成心动曲线')
  await page.locator('.volume-bar').first().waitFor()
  const expected=['#ee5266','#19897d','#918a91','#ee5266']
  const colors=selector=>page.locator(selector).evaluateAll(elements=>elements.map(el=>el.getAttribute('fill')))
  assert.deepEqual(await colors('.volume-bar'),expected)
  await click('K 线')
  assert.deepEqual(await colors('.volume-bar'),expected)
  assert.deepEqual(await colors('.chart-area svg g[fill][stroke]'),expected)
  await click('清空退出')
  await page.evaluate(()=>{navigator.clipboard.readText=window.originalRead})
  console.log('PASS clipboard + candle colors:',mobile?'touch':'desktop')
}
