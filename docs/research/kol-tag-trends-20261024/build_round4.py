"""Publish this observation round from a curated JSON snapshot; never publish raw AX."""
import argparse
import datetime as dt
import hashlib
import html
import json
from pathlib import Path
import re
import shutil
import sys

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'publication'
DATA = OUT / 'round4-20261024.json'
NAME = 'ROUND4_20261024.md'

def jdump(d):
    return json.dumps(d, ensure_ascii=False, indent=2) + '\n'

def curator():
    raw = json.loads((ROOT / 'session.json').read_text(encoding='utf-8'))
    posts = []
    for p in raw['posts']:
        item = {k:v for k,v in p.items() if k not in {'text','footer','evidence','author','publishedDisplay','likes','saves','commentsCount'}}
        item['brand'] = p.get('brand',p.get('author'))
        item['displayDate'] = p.get('displayDate',p.get('publishedDisplay'))
        item['counts'] = p.get('counts', {'likes':p.get('likes'),'saves':p.get('saves'),'comments':p.get('commentsCount')})
        item['canonicalUrl'] = 'https://www.xiaohongshu.com/explore/' + item['nativeId']
        item['linkCaveat'] = '观察链接保留来源参数；失效时通过主页或站内搜索回访，不能将404当内容不存在。'
        posts.append(item)
    loops = []
    for item in raw['designLoops']:
        p = dict(item)
        p.pop('sourceFrame',None)
        p.pop('prompt',None)
        p['sourceFrameStorage'] = '原始来源截图仅本地留存；仓库保留原帖链接与所选时刻描述。'
        p['outputs'] = [{**v, 'file':v['file'].replace('keyframes/','keyframes/round4/'), 'prompt':v['prompt'].replace('keyframes/','keyframes/round4/')} for v in item['outputs']]
        loops.append(p)
    d = {k:v for k,v in raw.items() if k not in {'posts','designLoops','scope'}}
    d.update(schemaVersion=1, preparedAt=dt.datetime.now(dt.timezone.utc).isoformat(),
        scope='小红书品牌具体标签与完整画面关系；近10天，熟知品牌优先。主账号/子账号/合作方分开，不把低于5万的补充样本纳旧轮大号榜。',
        posts=posts, designLoops=loops,
        evidenceBoundary=['本轮详情记录并非全站样本；搜索卡片和主页快扫不冒充逐条深读。',
          '仅实际看过的视频局部；没有完整音轨、逐帧观看或全评论穷尽。',
          '单次显示赞藏与评论，不能证明初主升、因果提升、独立观众或ROI。页面编辑时间不等于首次发表时间，编辑日期样本不作新发证据。',
          '品牌接话、普通回复、作者回复、抽奖参与与服务投诉分开。目标用户人口特征未逐人核验。',
          '原始AX、地址、订单号、普通评论者账号与截图不发布；仓库只留选取的匿名短评和解释。',
          '两张生成图均是授权表达原型；结构认可不等于市场验收或角色母本变更。'],
        authority=[{'path':'AGENTS.md','sha':'76b1cf5fb9f478aad768a8567c7d4146076d9f20'}, {'path':'MARKET_RESEARCH.md','sha':'4f635adde56e52c3ffe76283860fc04c4dd059d8'}],
        findings=[
          '骑士小猫有淘小宝、安慕希与东鹏补水啦的近期结构对照；东鹏已从作者入口回访官方自述主页，显示10.9万粉丝，未单独以AX核验蓝V。共同形式是小而可爱的主体承担坚定守护姿态，但守护用户、守护商品和观众反过来护小角色是不同情绪。',
          '在在原型复用了淘小宝末段完整对峙关系，用户认可结构。巨大威胁也可能把被保护变为担心小猫，仍待验证。',
          '狗尾巴草的低机位、直视与伸向镜头动作，比单句治愈文案更具体；爷爷不泡茶评论有扫走内耗和谢谢小狗，作为第二张适配参考。但回访置顶发现疑似福利提示，尚未隔离自然回应。',
          '拍一拍气球有跨品类同形，但可见回应主要是参与惊喜；没有实际验证触发机制，不硬压成静态写真。',
          '小城良方的医院、花袄和谐音有多品牌同款；粉丝应援与抽奖混入，无法只凭高赞判断包装独立作用。',
          '评论点名的多邻国薛甄珠版实际为8月旧帖；长靴皇后近帖是明确特邀合作；都不能充作近期独立品牌初升证据。'],
        workAccounting='计划120分钟；实际工作时段由startedAt与preparedAt表明，含浏览、两次图像测试、记录核对和归档；不等于同等时长连续观看视频。')
    return d

def link(p):
    return f"[{p['brand']}《{p['title']}》]({p['url']})"

