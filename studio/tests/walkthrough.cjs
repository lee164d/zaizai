'use strict'
// Complete a fictional single-candidate day in a disposable database via normal browser inputs.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const {session}=require('./screen.cjs')
const {stages}=require('../flow/index.cjs')
const {recordReports}=require('../bridge/record.cjs')
const root=path.resolve(__dirname,'../../outputs/studio-v1-qa')
fs.mkdirSync(root,{recursive:true})
const result={opened:new Date().toISOString(),mode:'isolated',steps:[]}
const link='https://example.invalid/only',other='https://example.invalid/independent'
const ex={
 day:{trial:'隔离测试',scope:'只读'},scan:{},opening:{},
 verify:{professional:'同长前五中位数',transfer:'排除粉丝效应',spread:'有独立改拍测试',feedback:'仅为隔离测试'},
 rank:{},kernel:{decision:'晋级设计',url:link,line:'翻掌落光'},
 design:{point:'光碰到手心',sketch:'翻手亮起',opening:'成立'},
 beat:{version:'样例原声 0 至 10 秒',mode:'乐句八拍',duration:10,cut:4.5,beats:'0.2s | 拟定 | 2/5 | 抬手\n4.5s | 拟定 | 5/5 | 翻掌',arc:'期待落光'},
 look:{states:'灰色到白色',decision:'内容优先'},
 demo:{method:'仅为本地测试',file:'草稿.mp4',comparison:'对照测试',anticipation:true,still:true,focus:true,decision:'通过'},
 frames:{proxy: '白模.mp4', shots: '0 | 首帧.png\n4.4 | 切前.png\n4.6 | 切后.png\n9.95 | 尾帧.png', matched: true, prompt: '视频仅管动作与机位，成图按时码决定全部外观', file:'关键帧.jpg',continuity:'手臂衔接',opening:'成立',decision:'通过'},
 generate:{prompt:'测试',usage:'模拟，本轮不产生外部消耗',file:'样片.mp4',continuity:'连续动作',decision:'通过'},
 edit:{duration:10,cut:4.5,timeline:'抬手亮起',file:'测试成片.mp4',matched:true,decision:'通过'},
 publish:{copy:'仅测试',approved:true,rights:true,ai:true,disclosure:true,url:'https://example.invalid/not-published',time:'2026-12-12T18:30:00+08:00',decision:'已发布'},
 review:{hours:24,cohort:'相同发布平台，相同片长、帖龄',retention:0,completion:42.5,saveRate:1.3,feedback:'测试',change:'测试',decision:'已对照'}
}
let point='setup'
session(async({app,url,page,outputs})=>{
 const rid=app.input.create({workers:1,title:'模拟验收 · 隔离',to:'2026-12-10T12:00:00+08:00'})
 const post={url:link,time:'2026-12-10T11:00:00+08:00',title:'仅隔离测试的作品'}
 const run=()=>app.app.get(rid)
 recordReports(path.join(outputs,rid),1,app.input.pool.accounts.map((a,i)=>({id:a.id,url:a.url,at:'2026-12-10T12:05:00+08:00',status:'已核',reason:'仅用于软件测试',boundary:{url:other,time:'2026-12-09T12:00:00+08:00'},posts:i===0?[post]:[]})))
 app.refresh()
 assert.equal(run().stats.checked,180)
 const act=async(k,v='')=>page.locator('button[data-act="'+k+'"]'+(v?'[data-v="'+v+'"]':'')+':visible').first().click()
 const nav=k=>page.locator('#rail .navitems a[href="#'+k+'"]').click()
 const fill=async(o)=>{
   for(const [k,v] of Object.entries(o)){
    const elem=page.locator('#editor [name="'+k+'"]')
    const kind=await elem.evaluate(el=>el.type)
    if(kind==='checkbox')await elem.setChecked(v)
    else if(kind==='select-one')await elem.selectOption(String(v))
    else await elem.fill(String(v))
   }
 }
 const submit=async()=>{
    const before=run().revision
    await page.click('#panel button[type=submit]')
    await page.waitForSelector('#panel[open]',{state:'hidden',timeout:4000}).catch(async e=>{console.error(await page.innerText('#formerr'));throw e})
    await page.waitForFunction(async old=>(await import('/base.js')).state.run.revision>old,before).catch(async e=>{if(run().revision===before)throw e})
 }
 await page.goto(url+'/?run='+rid+'#works')
 await page.waitForSelector('main [data-act=post]')
 point='review of first post'
 await act('post')
 await act('assess')
 await fill({visual:'抬手',sound:'重音',judgement:'成立',grade:'S',work:link,frame:'4.5 秒',baseline:'高于前五',structure:'翻转',gain:'暖光',reason:'预期兑现',rgap:'待追踪',verifiedLikes:1050,femaleOriginal:true,marketEvidence:'独立改拍',feedback:'评论指向转手',remake:other,m0:4,m1:5,m2:5,m3:5,m4:4})
 await submit()
 assert.equal(run().rankings.综合.length,1)
 for(const s of stages){
   point=s.id
   if(s.id==='kernel'){
      await nav('ranking')
      await act('kernel')
      await fill({line:'翻掌落光',q0:'yes',q1:'yes',q2:'yes',q3:'yes',reason:'同位，单点，易读，仅测试',priority:1})
      await submit()
      assert.deepEqual(run().branches,[link])
   }
   await nav('flow')
   await act('step',s.id)
   await fill({...ex[s.id],state:'passed'})
   await submit()
   const r=run(), f=r.flows[r.branches[0]||'']
   assert.equal(f.find(x=>x.id===s.id).state,'passed')
   result.steps.push(s.id)
 }
 const finished=run()
 assert.equal(finished.flows[link].filter(x=>x.state==='passed').length,15)
 point='version history'
 await act('step','design')
 await fill({point:'只照亮掌心',state:'passed'})
 await submit()
 const edited=run()
 assert.equal(edited.flows[link].filter(x=>x.old).length,8)
 await nav('log')
 await act('event')
 await page.waitForSelector('.changes')
 assert.ok((await page.innerText('.changes')).includes('只照亮掌心'))
 await act('close')
 await nav('flow')
 assert.equal(run().values.find(x=>x.id==='review').values.retention,0)
 result.evidence={manualActions:18,archivedVersions:run().timeline.length,downstreamForRecheck:8,retentionZeroPreserved:true}
 result.status='passed'
}).catch(e=>{console.error('failure at',point,e);result.status='failed';result.error=String(e);process.exitCode=1}).finally(()=>{result.ended=new Date().toISOString();fs.writeFileSync(path.join(root,'walkthrough.json'),JSON.stringify(result,null,2));console.log(result.steps)})

