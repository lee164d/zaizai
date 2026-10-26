from __future__ import annotations
import argparse, hashlib, html, json, re
from datetime import datetime, timezone, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
def read():
    return json.loads((HERE / "observations.json").read_text(encoding="utf-8"))
def dt(x):
    return datetime.fromisoformat(x.replace("Z","+00:00"))
def esc(x):
    return str(x if x is not None else "未取得").replace("|","／").replace("\n"," ")
def num(x):
    return "未取得" if x is None else f"{x:,}" if isinstance(x,int) else str(x)
def ml(label,url):
    return f"[{esc(label)}]({url})"
def hl(label,url):
    return f'<a href="{html.escape(url,quote=True)}">{html.escape(str(label))}</a>'
def rows_ext(s):
    return [dict(r,account_id=p["account_id"]) for p in s.get("extension_panels",[]) for r in p["rows"]]
def registry(s):
    out={x["id"]:x for x in s["posts"]}
    out.update({x["id"]:x for x in rows_ext(s)})
    out.update({x["id"]:x for x in s["operator_sources"]})
    for n in s.get("personal_nodes",[]):
        out[n["id"]]=n
        for p in n.get("posts",[]): out[p["id"]]=p
    return out
def metrics(p):
    m=p.get("visible_metrics",p)
    return " / ".join(num(m.get(k)) for k in ("likes","bookmarks","reposts","replies","views"))
def nb(p):
    m=p.get('visible_metrics',p)
    return num(m.get('likes'))+'／'+num(m.get('bookmarks'))
