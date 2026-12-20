'use strict'
const fs=require('node:fs'),path=require('node:path')
const crypto=require('node:crypto')
const {pipeline}=require('node:stream/promises')
const {Transform}=require('node:stream')
const {fail,hash}=require('./store.cjs')
const {loadPool,loadAudit}=require('./pool/index.cjs')
const {project,location,fingerprint,references,validateFrozen}=require('./operations/inspect.cjs')
const {stages}=require('./flow/index.cjs')
const pinned=references(loadPool(),loadAudit())
const guides=new Set(['README.md','CHARACTER_BIBLE.md','studio/README.md','studio/pool/README.md','studio/operations/README.md'])
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.ndjson':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8','.txt':'text/plain; charset=utf-8','.csv':'text/csv; charset=utf-8','.ttf':'font/ttf','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.svg':'image/svg+xml','.avif':'image/avif','.mp4':'video/mp4','.mov':'video/quicktime','.webm':'video/webm','.mp3':'audio/mpeg','.wav':'audio/wav','.m4a':'audio/mp4','.aac':'audio/aac','.ogg':'audio/ogg','.pdf':'application/pdf'}
function safe(root,file){
  if(!file||file.includes('\0')||file.includes('\\')||file.includes(':')||file.split('/').some(s=>!s||s.startsWith('.')))fail('路径不在公开资料范围内。',404)
  const abs=path.resolve(root,file)
  if(!abs.startsWith(root+path.sep))fail('无效路径',404)
  const stat=fs.lstatSync(abs,{throwIfNoEntry:false})
  if(!stat?.isFile()||!fs.realpathSync(abs).startsWith(fs.realpathSync(root)+path.sep))fail('没有找到资料文件。',404)
  return abs
}
function streamFile(req,res,file,opts={}){
  const size=fs.statSync(file).size
  const mime=opts.type||types[path.extname(file).toLowerCase()]||'application/octet-stream'
  res.setHeader('Content-Type',mime)
  res.setHeader('Accept-Ranges','bytes')
  res.setHeader('Cache-Control',opts.static?'no-cache':'private, no-store')
  if(opts.name)res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(opts.name))
  let start=0,end=size-1
  if(req.headers.range){
    const m=req.headers.range.match(/^bytes=(\d*)-(\d*)$/)
    if(m){
      start=m[1]?Number(m[1]):Math.max(size-Number(m[2]),0)
      if(m[1]&&m[2])end=Math.min(end,Number(m[2]))
    }
    if(!m||(!m[1]&&!m[2])||start>end||start>=size){res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end()}
    res.statusCode=206
    res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size)
  }
  res.setHeader('Content-Length',end-start+1)
  if(req.method==='HEAD'||!size)return res.end()
  const fileStream=fs.createReadStream(file,{start,end})
  res.on('close',()=>fileStream.destroy())
  fileStream.on('error',()=>res.destroy()).pipe(res)
}
// The original gallery also contains multi-author comparison groups. A detail
// view shows only one post, so never inherit another author's heading there.
const frameNotes=new Map([
  ['7720925599811898644',['FIFTY FIFTY · 电竞联动','与全团前十中位数相比为 3.53 倍，改与同成员标签作品比较约为 1.49 倍。']],
  ['7720636603135298837',['FIFTY FIFTY · 白裙造型','与全团前十中位数相比为 4.76 倍，改与同成员标签作品比较约为 2 倍。']],
  ['7720856844217945364',['MEOVV · 练习室群舞','画面呈现多人编舞。动作完成度和团体本身都可能影响反馈，无法据此判断换装效果。']],
  ['6b26581a0000000029013abb',['鑫淼 · 夜景编舞','原帖标有 tiramisu 编舞，夜景和动作交代题目。']],
  ['6b267f04000000001100d896',['金一鱼 · 粉色造型切换','原帖标有 tiramisu 编舞，从日常造型切到粉色造型。']]
])
function evidence(root=project){
  const files=new Map(), items=[], issues=[]
  const snapshot=loadAudit()
  try{
    const b=fs.readFileSync(safe(root,snapshot.gallery))
    if(hash(b)!==snapshot.gallerySha256)fail('原始图集版本变化，待重新核实。')
    const page=JSON.parse(b.toString('utf8').match(/^const data=(\{.*\});\r?$/m)[1])
    const refs=new Set(snapshot.accounts.flatMap(x=>x.posts.map(p=>p.url)))
    for(const g of page.groups){
      for(const f of g.pics){
        const match=f.data?.match(/^data:image\/(jpeg|png|webp);base64,(.+)$/)
        if(!match||!refs.has(f.url))continue
        const bytes=Buffer.from(match[2],'base64'),id=hash(bytes)
        files.set(id,{type:'image/'+match[1],bytes})
        const [title,note]=frameNotes.get(f.url.split('/').at(-1))||[g.head,g.sub]
        items.push({id,url:f.url,label:f.cap,title,note})
      }
    }
  }catch(e){issues.push('已存抽帧暂不可用 · '+e.message)}
  return {items,issues,files}
}
function rawSource(name,options={},store){
  const base=location(options)
  if(guides.has(name))return safe(project,name)
  const daily=/^outputs\/(search-v1-[a-zA-Z0-9-]{1,65})\/(coverage\.json|agents\.ndjson|w[1-9]\d{0,2}(?:\.receipt)?\.json|kernels\.json)$/.exec(name)
  if(daily){
    if(store&&store.run(daily[1])?.kind!=='live')fail('未登记的轮次。',404)
    return safe(base.outputs,daily[1]+'/'+daily[2])
  }
  if(!pinned.has(name)||!(/\.(json|md)$/.test(name)))fail('仅可读取公开的 V1 资料。',404)
  const file=safe(base.root,name)
  const digest=pinned.get(name)
  if(!digest)validateFrozen(base.root)
  else if(fingerprint(file).sha256!==digest)fail('V1 来源摘要不符，请核对原始记录。',409)
  return file
}
const MAX=512*1024*1024
async function upload(req,run,model,db,q){
  const record=db.run(run)
  if(!record)fail('找不到轮次。',404)
  const stage=q.get('stage'),branch=q.get('branch')||''
  if(!stages.some(x=>x.id===stage))fail('请选择步骤')
  const name=path.basename(q.get('name')||'').replace(/[\x00-\x1f]/g,'').slice(-180)
  const ext=path.extname(name).toLowerCase(), mime=types[ext]
  if(!mime||!/^\.(?:png|jpg|jpeg|avif|gif|webp|mp4|mov|webm|mp3|wav|m4a|aac|ogg|pdf|txt|md|json|csv)$/.test(ext))fail('可添加图片、音视频、PDF、文本、表格或 JSON 资料。')
  if(Number(req.headers['content-length'])>MAX)fail('单个文件上限为 512 MB。',413)
  const folder=path.join(db.dir,'media')
  fs.mkdirSync(folder,{recursive:true})
  const temp=path.join(folder,crypto.randomUUID()+'.part')
  let size=0
  const h=crypto.createHash('sha256')
  try{
    await pipeline(req,new Transform({transform(chunk,encoding,cb){
      size+=chunk.length
      if(size>MAX)return cb(Error('单文件超过 512 MB'))
      h.update(chunk);cb(null,chunk)
    }}),fs.createWriteStream(temp,{flags:'wx',flush:true}))
    if(!size)fail('空文件未入库。')
    const sha=h.digest('hex'), file=path.join(folder,sha)
    if(!fs.existsSync(file))fs.renameSync(temp,file)
    else{
      const existing=fingerprint(safe(folder,sha))
      if(existing.size!==size||existing.sha256!==sha)fail('同名素材内容已变化，请先核对存档。',409)
    }
    const id=crypto.randomUUID(),data={id,stage,branch,name,size,mime,sha}
    db.tx(()=>db.write(run,'asset',id,data,'新增素材 · '+name,'本机归档'))
    return data
  }finally{if(fs.existsSync(temp))fs.unlinkSync(temp)}
}
function download(db,run,id,req,res,q){
  const file=db.latest(run,'asset',id)?.data
  if(!file)fail('找不到素材。',404)
  const target=safe(path.join(db.dir,'media'),file.sha)
  if(fs.statSync(target).size!==file.size)fail('素材长度已变，请检查存档。',409)
  return streamFile(req,res,target,{type:file.mime,name:q.has('download')?file.name:null})
}
function csv(rows){
 const field=x=>{let s=String(x??'');return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'}
 return '\ufeff'+rows.map(r=>r.map(field).join(',')).join('\r\n')
}
function exported(db,run,format,pool){
 if(format==='csv'){
    const fields=['日期','轮次','国家','平台','账号','主页','读取状态','读取时间','归档依据','窗口内','原帖','作品','发布','读数','前十中位','倍数','首秒判断','评级','适配内核','设计顺序']
    const rows=run.accounts.flatMap(a=>(a.posts.length?a.posts:[{}]).map(p=>[run.date,run.id,a.country,a.platform,a.name,a.url,a.status,a.at,a.source,p.url?p.eligible?'是':'否':'',p.url,p.title,p.time,p.display,p.med,p.r,p.opening?.judgement,p.review?.grade,run.kernels[p.url]?.line,run.kernels[p.url]?.priority]))
    return csv([fields,...rows])
 }
 if(format==='log')return csv([['序号','实际时间','写入时间','记录来源','类别','关联','记录','前版本','摘要'],...run.timeline.map(t=>[t.seq,t.at,t.saved,t.actor,t.kind,t.ref,t.title,t.parent,t.digest])])
 if(format==='json')return JSON.stringify({version:1,exportedAt:new Date().toISOString(),pool,run,history:db.history(run.id),media:'二进制文件保存在本地 media/ 下，由 sha 字段关联。'},null,2)
 fail('未知导出格式。')
}
module.exports={evidence,rawSource,safe,streamFile,upload,download,exported}

