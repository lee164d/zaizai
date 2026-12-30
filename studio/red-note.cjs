'use strict'
module.exports=function note(p,home){
 const base=String(home||'').split(/[?#]/)[0].replace(/\/$/,'')
 if(!/^https:\/\/www\.xiaohongshu\.com\/user\/profile\/[a-f0-9]{24}$/i.test(base))return {}
 const x=URL.parse(String(p.url||'').trim())
 if(!x||x.origin!=='https://www.xiaohongshu.com'||x.username||x.password)return {}
 const id=x.pathname.split('/').filter(Boolean).pop()
 if(!/^[a-f0-9]{24}$/i.test(id))return {}
 const match=y=>y&&y.origin===x.origin&&!y.username&&!y.password&&[base+'/'+id,x.origin+'/explore/'+id,x.origin+'/discovery/item/'+id].includes(y.origin+y.pathname)
 if(!match(x))throw Error('小红书卡片与作者不符')
 const v=URL.parse(p.openUrl||p.url)
 if(!match(v))throw Error('小红书链接与原帖编号或作者不符')
 return {url:x.origin+'/explore/'+id,sourceHome:base,openUrl:v.searchParams.get('xsec_token')?v.href:null}
}
// Old reports only stored url. Derive card links from that same record, never
// from a newer observation. Keep original keys when reading attached reviews.
module.exports.withCardLinks = function withCardLinks(report, keepKey = false) {
  if (!Array.isArray(report?.posts) || !report.url?.startsWith('https://www.xiaohongshu.com/')) return report
  let changed = false
  const posts = report.posts.map(post => {
    if (!post || 'sourceHome' in post || 'openUrl' in post) return post
    let links
    try { links = module.exports(post, report.url) } catch { return post }
    if (!links.url) return post
    changed = true
    return { ...post, ...links, url: keepKey ? post.url : links.url }
  })
  return changed ? { ...report, posts } : report
}