def make(s):
    reg=registry(s)
    base=[p for p in s["posts"] if not p.get("pinned") and p["id"]!="D11"]
    rc=sum(len(p["items"]) for p in s.get("reply_observations",[]))
    completed=s.get("completed_at")
    elapsed=round((dt(completed)-dt(s["started_at"])).total_seconds()/60,1) if completed else None
    timing=f"报告封存：北京时间2026-10-26 11:31:28—{dt(completed).astimezone(timezone(timedelta(hours=8))).strftime('%H:%M:%S')}，共{elapsed}分钟，包含浏览、记录、整理与本地验证；GitHub提交核验随后完成，并非连续视频观看时长。" if completed else "北京时间11:31:28开始，原定13:31:28结束；当前是进行中的工作稿。"
    cite=lambda k: ml(k,reg[k]["url"]) if k in reg else ml(k,"EVIDENCE.md#"+k.lower())
    pair=lambda a,b: " vs ".join(nb(reg[x]) for x in (a,b))
    md=[
      "# 从 X 复核品牌与 KOL 的趋势跟进",
      "",
      "**品牌可以作为发现入口；更值得持续记录的是具体形式、参与者及其发布时间。** 本轮最有用的新来源，是一个公开按内容形式统计近期参与创作者的产品实现，同时也读到了批量复制、创作者组合、品牌反预期表达等不同实务路线。它们不能合并成一个已验证的高胜率公式。",
      "",
      f"2026-10-26｜{timing}",
      "",
      f"先定8个品牌入口，其中7个取得窗口内作品，共{len(base)}个非置顶前台位置。另有1条面板外发现、2条排除的置顶记录；定向延伸另读{len(rows_ext(s))}条地区／品牌卡片。{len(s['reply_observations'])}个详情讨论共{rc}条外部回复卡片（含2条额外抽读），不是{rc}位独立观众，层级与人口画像亦未全核。个人KOL证据主要是一位明确的科技创作者；低粉兴趣号、导购号另外列。",
      "",
      "每号最近10个前台位置是快筛上限，未完整穷尽10天。Netflix本组主要为UTC10月24—25日，其他账号覆盖更长；作者信息回复和同事件多帖不是独立决策。近期窗口固定为2026-10-16 03:31:28Z—2026-10-26 03:31:28Z。方法材料可更早，但逐项标日期；补看时新发布的日区1条另列。原站累计赞、藏、转、评、展示保留观察时点，不作独立受众、ROI或跟进净增量。",
      "",
      "## 本轮最值得保留的三个变化",
      "",
      "### 1. 可统计的对象可以是形式，不必只等一个准确的标签",
      "",
      f"{cite('O06')} 的作者自述共同创办Virlo；其[公开清单](https://virlo.ai/trends/?ref=deniz)在10月26日显示：",
      "",
      "| 公开列出的形式 | 近7天创作者数 | 相对前周显示 | 阶段标签 |",
      "|---|---:|---:|---|",
    ]
    for p in s["public_format_snapshot"]["items"][:6]:
        md.append(f'| {esc(p.get("name_zh",p["name"]))} | {p["creators_7d"]} | {esc(p["change_display"])} | {p["stage"]} |')
    md += [
      "",
      "这些是供应商在自身样本中的显示值，未独立复算，不是TikTok全量，更不是小红书数据。作者公开说明：目录先筛过存活形式，采集晚于发布数日；Fresh指新入库，而非刚在平台出现。最近时间段尚未收齐，不能机械比较柱高。完整分母、匹配误差、创作者经营独立性和具体阶段阈值尚未取得。",
      "",
      "它给出的“保留识别项／替换人物、场景或产品”与小红书的实际改写相容，但这属于包装识别层，不自动等于观众的情绪内核。同一句台词可以承接不同处境，同一音乐也不能保证同一种感受。",
      "",
      "既有[Peiyao风扇变装](https://www.xiaohongshu.com/explore/6ad74ec9000000002902c78c)存档确有吊扇封面，因当时缓冲未核全片，本次不宣称与清单示例完全同版。一条[原始示例](https://www.tiktok.com/@chadwick.fits/video/7696755794334846214)初始页面写明作者自称不用AI，随后遇验证码而跳过；供应商的AI转场描述不能替代具体制作事实。",
      "",
      "### 2. 多账号重叠，需要核查它们之间的关系",
      "",
      f"- {cite('D01')}明确引用[这条原视频](https://x.com/cinereditary/status/2112882197569089791)；其作者{cite('K00')}目前显示880粉丝，不能倒推爆文前粉丝量。可核的是引用关系及两条公开时间，尚不知道品牌何时发现、谁决策或有没有合作。",
      f"- {cite('JP09')}与{cite('JC01')}发布时间完全相同：2026-10-24 15:00:10Z。官方角色页面确认同一Sanrio体系；一条请大家点赞庆生，一条用角色口吻致谢。这是同一品牌日历接续，不计两个独立品牌追到趋势。",
      f"- {cite('O01')}的SoundMap执行者自述，把赢家形式跨小号复制，还会安排提问和置顶回复。因此可见的“好多小号在拍”“评论有人问是什么应用”，有时也可能来自组织化投放；不能仅凭外观判断自然需求。",
      "",
      "以上不意味着所有相似内容都是策划。独立采用、共同企划、品牌矩阵和关系未知分别保留，才能让时间线有解释力。",
      "",
      "### 3. 跟进只是一个机会条件，观众接住的东西需要逐帖读",
      "",
      "| 已核原帖 | 可见回复的具体对象 | 能保留的理解 |",
      "|---|---|---|",
      f"| {cite('D01')} 语言学习接影视角色 | 角色表白、语言学习自嘲、绿鸟人设，也有批评硬装熟 | 有连接点仍可能被部分观众拒绝；不估赞同或反感比例 |",
      f"| {cite('S10')} 问谁的作品可以全部不跳过 | 提名BTS、Jungkook、Michael Jackson，也有直接反驳 | 参与机会与粉丝归属可独立提供价值，不要求一个新梗 |",
      f"| {cite('R06')} Chiikawa联名商品 | 喜欢的角色配对、角色缺席、价格、已购体验 | 高互动可来自产品／IP本身，不全是外部玩法 |",
      f"| {cite('JP09')} 角色生日 | 已读7条都在庆祝，有人沿角色梦想祝福 | 已有关系与共同仪式；不能靠这几条确定用户画像 |",
      f"| {cite('N09')} 自家电影片段 | 怀旧、想要续集／美术书、自然发型呈现、问片名、批评宣传 | 一个总互动数承载不同动机，不能压成一种情绪 |",
      "",
      "## 品牌与个人对照：当前只能说到哪里",
      "",
      "| 同账号选取的作品 | 当次显示赞／藏 | 必须保留的不同条件 |",
      "|---|---:|---|",
      f"| Duolingo {cite('D03')} Apple Duo图片 / {cite('D01')}影视引用 | {pair('D03','D01')} | 图组与引用视频、事件背景、帖龄不同；图片并非已核普通周边售卖 |",
      f"| Sanrio {cite('R06')}联名商品 / {cite('R03')}朋友剧情 | {pair('R06','R03')} | 商品吸引力、IP和视频形式不同，不能算联名提升倍数 |",
      f"| iJustine {cite('KJ03')}Family Duo / {cite('KJ02')}发布活动vlog | {pair('KJ03','KJ02')} | 同产品事件中，个人生活展示与外链vlog的形式和任务不同 |",
      f"| 红茶花传 {cite('KT07')}买四瓶送包 / {cite('KT03')}新品口味 | {pair('KT07','KT03')} | 赠品与常规介绍、曝光和帖龄不同；不是单独热点效应 |",
      "",
      "iJustine目前显示1.7M粉、明确科技创作者身份；不能代表中国年轻女性或小红书1W—10W女性账号。pici是880粉兴趣源，Sanrio fan info JP明确为非官方联盟信息媒体，Iroom自述联盟购物策展。它们各有发现用途，不合并成个人生活型KOL面板。完整身份与取样范围在证据表。末段另核一个受保护的个人账号、701粉翻唱组合和199粉舞者，未补出同档生活KOL；其中共同NEON标签分别指声乐翻唱与自述双人舞，不能直接并为同一包装。",
      "",
      "两份执行自述也有不同任务：SoundMap用同形式跨小号铺开；"+cite("O04")+"反对堆相似口播，强调让创作者覆盖不同人群、形式和转化阶段。两者可以分别用于扩展已知形式与补充受众覆盖，尚无足够证据比较收益。作者写出的数量和效果不能当作普遍最优配置。",
      "",
      "案例汇编"+cite("O07")+"另用播放／粉丝、每千次播放互动和复制人数筛选作品。这些量可用于找异常表现，不能升级为销量或ROI；本轮未取得其380条原文件。",
      "",
      "中文方法对照"+cite("O08")+"主要面向个人服务获客，作者明确用演示账号。它的咨询／交付目标，与娱乐型IP的观看体验不同；不能因一份指南结构完整就当成实测品牌流程。",
      "",
      "## 与前轮小红书观察如何接起来",
      "",
      "前轮已经看到88VIP、淘小宝、JOY等把公共句式、动作和画面关系改写为自身版本；也有跟进低显示值、自有IP高显示值、同号赞藏方向不同的反例。本轮没有刷新那些小红书计数，继续以[原分层汇总](../brand-trend-synthesis-20261025/README.md)、[行业侧面核查](../brand-trend-panel-20261025/INDUSTRY_REVIEW.md)、[女性KOL续核](../female-kol-brand-tags-round2-20261025/README.md)为旧窗口证据。",
      "",
      "本轮建议只增加三个记录项：**具体形式；本次新参与者及其时间；这些参与者之间的关系。** 实际#仍负责带路；X缺#时，把引用／同句式／同画面单列，不能研究者补写成标签。评论继续用于解释反应。",
      "",
      "下一轮可以从原有固定账号的新帖开始，按具体形式找同窗采用，再回访是否新增参与者。把“刚入库”“刚发帖”“刚加入传播”“效果变好”四件事分开，才有条件验证早期发现。当前没有建立自动监控，没有确认最快品牌或初主升排行榜，也没有改变既有调查方法、角色和制作门槛。",
      "",
      "## 阅读范围与访问限制",
      "",
      "- 主体为X原站卡片、部分图片／视频画面、默认Relevant可见回复、具名作者完整文字。没有逐秒看完所有视频，也未把回复当随机样本；没有从头像推性别、国籍或年龄。",
      "- Virlo完整库与图表需登录，未进入；没有调用收费接口、安装连接器、购买或新增权限。它转述的Sprout等调查数字未核原报告，不在这里当人口事实引用。",
      "- Rachel Karten Q3 2026报告只读公开导言和目录，付费正文跳过；5月及2024方法观点明确作历史参照。Exa三次调用均因额度失败，没有取得其搜索结果。",
      "- 发现过已知符合日期的JOCHUM帖未被同标签日期检索召回；不把无结果解释为市场不存在。TikTok原始示例触发拼图，未解决或绕过。",
      "",
      "[逐帖、评论与来源](EVIDENCE.md) · [唯一事实底表](observations.json) · [验证结果](validation.json) · [生成器](build_report.py) · [独立网页文件（未做浏览器视觉预览）](index.html)",
      "",
      "仓库调查方法仍以[MARKET_RESEARCH.md](../../../MARKET_RESEARCH.md)为唯一权威；本报告是可复查观察，不是新的方法规范。"
    ]
    evidence=["# X品牌与KOL复核：证据索引","","本页由observations.json生成。赞／藏／转／评／展示为原站当次显示；未取得填未取得，缺项不补零。账户数不当独立品牌数，回复卡片数不当独立观众数。","","## 原入口及扩展账户","","| ID | 账号／粉丝显示 | 实际读取范围 |","|---|---|---|"]
    for a in s["accounts"]:
        evidence.append(f'| {a["id"]} | {ml(a["name"],a["url"])} · {esc(a.get("followers",{}).get("display"))} | {esc(a["reading_status"])} |')
    evidence += ["","## 原入口作品","","66条记录含2置顶排除及D11开放补证；冻结窗口前台位置为63条。不是66部完整看过的影片。",""]
    for a in s["accounts"]:
        pp=[p for p in s["posts"] if p["account_id"]==a["id"]]
        if not pp: continue
        evidence += [f'### {a["id"]} · {a["name"]}',"","| 原帖 | 发布时间原字段 | 赞／藏／转／评／展示 | 实际标题／概括与范围 |","|---|---|---:|---|"]
        for p in pp:
            label=p["id"]+("（置顶排除）" if p.get("pinned") else "（开放补证）" if p["id"]=="D11" else "")
            evidence.append(f'| <a id="{p["id"].lower()}"></a>{ml(label,p["url"])} | {esc(p.get("published_at") or p.get("published_display"))} | {metrics(p)} | {esc(p.get("caption"))} · {esc(p.get("reading_scope"))} |')
        evidence.append("")
    evidence += ["## 定向扩展","","与原8品牌样本分开；同品牌的不同账号不自动增加独立采用者。",""]
    for panel in s.get("extension_panels",[]):
        a=next(a for a in s["accounts"] if a["id"]==panel["account_id"])
        evidence += [f'### {a["id"]} · {a["name"]}',"",esc(panel.get("scope")),"","| 原帖 | 发布时间 | 赞／藏／转／评／展示 | 表达概括／实际# |","|---|---|---:|---|"]
        for p in panel["rows"]:
            evidence.append(f'| <a id="{p["id"].lower()}"></a>{ml(p["id"],p["url"])} | {esc(p["published_at"])} | {metrics(p)} | {esc(p["gist"])}；{esc(" ".join(p.get("hashtags",[])))}；{esc(p.get("window_status"))} |')
        evidence.append("")
    evidence += ["## 个人／信息节点","",""]
    for n in s.get("personal_nodes",[]):
        evidence += [f'<a id="{n["id"].lower()}"></a>',"",f'### {n["id"]} · {ml(n["name"],n["url"])}',"",f'身份／范围：{esc(n.get("identity"))}；{esc(n.get("role"))}；{esc(n.get("reading_scope") or n.get("recent_nonpinned_scope") or n.get("selection"))}',""]
        for k in ("original_url","source_post"):
            if n.get(k): evidence += [ml("来源作品",n[k]),""]
        evidence += [f'粉丝显示：{esc(n.get("followers",{}).get("display"))}',""]
        for p in n.get("posts",[]):
            evidence += [f'- <a id="{p["id"].lower()}"></a>{ml(p["id"],p["url"])} · {esc(p["caption"])} · {metrics(p)}']
        evidence.append("")
    evidence += ["## 可见回复卡片","","不声称已审每条原生parentId；下面保留实际逐帖阅读范围与角色不确定性。",""]
    for p in s.get("reply_observations",[]):
        evidence += [f'### {p["parent_id"]} · {len(p["items"])}条',"",f'排序／范围：{esc(p.get("sort"))}；{esc(p.get("scope"))}',""]
        for i,item in enumerate(p["items"],1):
            evidence.append(f'- {ml(str(i)+("（额外）" if item.get("open_extra") else ""),item["url"])}：{esc(item["gist"])}。角色：{esc(item.get("role","未核人口／经营身份"))}。')
        evidence += ["",f'解释：{esc(p.get("interpretation"))}',""]
    evidence += ["## 关系链","",""]
    for c in s.get("chains",[]):
        evidence += [f'<a id="{c["id"].lower()}"></a>',"",f'### {c["id"]} · {esc(c["type"])}',"",esc(c.get("fact")), "",esc(c.get("interpretation")),""]
    evidence += ["## 实务材料","",""]
    for o in s["operator_sources"]:
        evidence += [f'<a id="{o["id"].lower()}"></a>',"",f'### {o["id"]} · {ml(o.get("author") or o.get("person") or o["id"],o["url"])}',"",f'日期：{esc(o.get("published_at") or o.get("published_display") or o.get("date"))}；来源类型：{esc(o.get("source_type") or o.get("source_role"))}；阅读：{esc(o.get("reading_scope") or o.get("fact_scope"))}',""]
        for key in ("case_period","self_reported_metrics","observed_mechanisms","claims","limitations","not_adopted_claims","not_concluded","comparison_with_O01","boundaries","critical_reply"):
            if key in o: evidence += [f'**{key}**', "", "~~~json",json.dumps(o[key],ensure_ascii=False,indent=2),"~~~",""]
    evidence += ["## 公开形式清单","","供应商快照；尚未逐条复算创作者数／播放数。不是本轮原生TT或小红书趋势榜。","","| 形式 | 阶段 | 近7天作者 | 变化显示 | 保留／替换 |","|---|---|---:|---|---|"]
    for p in s["public_format_snapshot"]["items"]:
        evidence.append(f'| <a id="{p["id"].lower()}"></a>{p["id"]} {esc(p["name"])} | {p["stage"]} | {p["creators_7d"]} | {p["change_display"]} | {esc(p["keep"])} / {esc(p["swap"])} |')
        for j,url in enumerate(p.get("examples",[]),1): evidence.append(f'| {ml("示例"+str(j),url)} | 未完整原站核验 | | | |')
    evidence += ["","## 检索与中止分支","","| 查询ID | 平台／词 | 为什么查 | 得到什么／为何停 |","|---|---|---|---|"]
    for q in s["search_log"]:
        evidence.append(f'| {q.get("id","")} | {esc(q.get("surface"))} · {esc(q.get("query") or q.get("queries"))} | {esc(q.get("reason"))} | {esc(q.get("result") or q.get("status"))} |')
    evidence += ["","## 原例核查、付费限制与跨窗口对照","","~~~json",json.dumps({k:s.get(k) for k in ("native_example_checks","restricted_sources","crosschecks","linked_primary_sources","timestamp_corrections","late_kol_diagnostics")},ensure_ascii=False,indent=2),"~~~",""]
    e=lambda v:html.escape(str(v))
    h=["<!doctype html><html lang='zh-CN'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>",
       "<title>X品牌与KOL：本轮观察</title><style>body{margin:0;background:#f6f5f0;color:#202a2b;font:16px/1.75 system-ui,'Microsoft YaHei',sans-serif}main{max-width:1000px;margin:auto;padding:35px 24px 80px}h1{font-size:34px;line-height:1.3}h2{font-size:24px;margin-top:40px}h3{line-height:1.4}a{color:#146b70}small,.muted{color:#647071}.lead{font-size:20px;max-width:800px}.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.card,details{background:white;border:1px solid #dce1dc;border-radius:12px;padding:18px}.big{font-size:30px;font-weight:700}table{width:100%;border-collapse:collapse;background:white;margin:18px 0}th,td{padding:10px;border-bottom:1px solid #ddd;text-align:left;vertical-align:top}th{background:#e9eeea}nav a{display:inline-block;margin:6px 18px 6px 0}summary{cursor:pointer;font-weight:650}code{background:#edf0ed;padding:2px 4px}footer{margin-top:45px;color:#647071}.wrap{overflow:auto}@media(max-width:750px){.cards{grid-template-columns:1fr}main{padding:22px 17px}h1{font-size:28px}table{font-size:14px}}</style><main>",
       "<small>2026-10-26 · 小红书理解 → X侧面复核</small><h1>品牌是入口，具体形式和参与者是核验对象</h1>",
       "<p class='lead'>本轮新增：找到按内容形式统计近期参与作者的公开产品；核实了同一品牌的同步发布；看到品牌适配同时获得接话与排斥。发现路线可保留，主升和商业胜率尚未证成。</p>",
       "<p class='muted'>"+e(timing)+"</p>",
       "<nav>"+hl("短报告","README.md")+" "+hl("逐帖与评论","EVIDENCE.md")+" "+hl("事实底表","observations.json")+" "+hl("检查结果","validation.json")+"</nav>",
       f"<div class='cards'><div class='card'><div class='big'>8 → 7</div>预选品牌 → 有窗口内作品</div><div class='card'><div class='big'>{len(base)}</div>初始非置顶前台位置</div><div class='card'><div class='big'>{rc}</div>外部回复卡片，非独立人数</div></div>",
       "<h2>先看三个变化</h2><div class='cards'>"]
    for title,body,url in [
        ("按形式看扩散","Virlo公开页按近期参与创作者统计；新入库、平台首次出现、重新上升分别看。","https://x.com/densancar/status/2112914572134764832"),
        ("先核账号关系","Sanrio总号与角色号在同一秒庆生，属于同一品牌日历接续。","https://x.com/jo1xsanrio/status/2114009056268656826"),
        ("读观众实际接住什么","角色、粉丝归属、商品、赠品、怀旧及品牌反感，不能压成一个互动分数。","https://x.com/duolingo/status/2114072901787984015")]:
        h.append("<section class='card'><h3>"+hl(title,url)+"</h3><p>"+e(body)+"</p></section>")
    h+=["</div><h2>同号对照，不作因果排名</h2><div class='wrap'><table><tr><th>账号</th><th>作品与赞／藏</th><th>不同条件</th></tr>"]
    for name,ids,cond in [("Duolingo",["D03","D01"],"图组／影视引用、事件和帖龄"),("Sanrio",["R06","R03"],"联名商品／角色剧情"),("iJustine",["KJ03","KJ02"],"个人家庭展示／外链活动vlog"),("紅茶花伝",["KT07","KT03"],"赠品活动／新品口味介绍")]:
        cells=[]
        for k in ids:
            p=reg[k];m=p.get("visible_metrics",p)
            cells.append(hl(k,p["url"])+": "+e(num(m.get("likes")))+" / "+e(num(m.get("bookmarks"))))
        h.append("<tr><td>"+e(name)+"</td><td>"+"<br>".join(cells)+"</td><td>"+e(cond)+"</td></tr>")
    h+=["</table></div><h2>一个可回访的公开形式清单</h2><p>以下为供应商10月26日快照，不是平台全量。<b>Fresh是目录年龄，不能直接解释为市场初主升。</b></p><div class='wrap'><table><tr><th>形式</th><th>7天作者</th><th>变化</th><th>阶段</th></tr>"]
    for p in s["public_format_snapshot"]["items"][:6]:
        h.append("<tr><td>"+e(p.get("name_zh",p["name"]))+"</td><td>"+e(p["creators_7d"])+"</td><td>"+e(p["change_display"])+"</td><td>"+e(p["stage"])+"</td></tr>")
    h+=["</table></div><p>"+hl("公开原页","https://virlo.ai/trends/?ref=deniz")+" · 未登录完整库，未调用付费接口；采集延迟、覆盖和匹配误差未独立核验。</p><h2>理解边界</h2><p>一位明确的个人科技KOL不能代表小红书女性KOL；兴趣源和联盟信息媒体另列。没有据此做热度排行榜，没有推断最快品牌、目标女性占比或ROI。</p><p>下一轮只补：具体形式、本次新参与者及时间、彼此关系。实际#负责导航，评论解释回应；X缺标签时另记引用或同形式关系。</p>"]
    h+=["<details><summary>展开本轮账户读取范围</summary><div class='wrap'><table><tr><th>账号</th><th>读取范围</th></tr>"]
    for a in s["accounts"]: h.append("<tr><td>"+hl(a["name"],a["url"])+"</td><td>"+e(a["reading_status"])+"</td></tr>")
    h+=["</table></div></details><footer>数据由observations.json生成。记录、解释和创作选择分层；既有市场调查与角色契约不变。"+hl("完整证据","EVIDENCE.md")+"</footer></main></html>"]
    return {"README.md":"\n".join(md)+"\n","EVIDENCE.md":"\n".join(evidence)+"\n","index.html":"\n".join(h)+"\n"}

