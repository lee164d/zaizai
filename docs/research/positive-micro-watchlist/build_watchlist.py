"""Build the watchlist from reviewed summaries; never fetch or infer platform facts."""
from pathlib import Path
import hashlib
import html
import json
import re
import sys
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
D = json.loads((ROOT / 'watchlist.json').read_text(encoding='utf-8'))

def check_url(url):
    u = urlsplit(url)
    assert u.scheme == 'https' and u.hostname in {'www.xiaohongshu.com', 'www.instagram.com', 'github.com'}, url
    assert not u.username and not u.password and not any(c in url for c in '\n\r<>"'), url

ids = [a['id'] for a in D['accounts']]
assert len(ids) == len(set(ids))
assert D['reviewProtocol']['nextRoundOrder'] == ids
assert all(not a['reviewHistory'] for a in D['accounts']) if D['version'] == '0.1' else True
sources = {s['id']: s for s in D['sources']}
seen = set()
for a in D['accounts']:
    check_url(a['profileUrl'])
    assert all(a[k] for k in ['oneSentence', 'whyRetain', 'repeatEvidence', 'limits', 'nextCheck', 'demoteIf', 'genderEvidence'])
    assert a['evidence']
    for e in a['evidence']:
        assert e['id'] not in seen, e['id']
        seen.add(e['id'])
        assert e['sourceRound'] in sources
        assert e['commentSignals'] and e['reading'] and e['whatItSupports']
        for url in [e['url'], e['canonicalUrl'], *e['commentLinks']]:
            check_url(url)
for a in D['notIncluded']:
    check_url(a['profileUrl'])
    for e in a['works']:
        check_url(e['url'])
if '--verify-sources' in sys.argv:
    original = {}
    for sid, s in sources.items():
        path = ROOT.parent / sid / 'evidence.json'
        raw = path.read_bytes()
        assert hashlib.sha256(raw).hexdigest() == s['sha256'], sid
        original[sid] = json.loads(raw)
    for a in D['accounts']:
        for e in a['evidence']:
            c = next(c for c in original[e['sourceRound']]['cases'] if c['id'] == e['sourceCaseId'])
            assert e['title'] == c['title']
            assert e['url'] == (c.get('navigationUrl') or c['url'])
            acct = next(v for v in original[e['sourceRound']]['accounts'] if v['id'] == c['accountId'])
            assert acct['url'].rstrip('/') == a['profileUrl'].rstrip('/'), (a['id'], e['id'])
    print('Verified all source hashes, post URLs, titles and account identities.')

