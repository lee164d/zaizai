const fs=require('node:fs'),path=require('node:path')
module.exports=dir=>{
 const q=JSON.parse(fs.readFileSync(path.join(dir,'cross-queue.json'),'utf8'))
 const records=q.map(({key,url,platform})=>({key,url,at:new Date().toISOString(),status:'checked',reason:'离线测试边界',posts:[],
 boundary:{time:'2001-01-01T00:00:00Z',url:platform==='tt'?url.replace(/\/$/,'')+'/video/1':platform==='xh'?'https://www.xiaohongshu.com/explore/1':'https://www.instagram.com/p/fixture/'}}))
 fs.writeFileSync(path.join(dir,'cross.json'),JSON.stringify(records))
}
