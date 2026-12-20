'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {session}=require('./screen.cjs')
const qa=path.resolve(__dirname,'../../outputs/studio-v1-qa')
fs.mkdirSync(qa,{recursive:true})
const status={scope:'isolated',started:new Date().toISOString()}
session(async({url,page,ctx,app,errors})=>{
 const other=await ctx.newPage()
 other.setDefaultTimeout(7500)
 other.on('pageerror',e=>errors.push(e.message))
 const pages=[page,other]
 const rid=app.input.create({workers:2,title:'隔离·同时编辑'})
 app.refresh()
 const get=()=>app.app.get(rid)
 await Promise.all(pages.map(async(p,i)=>{
   await p.goto(url+'/?run='+rid+'#flow')
   await p.click('button.step[data-v="day"]')
   await p.fill('[name="trial"]',i===0?'第一个试读结论':'另一个窗口保留的草稿')
   await p.fill('[name="scope"]','只读')
   await p.selectOption('[name="state"]','passed')
 }))
 const marker=Date.now()
 await page.click('#panel button[type=submit]')
 await other.waitForSelector('#newData')
 status.notificationMs=Date.now()-marker
 assert.equal(get().values.length,1)
 const v=get().values[0]
 assert.equal(v.values.trial,'第一个试读结论')
 const save=other.waitForResponse(r=>r.url().includes('/api/write?'))
 await other.click('#panel button[type=submit]')
 assert.equal((await save).status(),409)
 await other.waitForFunction(()=>document.getElementById('formerr')?.textContent.includes('核对'))
 assert.equal(await other.inputValue('[name=trial]'),'另一个窗口保留的草稿')
 assert.equal(get().values[0].seq,v.seq)
 status.overwriteBlocked=true
 await other.click('#panel [data-act=close]')
 await other.click('#over [data-act=discard]')
 await other.click('button.step[data-v="day"]')
 assert.equal(await other.inputValue('[name=trial]'),'第一个试读结论')
 await other.fill('[name=trial]','复核完合并的试读结论')
 await other.click('#panel button[type=submit]')
 await other.waitForSelector('#panel[open]',{state:'hidden'})
 const cur=get().values[0]
 assert.ok(cur.seq>v.seq)
 assert.equal(get().timeline.find(t=>t.seq===cur.seq).parent,v.seq)
 await page.click('#rail [href="#log"]')
 await page.waitForSelector('[data-act=event][data-v="'+cur.seq+'"]')
 await page.click('[data-act=event][data-v="'+cur.seq+'"]')
 await page.waitForSelector('.changes')
 const diff=await page.innerText('.changes')
 assert.ok(diff.includes('第一个试读结论')&&diff.includes('复核完合并的试读结论'))
 status.traceMatched=true
 await page.click('#panel [data-act=close]')
 await other.click('#rail [href="#log"]')
 await Promise.all(pages.map(async(p,i)=>{
  await p.click('[data-act=note]')
  await p.fill('[name=text]','第 '+i+' 条临时观察')
 }))
 await Promise.all(pages.map(p=>p.click('#panel button[type=submit]')))
 await Promise.all(pages.map(p=>p.waitForFunction(()=>[0,1].every(i=>document.getElementById('main').innerText.includes('第 '+i+' 条临时观察')))))
 assert.equal(get().notes.length,2)
 status.independentNotes=2
 await other.close()
 status.ok=true
}).catch(e=>{console.error(e);status.ok=false;status.err=String(e);process.exitCode=1}).finally(()=>{
 status.end=new Date().toISOString()
 fs.writeFileSync(path.join(qa,'parallel.json'),JSON.stringify(status,null,2))
 console.log(status)
})