PAGE = r'''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>在在 · 正向微处境回访名单</title>
<style>
:root{--ink:#253735;--muted:#64736e;--paper:#f5f3ed;--line:#d9dfd5;--green:#315b4b;--light:#e8efe4;--warm:#f4e8d4}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.75 system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}a{color:#315d72;text-underline-offset:4px}a:hover{color:#153f2f}button,input,select{font:inherit}button{cursor:pointer}header,main,footer,nav{max-width:1160px;margin:auto}header{padding:48px 28px 20px}.eyebrow{font-size:12px;letter-spacing:.18em;color:var(--green)}h1{font-size:36px;letter-spacing:-.025em;line-height:1.35;margin:16px 0 12px}h2{font-size:24px;margin:0 0 12px}h3{font-size:20px;line-height:1.45;margin:8px 0}p{margin:10px 0}.sub{max-width:820px;color:var(--muted)}.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:26px 0 12px}.stat{padding:16px 20px;border:1px solid var(--line);border-radius:14px;background:#fffdf8}.stat b{display:block;font-size:28px;line-height:1.3}.stat span{font-size:13px;color:var(--muted)}nav{display:flex;flex-wrap:wrap;gap:22px;padding:10px 28px 20px;border-bottom:1px solid var(--line)}nav a{font-size:14px}main{padding:28px}section{margin-bottom:38px;scroll-margin-top:20px}.notice{padding:16px 20px;background:var(--light);border-radius:12px;font-size:14px}.tools{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}.tools input{flex:1;min-width:220px}.tools input,.tools select,button{padding:9px 12px;border:1px solid #bccbc0;border-radius:8px;background:#fff;color:var(--ink)}button:hover{background:var(--light)}.small,.muted{font-size:13px;color:var(--muted)}.card{border:1px solid var(--line);background:#fffdf9;border-radius:16px;padding:24px;margin:18px 0;scroll-margin-top:20px}.card.primary{border-left:5px solid var(--green)}.cardhead{display:flex;gap:18px;justify-content:space-between;align-items:flex-start}.chips{display:flex;gap:7px;flex-wrap:wrap}.chip{font-size:12px;line-height:1.5;padding:4px 8px;border-radius:5px;background:#edf1ed}.chip.role{background:var(--green);color:#fff}.one{font-size:18px;margin:16px 0;font-weight:500;max-width:950px}.cols{display:grid;grid-template-columns:1fr 1fr;gap:24px}.label{display:block;font-size:12px;color:var(--muted);font-weight:650;margin:12px 0 4px;letter-spacing:.03em}.limit{padding:12px 16px;border-radius:8px;background:var(--warm);font-size:14px;margin-top:12px}ul,ol{padding-left:24px}li{margin:5px 0}details{border-top:1px solid var(--line);padding-top:12px;margin-top:15px}summary{cursor:pointer;font-weight:600}.evidence{padding:16px 0 12px;border-bottom:1px dashed var(--line)}.evidence:last-child{border-bottom:0}.evidence h4{font-size:17px;margin:0 0 6px}.meta{font-size:12px;color:var(--muted);overflow-wrap:anywhere}.links{display:flex;gap:16px;flex-wrap:wrap;font-size:14px}.signal{border-left:3px solid #a7bca8;padding-left:14px;margin:12px 0}.signal li{font-size:14px}.source{margin-top:12px;font-size:12px;overflow-wrap:anywhere;color:var(--muted)}.held{display:grid;grid-template-columns:1fr 1fr;gap:14px}.held article{padding:18px;border:1px solid var(--line);border-radius:12px;background:#fffdf9}.held h3{font-size:17px}.held p{font-size:14px}.empty{padding:40px;border:1px dashed var(--line);text-align:center}.data-details{font-size:13px}footer{padding:20px 28px 40px;font-size:13px;color:var(--muted)}:focus-visible{outline:3px solid #bd7c3e;outline-offset:3px}@media(max-width:700px){header,main{padding:24px 16px}h1{font-size:28px}.summary{grid-template-columns:1fr 1fr;gap:8px}.cols,.held{grid-template-columns:1fr;gap:4px}.card{padding:18px}.cardhead{display:block}.tools{gap:8px}.tools select{flex:1}nav{padding-left:16px;gap:16px}.one{font-size:17px}}@media print{.tools,nav,button{display:none}.card{break-inside:avoid}body{background:white}details:not([open]){display:none}}
</style></head><body>
<header><div class="eyebrow">ZAIZAI / OBSERVATION LIST / V__VERSION__ · __DATE__</div><h1>从一个具体细节，回访一个账号</h1><p class="sub">正向微处境的长期观察入口。以 1W～10W 女性账号为主，小红书为主场，日韩 Instagram 作对照。只保留已有作品与评论理由的作者。</p><div id="stats" class="summary"></div><p class="small">这是目的性试用名单。本页区分建单依据与后续回访；粉丝量、点赞和评论均为各轮快照。</p></header>
<nav><a href="#review">本轮回访</a><a href="#list">回访名单</a><a href="#held">暂不纳入</a><a href="#next">下一轮怎么回访</a><a href="#sources">来源与边界</a><a href="watchlist.json">结构化数据</a></nav>
<main><section id="review"><h2>本轮发现与频率调整</h2><div id="reviewBody"></div></section><section id="list"><h2>4 个主要入口，4 个用途明确的补充</h2><div class="notice">保留的是值得再看的渠道，不是已证明稳定产出爆款的账号。每个账号的一句话描述包含作者供给与可能受众；受众判断来自作品和评论，不是人口统计。</div><div class="tools"><input id="q" aria-label="搜索账号与评论" placeholder="搜索账号、动作、评论、保留理由…"><select id="role" aria-label="筛选回访用途"><option value="">全部用途</option></select><select id="platform" aria-label="筛选平台"><option value="">全部平台</option><option>小红书</option><option>Instagram</option></select><select id="band" aria-label="筛选粉丝范围"><option value="">全部档位</option><option>1000～1W</option><option>1W～10W</option><option>10W～100W</option></select><button id="expand">展开当前作品证据</button></div><p id="count" class="small" aria-live="polite"></p><div id="cards"></div></section>
<section id="held"><h2>好作品不自动变成常规回访账号</h2><p class="muted">以下保留作品线索与重新纳入条件，不占本次回访槽位。不是对创作者整体质量的判定。</p><div id="heldlist" class="held"></div></section>
<section id="next"><h2>先回访，再决定长期保留</h2><div class="card"><p id="protocolStatus"></p><p class="small">采用项目既有研究方法；以下为这份名单的下一轮试用安排，不是新增市场验收标准。</p><ol id="steps"></ol><details><summary>继续、降频、暂缓与新增条件</summary><ul id="rules"></ul></details><details><summary>每次留下哪些字段</summary><p id="fields" class="meta"></p><p>在 watchlist.json 的 reviewHistory 和 reviewProtocol.rounds 中追加记录；新增证据带原帖ID、观察时间和阅读范围。旧证据保留，不用后来粉丝数覆盖旧快照。Git 历史保留名单版本。</p></details></div></section>
<section id="sources"><h2>证据来源与判断边界</h2><div class="card"><ul id="limits"></ul><p><a id="method" target="_blank" rel="noopener">项目市场调查方法</a></p><details><summary>各轮来源、时间与文件哈希</summary><div id="sourceList"></div><p class="small">源JSON和完整评论摘录留本地。此名单只发布已审概括、必要元数据与原帖链接；哈希可检验本地来源文件未被改写，不能替代原站事实核查。</p></details><p class="small">没有按粉丝档位计算胜率。中档多了一轮复测，最早中档轮次包含负向减量，不与另外几轮直接合并比较。</p></div></section></main>
<footer>可以筛选、展开并回到原帖。本页不请求平台数据，不自动回访或上传。链接失效时从作者主页查找对应标题／ID；失败不等于作品删除。<br>可下载此 HTML 离线阅读；GitHub 源码页不会运行交互，未公开部署网站。</footer>
<script type="application/json" id="data">__DATA__</script><script>
const D=JSON.parse(document.getElementById('data').textContent),$=s=>document.querySelector(s);
const esc=x=>String(x??'未记录').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const list=xs=>'<ul>'+xs.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
const link=(u,t)=>'<a href="'+esc(u)+'" target="_blank" rel="noopener">'+esc(t)+'</a>';
const metricNames={likes:'赞',likesDisplay:'赞（原显示）',saves:'收藏',savesDisplay:'收藏（原显示）',comments:'评论',reposts:'转发'};
function metrics(m){return Object.entries(m).filter(([,v])=>v!==null&&v!==undefined).map(([k,v])=>esc(metricNames[k]||k)+' '+esc(v)).join(' · ')||'未记录'}
function evidence(e){return '<article class="evidence"><h4>'+link(e.url,e.title)+'</h4><div class="meta">原页日期：'+esc(e.publishedDisplay)+' · '+esc(e.format)+'<br>原轮次累计：'+metrics(e.metrics)+'<br>记录时点：'+esc(e.observedAt||'精确首读时刻未单列')+'</div><span class="label">实际画面／事件概括</span><p>'+esc(e.observationSummary)+'</p><div class="signal"><span class="label">已读评论的中文概括 · 非逐字引文</span>'+list(e.commentSignals.map(s=>s.summary))+'</div><p><strong>支持到哪里：</strong>'+esc(e.whatItSupports)+'</p><p class="meta">实际阅读：'+esc(e.reading)+'</p><div class="links">'+link(e.url,'回到原帖')+' '+link(e.canonicalUrl,'无查询参数链接')+'</div>'+(e.commentLinks.length?'<details class="data-details"><summary>已保存的评论入口（不与摘要逐条对应）</summary>'+e.commentLinks.map((u,i)=>link(u,'评论入口 '+(i+1))).join(' · ')+'</details>':'<p class="meta">未保存评论单独直链；由原帖进入评论区。</p>')+(e.laterSnapshot?'<details class="data-details"><summary>原轮次后续计数快照</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(JSON.stringify(e.laterSnapshot,null,2))+'</pre></details>':'')+'<div class="source">证据ID：'+esc(e.id)+'<br>'+esc(e.timeNote)+'</div></article>'}
function assessment(a){const c=a.currentAssessment;return c?'<div class="notice"><strong>本轮：'+esc(c.decision)+'</strong><p>'+esc(c.reason)+'</p><p class="small">频率：'+esc(c.frequency)+'</p></div>':'';}
function review(){const r=D.latestReview;if(!r){document.getElementById('review').hidden=true;return;}$('#reviewBody').innerHTML='<div class="card"><p><strong>'+esc(r.startedAt)+' → '+esc(r.finishedAt)+'</strong></p><p>8个固定账号，首窗口16条；补充12条，4个位置登记跳过。28条是观察记录：22条首次阅读、6条旧帖复核，不是28条新发布或合格作品。</p><p>'+esc(r.summary.finding)+'</p><div class="limit">'+esc(r.summary.methodDeviation)+'</div><h3>本轮线索，不排强行名次</h3>'+r.candidates.map(c=>'<div class="evidence"><strong>'+esc(c.label)+'</strong><p>'+esc(c.strength)+' · '+esc(c.basis)+'</p><p class="small">'+esc(c.limit)+'</p><div class="links">'+c.caseIds.map(id=>{let e=D.accounts.flatMap(a=>a.evidence).find(e=>e.sourceRound===r.id&&e.sourceCaseId===id);return e?link(e.url,e.title):esc(id)}).join(' · ')+'</div></div>').join('')+'<details><summary>本轮过程与抽样变更</summary>'+list(r.process.map(p=>p.at+' · '+(p.detail||p.action)))+'</details><p class="small">暂时调整用途和优先级；第一轮不作永久淘汰。评论不是独立观众调查。</p><p class="small">'+esc(r.timing?.note||'')+'</p></div>';}
function card(a){
 const latest=D.latestReview?.id, current=a.evidence.filter(e=>e.sourceRound===latest), historical=a.evidence.filter(e=>e.sourceRound!==latest);
 return '<article class="card '+(a.role==='主要入口'?'primary':'')+'" id="'+esc(a.id)+'"><div class="cardhead"><div><div class="chips"><span class="chip role">建单用途 · '+esc(a.role)+'</span><span class="chip">'+esc(a.platform+' · '+a.countryContext)+'</span><span class="chip">'+esc(a.band)+'</span></div><h3>'+link(a.profileUrl,a.name)+'</h3><div class="meta">建单粉丝快照 '+esc(a.followersDisplay)+' · '+esc(a.followerSnapshotAt)+'<br>'+esc(a.followerTimePrecision)+'</div></div><a class="small" href="#'+esc(a.id)+'">固定入口 ↗</a></div><p class="one">'+esc(a.oneSentence)+'</p>'+assessment(a)+(current.length?'<details class="proof"><summary>本轮 '+current.length+' 条作品观察与评论</summary>'+current.map(evidence).join('')+'</details>':'')+'<details><summary>建单历史依据 · '+historical.length+' 条记录</summary><p>'+esc(a.whyRetain)+'</p><p>'+esc(a.repeatEvidence)+'</p>'+historical.map(evidence).join('')+'</details><div class="limit"><strong>保留边界</strong>'+list(a.limits)+'</div><div class="cols"><div><span class="label">下一次重点核查</span><p>'+esc(a.nextCheck)+'</p></div><div><span class="label">长期降频条件（需继续验证）</span><p>'+esc(a.demoteIf)+'</p></div></div><details class="data-details"><summary>公开身份依据与版本记录</summary><p>'+esc(a.genderEvidence)+'</p><p>'+esc(a.identityBoundary)+'</p><p>'+esc(a.audienceEvidence)+'</p><p>本名单后续正式回访：'+a.reviewHistory.length+' 次。当前：'+esc(a.status)+'。</p></details></article>';
}
$('#stats').innerHTML=[['4','主要入口 · 全为 1W～10W'],['4','补充 · 不设档位配额'],['15','不同作品的依据与对照'],['0','建单后的回访尚未开始']].map(([n,s])=>'<div class="stat"><b>'+n+'</b><span>'+s+'</span></div>').join('');
$('#role').innerHTML+=[...new Set(D.accounts.map(a=>a.role))].map(s=>'<option>'+esc(s)+'</option>').join('');
function render(){const q=$('#q').value.trim().toLowerCase(),r=$('#role').value,p=$('#platform').value,b=$('#band').value;const items=D.accounts.filter(a=>(!r||a.role===r)&&(!p||a.platform===p)&&(!b||a.band===b)&&JSON.stringify(a).toLowerCase().includes(q));$('#count').textContent='显示 '+items.length+' / '+D.accounts.length+' 个账号。顺序用于回访，不是热度或胜率排名。';$('#cards').innerHTML=items.length?items.map(card).join(''):'<div class="empty">没有匹配的账号；可调整筛选。</div>';}
['q','role','platform','band'].forEach(id=>$('#'+id).addEventListener(id==='q'?'input':'change',render));$('#expand').onclick=()=>document.querySelectorAll('.proof').forEach(d=>d.open=true);
$('#heldlist').innerHTML=D.notIncluded.map(a=>'<article><h3>'+link(a.profileUrl,a.name)+'</h3><p>'+esc(a.reason)+'</p><p><strong>重新纳入：</strong>'+esc(a.reconsiderWhen)+'</p><details><summary>保留的作品线索</summary>'+a.works.map(w=>'<p>'+link(w.url,w.title)+'</p>').join('')+'</details></article>').join('');
$('#protocolStatus').textContent=D.reviewProtocol.status;$('#steps').innerHTML=D.reviewProtocol.steps.map(x=>'<li>'+esc(x)+'</li>').join('');$('#rules').innerHTML=D.reviewProtocol.decisionRules.map(x=>'<li>'+esc(x)+'</li>').join('');$('#fields').textContent=D.reviewProtocol.recordFields.join(' · ');$('#limits').innerHTML=D.evidenceBoundary.map(x=>'<li>'+esc(x)+'</li>').join('');$('#method').href=D.methodAuthority;
$('#sourceList').innerHTML=D.sources.map(s=>'<p class="source"><strong>'+esc(s.title)+'</strong><br>'+esc(s.startedAt)+' → '+esc(s.finishedAt)+'<br>'+esc(s.localPath)+'<br>SHA-256: '+esc(s.sha256)+'</p>').join('');review();render();if(location.hash){requestAnimationFrame(()=>document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView());}
</script></body></html>'''

