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