def val(x):
    if isinstance(x,(list,dict)):
        return json.dumps(x, ensure_ascii=False)
    return str(x)

def render_md(d):
    pmap={p['id']:p for p in d['posts']}
    lines=['# 品牌标签链第四轮：骑士小猫对比与在在关键帧', '',
      f"观察起点：{d['startedAt']}；归档快照：{d['preparedAt']}。", '',
      f"{len(d['posts'])}条详情记录、{len(d['chains'])}条分支记录、{len(d['designLoops'])}次关键帧原型。搜索与验证操作逐项见下表，未把主页快扫扩成详情样本。", '',
      '[数据](round4-20261024.json) · [本地阅读页](round4.html) · [生成器](build_round4.py) · [上一阶段](FOLLOWUP_20261024.md)', '',
      '## 先看本轮结论', '']
    lines += [f'- {s}' for s in d['findings']]
    lines += ['', '## 骑士小猫：共同形式，三个不同守护对象', '', '|来源|日期|赞 / 藏 / 评论|表达与评论边界|', '|---|---|---|---|']
    for pid in ['p02','p03','p04']:
        p=pmap[pid];c=p['counts']
        lines.append(f"|{link(p)}|{p['displayDate']}|{c['likes']} / {c['saves']} / {c['comments']}|{p['commentFinding']}|")
    lines += ['', '## 两张关键帧：从来源到适配', '']
    for loop in d['designLoops']:
        lines += [f"### {loop['id']} · {loop['tag']}", '', f"内核：{loop['targetEmotion']}", '',
          '参考：'+'；'.join(link(pmap[r]) for r in loop['sourcePosts']), '', '为什么选：'+loop.get('whyReference',loop['commonForm']), '']
        lines += [f'{i}. {s}' for i,s in enumerate(loop['logic'],1)]
        for v in loop['outputs']:
            lines += ['', f"![{loop['id']} 在在原型]({v['file']})", '', f"[原图]({v['file']}) · [原始提示词]({v['prompt']})"]
        lines += ['', '判断：'+loop['assessment'], '', '状态：'+loop['status']]
        if loop.get('userFeedback'):lines += ['', '用户反馈：'+loop['userFeedback']]
        lines += ['']
    lines += ['## 搜了什么，为什么，收敛到哪里', '', '|记录|搜索词 / 验证|选词理由|发现与停留边界|', '|---|---|---|---|']
    for q in d['queries']:
        lines.append('|'+q['id']+'|'+q['query']+'|'+q.get('reason',q.get('why',''))+'|'+q.get('finding','')+'|')
    lines += ['', '## 分支去留', '', '|分支|具体标签或形式|结论|设计决定|', '|---|---|---|---|']
    for ch in d['chains']:
        lines.append('|'+ch['id']+'|'+ch.get('tag',ch.get('from',''))+'|'+ch.get('finding','')+'|'+ch.get('designDecision',ch.get('status',''))+'|')
    lines += ['', '## 同账号描述性对照', '']
    for c in d.get('comparisons',[]):lines += [c['brand']+'：'+c['finding'], '', '限制：'+c['limits'], '']
    lines += ['## 作品证据索引', '', '|编号|来源|日期显示|赞 / 藏 / 评论|本轮判断|', '|---|---|---|---|---|']
    for p in d['posts']:
        c=p['counts'];lines.append(f"|{p['id']}|{link(p)}|{p['displayDate']}|{c['likes']} / {c['saves']} / {c['comments']}|{p.get('decision','')}|")
    lines += ['', '## 账号记录', '', '|账号|本轮粉丝显示|角色与边界|', '|---|---|---|']
    for a in d['accounts']:
        n=f"[{a['name']}]({a['profileUrl']})" if a.get('profileUrl') else a['name']+'（从原帖作者入口回访）'
        lines.append('|'+n+'|'+a.get('displayFollowers','未核')+'|'+a.get('decision','')+'|')
    lines += ['', '## 证据边界', '']+[f'- {s}' for s in d['evidenceBoundary']]
    lines += ['',d['workAccounting'],'','本轮不改角色母本、市场验收标准或AGENTS。事实以JSON为准，报告由同一JSON生成。','']
    return '\n'.join(lines)