# Keep the summary counters data-driven when future rounds add or demote authors.
PAGE = PAGE.replace("[['4','主要入口 · 全为 1W～10W'],['4','补充 · 不设档位配额'],['15','不同作品的依据与对照'],['0','建单后的回访尚未开始']]", "[[D.accounts.filter(a=>a.role==='主要入口').length,'主要入口'],[D.accounts.filter(a=>a.role!=='主要入口').length,'用途明确的补充'],[new Set(D.accounts.flatMap(a=>a.evidence.map(e=>e.id))).size,'观察证据记录（同帖可重复）'],[D.reviewProtocol.rounds.length,'建单后已记录回访轮次']]")
payload = json.dumps(D, ensure_ascii=False).replace('<', '\\u003c')
page = PAGE.replace('__DATA__', payload).replace('__VERSION__', D['version']).replace('__DATE__', D['compiledAt'][:10])
main_count = sum(a['role'] == '主要入口' for a in D['accounts'])
extra_count = len(ids) - main_count
page = page.replace('4 个主要入口，4 个用途明确的补充', f'{main_count} 个主要入口，{extra_count} 个用途明确的补充')

def md_safe(s):
    return str(s).replace('|', '\\|').replace('\n', ' ')

md = ['# 正向微处境 · 女性账号回访名单 V' + D['version'], '', D['scope'], '',
      f'**{main_count} 个主要入口，{extra_count} 个用途明确的补充。** 这不是稳定产出或初主升认证；本版包含建单后首轮原站回访，旧依据与新观察分开。', '',
      '[交互页源码／下载](index.html) · [结构化名单](watchlist.json)', '',
      'GitHub 不运行 HTML。下载 index.html 后可离线筛选、展开作品和评论；无需其他依赖。未公开部署网站。', '',
      '| 用途 | 账号／主页 | 粉丝快照 | 一句话：供给与可能受众 |', '|---|---|---|---|']
