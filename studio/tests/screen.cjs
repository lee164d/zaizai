'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {start}=require('../server.cjs')
function driver(){
  try{return require('playwright')}catch{return require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
}
async function session(job){
 const temp=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'zz-ui-'))
 const dir=path.join(temp.path,'store'),outputs=path.join(temp.path,'outputs')
 const app=start({dir,outputs,port:0,interval:700,backups:path.join(temp.path,'copies')})
 let browser
 try{
  const url=await app.ready
  const chrome=process.env.ZAIZAI_TEST_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe'
  browser=await driver().chromium.launch({headless:true,...(fs.existsSync(chrome)?{executablePath:chrome}:{})})
  const ctx=await browser.newContext({viewport:{width:1440,height:990},locale:'zh-CN',timezoneId:'Asia/Shanghai',reducedMotion:'reduce'})
  await ctx.route('**/*',route=>route.request().url().startsWith(url+'/')?route.continue():route.abort())
  const page=await ctx.newPage(),errors=[]
  page.setDefaultTimeout(5500)
  page.on('pageerror',e=>{console.error('page error',e);errors.push(e.message)})
  page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,230))})
  await page.goto(url)
  await page.waitForSelector('.hero').catch(async e=>{console.log((await page.locator('body').innerText()).slice(0,330));throw e})
  await page.evaluate(()=>document.fonts.ready)
  await job({url,page,ctx,app,errors,outputs})
  if(errors.length)throw Error(errors.join(' '))
 }finally{await browser?.close();app.stop();temp.remove()}
}
module.exports={session}
if(require.main===module)session(async({page})=>{
  const out=path.resolve(__dirname,'../../outputs/studio-v1-qa')
  fs.mkdirSync(out,{recursive:true})
  const views=process.argv.slice(2)
  for(const target of views.length?views:['home-1440','home-390','accounts-1440','works-1440']){
    const [name,size='1440',dark]=target.split('-')
    await page.setViewportSize({width:+size,height:+size<=555?844:990})
    if(name==='home'||!['acct','form','score','blind','new','event'].includes(name)){
      await page.locator('#rail a[href="#'+name+'"]').last().click()
    }else{
      const parent={acct:'accounts',form:'flow',score:'works',blind:'works',new:'home',event:'log'}[name]
      await page.locator('#rail a[href="#'+parent+'"]').last().click()
      const act={acct:'account',form:'step',score:'post',blind:'blind',new:'new',event:'event'}[name]
      await page.locator('button[data-act="'+act+'"]').first().click()
      if(name==='score')await page.locator('#panel button[data-act="assess"]').click()
      await page.waitForSelector('#panel[open]')
    }
    if(dark)await page.locator('[data-act=theme]').click()
    await page.waitForTimeout(150)
    const metrics=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,document.querySelector('.mi').offsetWidth,document.fonts.check('22px "M Symbols"')])
    console.log(target,metrics)
    await page.screenshot({path:path.join(out,target+'.png')})
    if(dark)await page.locator('[data-act=theme]').click()
    if(await page.locator('dialog[open]').count())await page.locator('#panel [data-act=close]').first().click()
  }
}).catch(e=>{console.error(e);process.exitCode=1})

