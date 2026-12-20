'use strict'
// Headless, local and isolated. Every sample opens a new browser and a disposable V1 database.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {setTimeout:wait}=require('node:timers/promises')
const {session}=require('./screen.cjs')
const {recordAgent}=require('../bridge/record.cjs')
const deadline=Date.parse(process.argv[2]||'')||Date.now()
const host=path.resolve(__dirname,'../../outputs/studio-v1-qa')
fs.mkdirSync(host,{recursive:true})
const ledger=path.join(host,deadline>Date.now()?'monitor-'+Date.now()+'.jsonl':'check-ui.jsonl')
const sizes=[1440,390,1024,760,1280,360,900,320,1600,430,1170,820]
const pages=['home','accounts','works','ranking','flow','library','agents','log']
async function observe(num){
 const stats={at:new Date().toISOString(),sample:num,width:sizes[num%sizes.length],overflows:[],screens:0}
 const start=Date.now()
 try{await session(async({page,url,outputs})=>{
    const nav=key=>page.locator('#rail a[href="#'+key+'"]').last().click()
    const click=action=>page.locator('button[data-act="'+action+'"]:visible').first().click()
    const js=fn=>page.evaluate(fn)
    await page.setViewportSize({width:stats.width,height:stats.width>680?890:820})
    for(const key of pages){
       await nav(key)
       const m=await js(()=>({gap:document.documentElement.scrollWidth-innerWidth,section:document.querySelector('main h1')?.textContent}))
       if(m.gap>1)stats.overflows.push([key,m.gap])
       assert.ok(m.section,'Missing title for '+key)
       stats.screens++
    }
    await nav('home')
    await click('new')
    await page.fill('[name=title]','隔离验证 '+num)
    await page.fill('[name=workers]','3')
    await page.locator('dialog[open] button[type=submit]').click()
    await page.waitForFunction(()=>location.search.includes('run=search-v1-'),null,{timeout:6000})
    await page.locator('#running').getByText('0',{exact:true}).count()
    const id=new URL(page.url()).searchParams.get('run')
    const source=path.resolve(outputs,id)
    assert.ok(source.startsWith(path.resolve(outputs)+path.sep))
    const get=async()=>await (await fetch(url+'/api/data?id='+id)).json()
    const first=await get()
    assert.equal(first.run.stats.total,180)
    assert.equal(first.run.stats.posts,0)
    assert.equal(first.run.stats.workers,0)
    assert.equal(first.run.stats.groups,3)
    assert.equal(Date.parse(first.run.stop)-Date.parse(first.run.start),86400000)
    assert.deepEqual(first.run.stats.markets.map(a=>a.total),[60,60,60])
    assert.equal(first.run.flows[''].length,15)
    const t=Date.now()
    recordAgent(source,2,'/root/initial','start_failed','隔离测试首次失败')
    recordAgent(source,2,'/root/retry','running','隔离测试回报')
    await page.waitForFunction(()=>document.getElementById('running')?.textContent==='1',null,{timeout:8500})
    stats.deliveryMs=Date.now()-t
    recordAgent(source,2,'/root/retry','interrupted','隔离测试中断')
    await page.waitForFunction(()=>document.getElementById('running')?.textContent==='0',null,{timeout:8500})
    recordAgent(source,2,'/root/second','completed','隔离测试替换')
    await nav('agents')
    await page.waitForFunction(()=>document.querySelector('main')?.innerText.includes('/root/second'),null,{timeout:8500})
    const f=(await get()).run
    assert.equal(f.stats.workers,2)
    assert.equal(f.stats.failedStarts,1)
    assert.equal(f.stats.running,0)
    assert.equal(f.dispatch.length,4)
    await nav('log')
    await page.reload()
    await page.waitForSelector('main h1')
    assert.equal(new URL(page.url()).searchParams.get('run'),id)
    stats.ok=true
 })}catch(e){stats.ok=false;stats.error=String(e.stack||e).slice(0,1050)}
 stats.elapsedMs=Date.now()-start
 fs.appendFileSync(ledger,JSON.stringify(stats)+'\n')
 return stats
}
;(async()=>{
 const info={file:ledger,started:new Date().toISOString(),until:new Date(deadline).toISOString(),samples:0,errors:0,overflows:0}
 console.log(info)
 do{
    let sample=await observe(info.samples++)
    if(!sample.ok){info.errors++;console.log(sample)}
    if(sample.overflows.length)info.overflows+=sample.overflows.length
    if(info.samples===1)console.log('first',sample)
    if(Date.now()<deadline)await wait(Math.min(600000,deadline-Date.now()))
 }while(Date.now()<deadline)
 console.log({...info,ended:new Date().toISOString()})
 if(info.errors)process.exitCode=1
})().catch(e=>{console.error(e);process.exitCode=1})