if D.get('latestReview'):
    r = D['latestReview']
    md = md[:-2]
    md += ['', '## 本轮回访', '', f"{r['startedAt']} → {r['finishedAt']}。8个固定账号；第一窗口16条，补充12条，4个位置登记跳过。28条为观察记录，含旧样本复核。", '', r['summary']['finding'], '', '**阅读边界：** '+r['summary']['methodDeviation'], '', '| 账号 | 本轮判断 | 回访安排 |', '|---|---|---|']
    for a in D['accounts']:
        c = a['currentAssessment']
        md.append(f"| [{md_safe(a['name'])}](#{a['id']}) | {md_safe(c['decision'])} | {md_safe(c['frequency'])} |")
    md += ['', '### 本轮候选线索（不作热度排名）', '']
    for c in r['candidates']:
        md += ['- **'+c['label']+'**：'+c['basis']+' '+c['limit']]
        for cid in c['caseIds']:
            e = next(e for a in D['accounts'] for e in a['evidence'] if e['sourceRound']==r['id'] and e['sourceCaseId']==cid)
            md += [f"  - [{e['title']}]({e['url']})"]
    md += ['', '### 名单与当前一句话特征', '', '| 用途 | 账号／主页 | 粉丝快照 | 一句话：供给与可能受众 |', '|---|---|---|---|']
