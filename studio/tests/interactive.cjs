'use strict'
const {session}=require('./screen.cjs')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'../../outputs/studio-v1-qa')
fs.mkdirSync(root,{recursive:true})
const report={}
function wav(){
 const rate=22050,secs=8,n=rate*secs
 const b=Buffer.alloc(44+n*2)
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16)
 b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28)
 b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40)
 for(let i=0;i<n;i++){
   const t=i/rate
   const a=Math.sin(t*2*Math.PI*200)*10000*Math.exp(-(t%.5)*7)
   b.writeInt16LE(Math.round(a),44+i*2)
 }
 return {name:'八秒脉冲-隔离测试.wav',mimeType:'audio/wav',buffer:b}
}
session(async({page,url})=>{
 const sel=s=>page.locator(s).first()
 const go=k=>sel('#rail .navitems a[href="#'+k+'"]').click()
 const act=(a,v)=>sel('button[data-act="'+a+'"]'+(v?'[data-v="'+v+'"]':'')+':visible').click()
 const close=()=>sel('#panel [data-act=close]').click()
 const fill=(k,v)=>page.fill('#editor [name="'+k+'"]',v)
 const submit=async()=>{await page.click('#panel button[type=submit]');await page.waitForSelector('#panel[open]',{state:'hidden'}).catch(async e=>{console.log('save',await sel('#formerr').innerText());throw e})}
 const snap=name=>page.screenshot({path:path.join(root,name+'.png')})
 const run=async()=>{let res=await fetch(url+'/api/data?id=v1-20261219');return (await res.json()).run}
 const initial=await run()
 assert.equal(initial.stats.frames,7)
 await go('flow')
 const list=await page.locator('button.step').evaluateAll(n=>n.map(x=>x.dataset.v))
 assert.equal(list.length,15)
 for(const k of list){
    await act('step',k);await page.waitForSelector('dialog[open] #editor')
    assert.ok(await sel('#modal-title').innerText())
    await close()
 }
 report.steps=list
 await act('step','beat')
 await fill('duration','8')
 await page.selectOption('[name=mode]','乐句八拍')
 await page.setInputFiles('[data-inline=file]',wav())
 await page.waitForFunction(()=>document.querySelector('#beatPlayer audio')?.duration===8)
 await act('score-audio')
 await page.waitForFunction(()=>document.querySelector('#beatInfo')?.textContent.includes('解码'))
 for(const [i,level] of [1,2,3,5,3,2].entries()){
    await sel('#position').evaluate((x,i)=>{x.value=String(i*1.25);x.dispatchEvent(new Event('input',{bubbles:true}))},i)
    await page.selectOption('#tension',level+'/5')
    await page.fill('#actionText','定位测试 '+i)
    await act('score-add')
    if(i===3)await act('score-cut')
 }
 await sel('#beatbox').scrollIntoViewIfNeeded()
 await snap('isolated-wave')
 assert.equal(await page.locator('#score circle').count(),6)
 const down=page.waitForEvent('download')
 await act('score-export')
 const download=await down, file=await download.path()
 assert.match(fs.readFileSync(file,'utf8'),/3\.75s/)
 const text=await page.inputValue('[name=beats]')
 assert.equal(text.split('\n').length,6)
 assert.equal(await page.inputValue('[name=cut]'),'3.75')
 await submit()
 const after=await run()
 assert.equal(after.attachments.length,1)
 assert.equal(after.values.find(s=>s.id==='beat').values.beats,text)
 report.wave='DECODED, 6 markers, SVG, persisted'
 await act('step','beat')
 assert.equal(await page.locator('#score circle').count(),6)
 await close()
 await go('works')
 await act('blind')
 await fill('f0','待核')
 await submit()
 assert.equal((await run()).stats.frames,7)
 await go('log')
 await act('note')
 await fill('text','<b>isolated</b> 检查并行记录')
 await submit()
 await page.waitForFunction(()=>document.getElementById('main').innerText.includes('<b>isolated</b>'),null,{timeout:5000})
 await act('event')
 await page.waitForFunction(()=>document.getElementById('panel').innerText.includes('<b>isolated</b>'),null,{timeout:5000})
 await close()
 await act('note')
 await fill('text','未保存草稿')
 await close()
 await page.waitForSelector('#over[open]')
 await act('stay')
 assert.equal(await page.inputValue('[name=text]'),'未保存草稿')
 await close();await act('discard')
 await page.waitForSelector('#panel[open]',{state:'hidden'})
 report.forms='stage, blind, note, event, discard'
 await go('home')
 await page.keyboard.press('Control+k')
 await page.fill('#find','FIFTY')
 await page.waitForSelector('#findResults [data-act=account]')
 await page.locator('#findResults [data-act=account]').first().click()
 await page.waitForSelector('#panel .detailshead')
 assert.ok((await page.innerText('#panel')).includes('入选原帖'))
 await close()
 report.search='FIFTY'
 console.log(report)
}).catch(e=>{console.error(e,report);process.exitCode=1})

