'use strict'
const http=require('node:http'),path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto')
const {openStore,fail,now}=require('./store.cjs')
const {createInput,baseline,names,labels}=require('./input.cjs')
const {model,statusText,derivedFields}=require('./model.cjs')
const {stages}=require('./flow/index.cjs')
const {backup}=require('./operations/index.cjs')
const {location,rootId,validateFrozen,project,regular}=require('./operations/inspect.cjs')
const {evidence,rawSource,safe,streamFile,upload,download,exported}=require('./files.cjs')
const host='127.0.0.1', defaultPort=43180
async function parse(req){
 let n=0,chunks=[]
 for await(const b of req){n+=b.length;if(n>1024*1024)fail('文字记录太长，附件请单独导入。',413);chunks.push(b)}
 try{return JSON.parse(Buffer.concat(chunks))}catch{fail('无法读取这条记录。',400)}
}
function context(options){
 const base=location(options)
 if(base.root!==project){
   if(fs.existsSync(path.join(base.root,'manifest.sha256')))fail('请先将备份恢复到空目录，保留原始备份。')
   validateFrozen(base.root)
   regular(base.dir,'studio.sqlite')
   if(!fs.lstatSync(base.outputs,{throwIfNoEntry:false})?.isDirectory())fail('恢复目录缺少每日轮次目录。')
 }
 return base
}
function start(options={}){
 const base=context(options),{dir,outputs}=base,workspace=rootId(base)
 const source=evidence(base.root)
 const store=openStore(dir),input=createInput(store,outputs),app=model(store,input)
 const token=crypto.randomBytes(24).toString('hex'), started=now(),streams=new Set()
 let backing=false
 let lastRevision=-1,lastSignal=Date.now(),lastSweep='',lastError='',lastNotice='',closed=false
 function status(){return {service:'zaizai-studio-v1',rootId:workspace,started,now:now(),lastSweep,lastError,revision:store.revision(),issues:[...input.unstable].map(([k,m])=>k+' · '+m).concat(source.issues)}}
 function heartbeat(force=false){
   const rev=store.revision(),notice=lastError+JSON.stringify([...input.unstable])
   if(!force&&rev===lastRevision&&lastNotice===notice&&Date.now()-lastSignal<12000)return
   lastRevision=rev;lastSignal=Date.now();lastNotice=notice
   const msg='data: '+JSON.stringify(status())+'\n\n'
   for(const s of streams)if(!s.destroyed){if(s.writableLength>500000)s.destroy();else s.write(msg)}
 }
 function refresh(){
  if(closed)return
  try{input.sweep();lastSweep=now();lastError=''}catch(e){lastError='未能同步工作目录 · '+e.message}
  heartbeat()
 }
 const server=http.createServer(async(req,res)=>{
   const root='http://'+host+':'+server.address().port
   const json=(x,code=200)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(x))}
   try{
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    if(req.headers.host!==root.slice(7)||req.headers.origin&&req.headers.origin!==root)fail('仅支持本机后台访问。',403)
    const full=new URL(req.url,root),p=decodeURIComponent(full.pathname),q=full.searchParams,id=q.get('id')
    if(full.origin!==root)fail('地址不符',403)
    if(req.method==='POST'){
      if(req.headers['x-studio-token']!==token||req.headers.origin!==root)fail('会话已更新，请刷新后重试。',403)
      if(p==='/api/upload'){const data=await upload(req,id,app,store,q);heartbeat();return json(data,201)}
      if(!/^application\/json\b/i.test(req.headers['content-type']||''))fail('需要 JSON 格式。',415)
      const body=await parse(req)
      if(!body||typeof body!=='object'||Array.isArray(body))fail('请提交对象。')
      if(p==='/api/backup'){
        if(backing)fail('备份正在进行。',409)
        backing=true
        try{
          const target=options.backups?path.join(options.backups,crypto.randomUUID()):undefined
          const summary=await backup(target,base)
          return json(summary,201)
        }finally{backing=false}
      }
      if(p==='/api/new'){const rid=input.create(body);heartbeat();return json({id:rid,directory:path.resolve(outputs,rid)},201)}
      if(p==='/api/write'){
        input.sweep()
        const seq=app.save(id,body);heartbeat();return json({seq},201)
      }
      if(p==='/api/refresh'){input.sweep(true);lastSweep=now();heartbeat(true);return json(status())}
      fail('未提供该操作。',404)
    }
    if(!['GET','HEAD'].includes(req.method))fail('未提供该操作。',405)
    if(p==='/api/health')return json(status())
    if(p==='/api/stream'){
      res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Connection':'keep-alive','Cache-Control':'no-cache, no-transform'})
      res.write('retry: 2500\ndata: '+JSON.stringify(status())+'\n\n')
      streams.add(res);res.on('close',()=>streams.delete(res));return
    }
    if(p==='/api/setup')return json({token,baseline,stages,derivedFields,pool:input.pool,images:source.items,statusText,names,labels,health:status()})
    if(p==='/api/data'){
      const runs=store.runs(),run=app.get(id||runs[0].id)
      return json({health:status(),runs,run})
    }
    if(p==='/api/event'){const e=store.event(id,Number(q.get('seq')));if(!e)fail('没有找到记录。',404);return json(e)}
    if(p==='/api/raw'){
      const name=q.get('path')
      return streamFile(req,res,rawSource(name,base,store),{type:'text/plain; charset=utf-8'})
    }
    if(p==='/api/frame'){
     const asset=source.files.get(q.get('file'))
     if(!asset)fail('没有找到这一帧。',404)
     res.writeHead(200,{'Content-Type':asset.type,'Content-Length':asset.bytes.length,'Cache-Control':'private, max-age=3600'});return res.end(asset.bytes)
    }
    if(p==='/api/file')return download(store,id,q.get('file'),req,res,q)
    if(p==='/api/daily'){
      const run=app.get(id)
      if(q.get('download')==='1')res.setHeader('Content-Disposition','attachment; filename="'+run.id+'-daily-'+run.revision+'.html"')
      res.setHeader('Content-Security-Policy',"default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
      res.setHeader('Content-Type','text/html; charset=utf-8')
      return res.end(require('./daily.cjs').daily(run,input.pool,source))
    }
    if(p==='/api/export'){
      const fmt=q.get('format'),body=exported(store,app.get(id),fmt,input.pool),ext=fmt==='json'?'json':'csv'
      res.setHeader('Content-Disposition','attachment; filename="'+id+'-'+fmt+'.'+ext+'"')
      res.setHeader('Content-Type',(fmt==='json'?'application/json':'text/csv')+'; charset=utf-8')
      return res.end(body)
    }
    const name=p==='/'?'index.html':p.slice(1)
    if(!/^[a-zA-Z0-9_/-]+\.(?:css|js|html|svg|ttf|txt|png)$/.test(name))fail('找不到页面。',404)
    return streamFile(req,res,safe(path.join(__dirname,'public'),name),{static:true})
   }catch(e){
    if(res.headersSent)return res.destroy()
    if(!e.codeNumber&&!e.message.match(/[\u4e00-\u9fff]/))console.error(e)
    const code=e.codeNumber||(e.message.match(/[\u4e00-\u9fff]/)?422:500)
    return json({error:code===500?'操作失败，请检查服务日志与存储空间。':e.message},code)
   }
 })
 server.requestTimeout=10*60*1000
 const timer=setInterval(refresh,options.interval||3000)
 refresh()
 const stop=()=>{if(closed)return;closed=true;clearInterval(timer);for(const s of streams)s.end();server.close();store.close()}
 const ready=new Promise((resolve,reject)=>{
    server.once('error',e=>{stop();reject(e)})
    server.listen(options.port??defaultPort,host,()=>resolve('http://'+host+':'+server.address().port))
 })
 return {store,app,input,server,ready,stop,refresh,status,streams}
}
module.exports={start,defaultPort}
function cli(){
 const {values}=require('node:util').parseArgs({options:{root:{type:'string'},port:{type:'string'},'root-id':{type:'boolean'}}})
 if(values.root!==undefined&&!values.root.trim())fail('请指定恢复目录。')
 if(values['root-id'])return console.log(rootId(context(values)))
 const port=values.port===undefined?defaultPort:Number(values.port)
 if(!Number.isInteger(port)||port<0||port>65535)fail('端口无效。')
 const app=start({root:values.root,port})
 app.ready.then(url=>console.log('在在 Studio V1 · '+url+' · '+now())).catch(e=>{console.error(e.code==='EADDRINUSE'?'端口已在使用，请检查已启动的本机服务。':e);process.exitCode=1})
 process.on('SIGINT',app.stop);process.on('SIGTERM',app.stop)
}
if(require.main===module)try{cli()}catch(e){console.error(e.message);process.exitCode=1}