for a in D['accounts']:
    md.append(f"| {a['role']} | [{md_safe(a['name'])}]({a['profileUrl']}) | {a['followersDisplay']} | {md_safe(a['oneSentence'])} |")
md += ['', '人口属性仅由公开资料或自述支持；受众描述是作品与评论的推断，不是人口统计。关二胖儿仅有宠物号女性标识，运营者另留未核边界。', '']
for a in D['accounts']:
    md += [f'<a id="{a["id"]}"></a>', '', f"## {a['name']} · {a['role']}", '']
    if a.get('currentAssessment'):
        c = a['currentAssessment']
        md += ['**本轮判断：** '+c['decision']+'。'+c['reason'], '', '**回访安排：** '+c['frequency'], '']
    md += ['**建单时保留依据（历史）：** '+a['whyRetain'], '', '**建单时重复支持程度：** '+a['repeatEvidence'], '', '**具体作品与评论（含后续复核）：**', '']
    for e in sorted(a['evidence'], key=lambda e: e['sourceRound'] != D.get('latestReview', {}).get('id')):
        metric_labels = {'likes':'赞','likesDisplay':'赞（原显示）','saves':'收藏','savesDisplay':'收藏（原显示）','comments':'评论','reposts':'转发'}
        met = '、'.join(f'{metric_labels.get(k,k)}={v}' for k,v in e['metrics'].items() if v is not None)
        md += [f"- [{e['title']}]({e['url']})：{e['observationSummary']}", f"  - 日期显示：{e['publishedDisplay']}；形式：{e['format']}；原轮次累计：{met}。", '  - 已读评论概括（非逐字引文）：'+'；'.join(s['summary'] for s in e['commentSignals']), '  - 证据边界：'+e['whatItSupports'], '  - 实际阅读：'+e['reading'], f"  - 来源：`{e['id']}`；时点：{e['observedAt'] or '个例首读时刻未单列，以原轮次窗口定位'}。"]
    md += ['', '**保留限制：** '+'；'.join(a['limits']), '', '**下次看什么：** '+a['nextCheck'], '', '**降频／移出条件：** '+a['demoteIf'], '']
