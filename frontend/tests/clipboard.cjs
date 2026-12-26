const assert=require('node:assert/strict')

module.exports=async function checkClipboard(page, mobile=false) {
  const field=page.locator('#talk')
  const click=name=>page.getByRole('button',{name,exact:true})[mobile?'tap':'click']()
  const paste=async(payload)=>{
    await page.locator('#next-talk, #talk:visible').evaluate((box,{plain,html,image,file})=>{
      const data=new DataTransfer()
      if(plain)data.setData('text/plain',plain)
      if(html)data.setData('text/html',html)
      if(image)data.items.add(new File(['fake'],'example.png',{type:'image/png'}))
      if(file)data.items.add(new File([file],'conversation.txt',{type:'text/plain'}))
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
  await paste({plain:'Alex: [图片] pic.jpg',html:'<p>Kate: Good night!</p><p>Alex: <img></p><p>Alex: Love you!</p>',image:true})
  assert.equal(await field.inputValue(),'Kate: Good night!\nAlex: [图片]\nAlex: Love you!')
  await click('清空')
  await field.evaluate(el=>{
    const data=new DataTransfer()
    data.items.add(new File(['fake'],'preview.png',{type:'image/png'}))
    data.items.add('Alex: I love you\nSam: Good night!','text/plain')
    Object.defineProperty(data,'getData',{value:()=>''})
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
  })
  await page.waitForFunction(()=>document.querySelector('#talk').value==='Alex: I love you\nSam: Good night!')
  await click('清空')
  // The clipboard may offer a filename in plain text but the full thread in HTML.
  const html='<div>Alex: I miss you</div><div><img src="https://example.invalid/image.jpg"></div><div>果冻：我也是</div>'
  const mixed='Alex: I miss you\n[图片]\n果冻：我也是'
  await paste({plain:'[图片] 微信图片_001.jpg',html,image:true})
  assert.equal(await field.inputValue(),mixed)
  await click('生成心动曲线')
  await page.locator('.details > button').click()
  assert.equal(await page.locator('.msg').count(),3)
  assert.match(await page.locator('.msg').first().innerText(),/I miss you/)
  assert.match(await page.locator('.msg').last().innerText(),/我也是/)
  await click('清空退出')
  await page.evaluate(html=>{
    navigator.clipboard.readText=async()=>'[图片]'
    navigator.clipboard.read=async()=>[{
      types:['image/png','text/plain','text/html'],
      getType:async type=>new Blob([type==='text/html'?html:'[图片]'])
    }]
  },html)
  await click('一键粘贴')
  await page.waitForFunction(s=>document.querySelector('#talk').value===s,mixed)
  await click('清空')
  // Synthetic nested forwards, each with the same outer forwarding time.
  const thread=Array.from({length:48},(_,i)=>{
    const author=i%2?'Lin':'可乐'
    const words=i%3===0?'[图片] 2025-07-06_092200.jpg':i%3===1?'I miss you!':'晚安'
    return '转发人\n2025年7月6日 21:31\n'+author+' 2025年7月6日 18:'+String(i).padStart(2,'0')+' '+words
  }).join('\n\n')
  await paste({plain:thread,image:true})
  await click('生成心动曲线')
  await page.locator('.details > button').click()
  const rows=page.locator('.msg')
  assert.equal(await rows.count(),48)
  assert.match(await rows.nth(1).innerText(),/18:01\s*Lin\s*I miss you!/)
  assert.match(await rows.last().innerText(),/18:47\s*Lin\s*晚安/)
  assert.doesNotMatch(await page.locator('.details').innerText(),/转发人|21:31/)
  await click('清空退出')
  await page.evaluate(()=>{
    navigator.clipboard.read=window.originalRichRead
    navigator.clipboard.readText=async()=>{throw new DOMException('permission denied','NotAllowedError')}
  })
  await click('一键粘贴')
  assert.equal(await field.evaluate(el=>!el.readOnly),true)
  if (!mobile) assert.equal(await field.evaluate(el=>document.activeElement===el),true)
  assert.match(await page.locator('#input-state').innerText(),mobile?/长按/:/Ctrl/)
  if (mobile) {
    const hint=page.locator('#input-state')
    const wechat=await page.evaluate(()=>navigator.userAgent.includes('MicroMessenger'))
    assert.match(await hint.innerText(),wechat?/微信右上角/:/分段复制/)
    assert.ok((await hint.boundingBox()).y<(await field.boundingBox()).y)
    await click('手动粘贴')
    assert.equal(await field.evaluate(el=>document.activeElement===el),true)
  }
  await paste({plain:'加油\n我生气了',image:true})
  assert.equal(await field.inputValue(),'加油\n我生气了')
  await paste({image:true})
  assert.equal(await field.inputValue(),'加油\n我生气了')
  await page.evaluate(()=>{navigator.clipboard.readText=()=>new Promise(resolve=>{window.finishRead=resolve})})
  await click('继续粘贴')
  if (mobile) {
    assert.ok(await page.locator('#next-talk').isVisible())
    assert.equal(await page.locator('#next-talk').evaluate(el=>document.activeElement===el),false)
  }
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
  if (mobile) {
    const next=page.locator('#next-talk')
    const hint=page.locator('#input-state')
    const url=await page.evaluate(()=>location.origin+location.pathname)
    await page.evaluate(()=>{
      window.clipObject=navigator.clipboard
      Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true})
    })
    await click('一键粘贴')
    assert.match(await hint.innerText(),/剪贴板/)
    await click('手动粘贴')
    await paste({plain:url})
    assert.equal(await field.inputValue(),'')
    assert.match(await hint.innerText(),/体验链接/)
    await paste({plain:'甲：早…',html:'<p>甲：早安</p><p>乙：你好</p><script>window.wrong=true</script>'})
    const words='甲：早安\n乙：你好'
    assert.equal(await field.inputValue(),words)
    await click('手动粘贴下一段')
    await next.fill('尚未确认的内容')
    await click('取消')
    assert.equal(await field.inputValue(),words)
    await click('继续粘贴')
    assert.equal(await next.inputValue(),'')
    // WebView can deliver only the native input after an opaque paste event.
    await next.evaluate((el,words)=>{
      const handled=el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true}))
      if (handled) {
        el.value=words
        el.dispatchEvent(new InputEvent('input',{inputType:'insertFromPaste',bubbles:true}))
      }
    },words)
    assert.equal(await field.inputValue(),words+'\n'+words)
    await click('手动粘贴下一段')
    await next.fill('甲：从输入法粘贴')
    await click('添加到末尾')
    const saved=words+'\n'+words+'\n甲：从输入法粘贴'
    assert.equal(await field.inputValue(),saved)
    await click('继续粘贴')
    await paste({file:'乙：文本文件'})
    await page.waitForFunction(text=>document.querySelector('#talk').value===text,saved+'\n乙：文本文件')
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:window.clipObject,configurable:true}))
    await click('继续粘贴')
    await page.evaluate(()=>{window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));window.finishRead('晚到的内容')})
    await click('取消')
    assert.equal(await field.inputValue(),saved+'\n乙：文本文件')
    await page.evaluate(()=>{navigator.clipboard.readText=async()=>location.origin+location.pathname})
    await click('继续粘贴')
    assert.match(await hint.innerText(),/体验链接/)
    await click('取消')
    assert.equal(await field.inputValue(),saved+'\n乙：文本文件')
    await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false})))
    assert.equal(await field.inputValue(),'')
    await page.evaluate(()=>{
      navigator.clipboard.read=async()=>[{
        types:['text/plain','text/html'],
        getType:async type=>new Blob([type==='text/plain'?'甲：早':'<p>甲：早安</p><p>乙：你好</p>'])
      }]
    })
    await click('一键粘贴')
    await page.waitForFunction(text=>document.querySelector('#talk').value===text,words)
    await click('清空')
  }
  await page.evaluate(()=>{
    navigator.clipboard.readText=window.originalRead
    navigator.clipboard.read=window.originalRichRead
  })
  console.log('PASS clipboard + candle colors:',mobile?'touch':'desktop')
}