def validate(s, outputs):
    ids=[p["id"] for p in s["posts"]]
    assert len(ids)==len(set(ids))
    assert len(s["posts"])==66
    assert len([p for p in s["posts"] if p.get("pinned")])==2
    assert len([p for p in s["posts"] if not p.get("pinned") and p["id"]!="D11"])==63
    assert sum(len(x["items"]) for x in s["reply_observations"])==66
    assert len(s["public_format_snapshot"]["items"])==12
    reg=registry(s)
    known=set(reg)|{c["id"] for c in s["chains"]}|{q["id"] for q in s["search_log"]}|{x["id"] for x in s["public_format_snapshot"]["items"]}|{x["id"] for x in s.get("crosschecks",[])}
    for f in s.get("research_findings_draft",[]):
        assert set(f["supports"]) <= known, f["id"]
    for p in s["posts"]+rows_ext(s):
        assert p["url"].rstrip("/").split("/")[-1]==p["native_id"],p["id"]
        if p.get("published_at") and p in s["posts"] and not p.get("pinned"):
            assert dt(s["current_window"]["from"])<=dt(p["published_at"])<=dt(s["current_window"]["through"]),p["id"]
    for name,data in outputs.items():
        assert "\ufffd" not in data,name
    return {"status":"pass","source_sha256":hashlib.sha256((HERE/"observations.json").read_bytes()).hexdigest(),
      "initial_candidates":8,"active_initial_accounts":7,"base_frontend_positions":63,"excluded_pinned_rows":2,"open_extra_rows":1,
      "extended_cards":len(rows_ext(s)),"external_reply_cards":66,"public_format_cards":12,
      "checks":["unique base IDs","post-ID URL consistency","base native-time window where exact time available; edited E07 separate","scope counts","UTF-8","deterministic generated files"],
      "limitations":["link checks are structural/provenance checks, not a fresh HTTP liveness census","no native creator-count recomputation","comment hierarchy and independent people not fully audited"]}
def main():
    ap=argparse.ArgumentParser();ap.add_argument("--check",action="store_true");args=ap.parse_args()
    s=read();outputs=make(s);v=validate(s,outputs);outputs["validation.json"]=json.dumps(v,ensure_ascii=False,indent=2)+"\n"
    if args.check:
        bad=[k for k,text in outputs.items() if not(HERE/k).is_file() or (HERE/k).read_text(encoding="utf-8")!=text]
        if bad: raise SystemExit("stale: "+", ".join(bad))
        print(json.dumps(v,ensure_ascii=False))
    else:
        for k,text in outputs.items(): (HERE/k).write_text(text,encoding="utf-8",newline="\n")
        print(json.dumps(v,ensure_ascii=False))
if __name__=="__main__": main()