md += ['## 暂不纳入常规名单', '']
for a in D['notIncluded']:
    md += [f"- [{a['name']}]({a['profileUrl']})：{a['reason']} 重新考虑条件：{a['reconsiderWhen']}"]
md += ['', '## 下一轮与版本维护', '', D['reviewProtocol']['status'], '']
md += [f'{i+1}. {s}' for i,s in enumerate(D['reviewProtocol']['steps'])]
md += ['', '这是一份已看过材料后的目的性名单，不冒充此前固定面板；后续按相同预算回访并保留失访与未命中。与旧市场名单并存，不能混用分母。研究方法仍以 [MARKET_RESEARCH.md](../../../MARKET_RESEARCH.md) 为准；本页不新增制作资格或角色规则。', '',
       '只编辑 watchlist.json 中已审摘要、证据和回访记录，再运行 `python build_watchlist.py`；用 `python build_watchlist.py --check` 检查生成一致性。完整本地各轮源文件在时，可加 `--verify-sources` 校验来源哈希和身份。源码和原平台观察、判断验证是不同层次。', '',
       '原始评论正文、评论者身份、完整主页与截图留本地；仓库只含已审匿名概括、必要计数和原帖链接。不要把私库直接当作公开网站。', '']

outputs = {'index.html': page, 'README.md': '\n'.join(md)}

for name, content in outputs.items():
    path = ROOT / name
    if '--check' in sys.argv:
        assert path.read_bytes() == content.encode('utf-8'), 'Stale generated file: '+name
    else:
        path.write_bytes(content.encode('utf-8'))
script = re.findall(r'<script>(.*?)</script>', page, re.S)[0]
(ROOT / 'report-script-check.js').write_text(script, encoding='utf-8')
print(f"Validated {len(ids)} accounts, {len(seen)} evidence records and {len(D['notIncluded'])} held entries; {'checked' if '--check' in sys.argv else 'built'} HTML/Markdown.")