def render_html(d):
    e=html.escape
    cards=''.join('<article><h2>'+e(x['tag'])+'</h2><p>'+e(x['targetEmotion'])+'</p><img src="'+e(x['outputs'][0]['file'])+'"><p>'+e(x['assessment'])+'</p></article>' for x in d['designLoops'])
    rows=''.join('<tr><td>'+e(p['id'])+'</td><td><a target="_blank" rel="noreferrer" href="'+e(p['url'],quote=True)+'">'+e(p['brand']+' · '+p['title'])+'</a></td><td>'+e(p['displayDate'])+'</td><td>'+e('/'.join(str(p['counts'][k]) for k in ['likes','saves','comments']))+'</td><td>'+e(p.get('decision',''))+'</td></tr>' for p in d['posts'])
    qs=''.join('<details><summary>'+e(q['id']+' · '+q['query'])+'</summary><p>'+e(q.get('reason',q.get('why','')))+'</p><p>'+e(q.get('finding',''))+'</p></details>' for q in d['queries'])
    return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>第四轮品牌标签链</title><style>body{margin:0;background:#f6f5f1;color:#242b2d;font:17px/1.75 system-ui,"Microsoft YaHei",sans-serif}main{max-width:1120px;margin:auto;padding:40px 24px}h1{font-size:34px;line-height:1.3}h2{font-size:23px}a{color:#175e62}li{margin:10px 0}.grid{display:grid;grid-template-columns:1fr 1fr;gap:24px}article,details{background:white;border:1px solid #dddcd5;border-radius:14px;padding:20px}article img{display:block;width:100%;max-height:650px;object-fit:contain}details{margin:12px 0}summary{cursor:pointer;font-weight:650}table{width:100%;border-collapse:collapse;font-size:14px}td,th{text-align:left;vertical-align:top;border-bottom:1px solid #d8d8d3;padding:10px}.scroll{overflow:auto}.muted{color:#626d70}@media(max-width:720px){.grid{grid-template-columns:1fr}main{padding:24px 14px}table{min-width:900px}}</style><main><h1>先保留完整关系，再换成在在</h1><p class="muted">第四轮 · 详情来源与关键帧 · 近10天品牌标签链</p><ul>'+''.join('<li>'+e(x)+'</li>' for x in d['findings'][:3])+'</ul><div class="grid">'+cards+'</div><h2>搜索路径与停链理由</h2>'+qs+'<h2>来源作品：点赞 / 收藏 / 评论</h2><div class="scroll"><table><tr><th>编号</th><th>可回访链接</th><th>日期</th><th>显示计数</th><th>判断</th></tr>'+rows+'</table></div><h2>读数边界</h2><ul>'+''.join('<li>'+e(x)+'</li>' for x in d['evidenceBoundary'])+'</ul><p><a href="'+NAME+'">完整Markdown记录</a> · <a href="round4-20261024.json">JSON事实</a></p></main></html>'

def validate(d):
    posts={p['id']:p for p in d['posts']}
    assert len(posts)==len(d['posts'])
    assert len({p['nativeId'] for p in posts.values()})==len(posts)
    for p in posts.values():
        assert re.fullmatch('[0-9a-f]{24}',p['nativeId']), p['id']
        assert '/explore/'+p['nativeId'] in p['url'], p['id']
        assert p['displayDate'] not in {'刚刚','加载中'}
        assert all(isinstance(v,int) and v>=0 for v in p['counts'].values())
        assert 'text' not in p and 'footer' not in p
    for ch in d['chains']:
        for ref in ch.get('posts',ch.get('postRefs',[])):assert ref in posts
    for l in d['designLoops']:
        assert l['selectedReference'] in posts
        assert set(l['sourcePosts'])<=set(posts)
        for v in l['outputs']:
            for k in ['file','prompt']:assert (OUT/v[k]).is_file(),v[k]
    return {'posts':len(posts),'chains':len(d['chains']),'actualQueryRecords':sum(q.get('kind')!='verification_followup_not_new_search' for q in d['queries']), 'prototypes':len(d['designLoops']), 'nativeIdsUnique':True,'referenceIntegrity':True,'rawAXExcluded':True,'assetHashes':{v['file']:hashlib.sha256((OUT/v['file']).read_bytes()).hexdigest() for l in d['designLoops'] for v in l['outputs']}}

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--check',action='store_true');a=ap.parse_args()
    OUT.mkdir(parents=True,exist_ok=True)
    if a.check:
        d=json.loads(DATA.read_text(encoding='utf-8'));check=validate(d)
        assert (OUT/NAME).read_text(encoding='utf-8')==render_md(d)
        assert (OUT/'round4.html').read_text(encoding='utf-8')==render_html(d)
        print(jdump(check));return
    d=curator()
    for l in d['designLoops']:
        for v in l['outputs']:
            for k in ['file','prompt']:
                src=ROOT/v[k].replace('keyframes/round4/','keyframes/')
                dest=OUT/v[k];dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dest)
    DATA.write_text(jdump(d),encoding='utf-8')
    (OUT/NAME).write_text(render_md(d),encoding='utf-8')
    (OUT/'round4.html').write_text(render_html(d),encoding='utf-8')
    (OUT/'round4-review.json').write_text(jdump(validate(d)),encoding='utf-8')
    shutil.copyfile(Path(__file__),OUT/'build_round4.py')
    print(jdump(validate(d)))

if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
