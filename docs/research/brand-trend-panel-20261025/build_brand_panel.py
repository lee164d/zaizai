"""Normalize the local UI log and render the scoped 100-brand screening panel.

prepare uses the local raw session. render/--check need only observations.json.
No browser, network, or credential access. Raw screenshots and user comments stay local.
"""
from __future__ import annotations
import argparse
import collections
import html
import json
import re
from pathlib import Path
from urllib.parse import urljoin


def native_id(url):
    ids = re.findall(r"/([a-f0-9]{24})(?=[?/#]|$)", url or "")
    return ids[-1] if ids else None


def display_counts(p):
    base = p.get("countsDisplay") or p.get("counts") or {}
    return {k: str(base.get(k, p.get(k))) if base.get(k, p.get(k)) is not None else None
            for k in ("likes", "saves", "comments")}


def normalize(raw):
    accounts = {a["id"]: a for a in raw.get("accounts", [])}
    posts = {}
    for p in raw["posts"]:
        if p.get("positionMismatch"):
            continue
        nid = native_id(p.get("url")) or p.get("nativeId")
        fact = {"id": p["id"], "nativeId": nid, "platform": "小红书",
                "brand": p.get("brand"), "title": p.get("observedHeading") or p.get("title"),
                "url": p.get("url"), "canonicalUrl": f"https://www.xiaohongshu.com/explore/{nid}" if nid else None,
                "observedAt": p.get("observedAt"),
                "dateDisplay": p.get("dateText") or p.get("dateDisplay"),
                "windowStatus": p.get("windowStatus"), "countsDisplay": display_counts(p),
                "cardLikesDisplay": str(p["cardLikes"]) if p.get("cardLikes") is not None else None,
                "tags": list(dict.fromkeys(p.get("tags", []))),
                "ruleCandidateFamilies": p.get("tagFamilyCandidates", []),
                "reviewedFamilies": p.get("reviewedFamilies", []),
                "reviewedScope": p.get("reviewedScope"),
                "readScope": p.get("readScope") or p.get("readingScope") or p.get("format"),
                "postType": p.get("postType", "post")}
        # Curated paraphrases only. Do not export raw AX, full captions, comments, identities, addresses or images.
        detail = {k: p[k] for k in ("publicElements", "brandElements", "visualObserved", "interpretation",
                                    "emotionInterpretation", "boundary", "limits", "trendStatus") if p.get(k)}
        if detail:
            fact["curatedNotes"] = detail
        posts[p["id"]] = fact

    brands = []
    for s in raw["brandSamples"]:
        a = accounts.get(s.get("accountId"), {})
        followers = s.get("followersDisplay") or a.get("followersText")
        gate = s.get("qualification", {}).get("fansGate", "previously_checked")
        supplementary = gate == "not_pass" or bool(s.get("panelStatus"))
        sample = {"id": s["id"], "brandKey": s.get("brandKey", s["brand"]),
                  "accountName": s["brand"], "profileUrl": s.get("profileUrl") or a.get("url"),
                  "followersDisplay": followers, "followersGate": gate,
                  "companyBadgeObserved": s.get("qualification", {}).get("companyBadge"),
                  "identityBoundary": a.get("identityStatus") or s.get("qualification", {}).get("legalOperator"),
                  "corporateGroup": s.get("corporateGroup"),
                  "frozenAt": s.get("frozenAt") or s.get("observedAt"),
                  "status": "supplementary" if supplementary else "complete" if s.get("scanComplete") else "partial",
                  "annotation": raw.get("brandAnnotations", {}).get(s["id"], {}),
                  "summary": s.get("summary"), "finding": s.get("finding"), "boundary": s.get("boundary"),
                  "positions": []}
        read_by_rank = {r["rank"]: r for r in s.get("reads", [])}
        excluded = {e["rank"]: e for e in s.get("excludedItems", [])}
        items = s.get("items", [])
        if not items:
            # The first five manually recorded samples preserved postIds in position order.
            rank_by_post = {pid: posts.get(pid, {}).get("sampleRank") for pid in s.get("postIds", [])}
            available = iter(s.get("postIds", []))
            for rank in range(1, 11):
                if rank in excluded:
                    e = excluded[rank]
                    sample["positions"].append({"rank": rank, "status": "outside", "title": e.get("title"),
                                                "dateDisplay": e.get("dateText"), "url": e.get("url")})
                else:
                    pid = next(available, None)
                    if pid not in posts:
                        raise ValueError(f"{s['id']} position {rank} has no source")
                    sample["positions"].append({"rank": rank, "status": "read", "postId": pid})
        else:
            for rank, it in enumerate(items, 1):
                r, e = read_by_rank.get(rank, {}), excluded.get(rank)
                if e:
                    sample["positions"].append({"rank": rank, "status": "outside", "title": it["title"],
                                                "dateDisplay": e.get("dateText"), "url": e.get("url")})
                elif r.get("postId") in posts:
                    sample["positions"].append({"rank": rank, "status": "read", "postId": r["postId"]})
                else:
                    sample["positions"].append({"rank": rank, "status": "pending", "title": it["title"],
                                                "url": it.get("url"), "reason": "未读成功／验证阻断，未作为完成"})
        sample["insideCountDeclared"] = s.get("inWindowCount", 10 if s.get("completeTen") else None)
        sample["boundaryCountDeclared"] = s.get("boundaryCount", 0)
        brands.append(sample)

    result = {"schemaVersion": 1, "title": "小红书100品牌趋势面板｜进行中的观察",
              "startedAt": raw["startedAt"], "checkpointAt": max([p["observedAt"] for p in posts.values() if p.get("observedAt")] + [x["at"] for x in raw.get("accessBlocks", [])]),
              "timezone": "Asia/Shanghai", "target": raw["target"],
              "status": "awaiting_platform_verification" if raw.get("accessBlocks") else "in_progress",
              "scope": raw["scope"], "sampling": "目的性消费品牌面板；最新10条非置顶位置；近10天内容与边界、超窗分别列出。不是平台概率样本。",
              "completionDefinition": "10个位置已核对，不等于10条都在近期、全片播放或完整评论阅读。",
              "selectionBoundary": "同一品牌矩阵合并一个品牌。新账号优先从搜索中选名称对应、门槛合格的账号；传播主号、角色号和旗舰店任务可能不同，不据一个号概括全品牌。",
              "brands": brands, "posts": list(posts.values()),
              "candidateBrandPlan": raw.get("candidateBrandPlan", []),
              "corrections": raw.get("positionAudit", {}).get("mismatches", []) + raw.get("corrections", []),
              "accessBlocks": raw.get("accessBlocks", []),
              "sourceBoundary": ["原始AX、截图、完整正文和评论用户资料只存本地，不上传私库。", "工作用完整原帖链接与原生ID保留，链接以后失效只代表访问状态。",
                                 "原站累计赞藏不等于自然曝光、独立受众、转化或ROI。", "编辑日不代首发日；相对日期有取整误差，10-15边界单列。",
                                 "标签规则候选不等于已确认公共趋势；未识别不记作零跟进。", "100品牌目标尚未完成，当前交集不可称平台实时榜。"]}
    return result


def stats(d):
    main = [b for b in d["brands"] if b["status"] != "supplementary"]
    completed = {b["brandKey"] for b in main if b["status"] == "complete"}
    return {"target": d["target"]["count"], "completedBrands": len(completed),
            "attemptedBrands": len({b["brandKey"] for b in main}),
            "partialBrands": len({b["brandKey"] for b in main if b["status"] == "partial"} - completed),
            "observedPositions": sum(sum(p["status"] != "pending" for p in b["positions"]) for b in main),
            "pendingPositions": sum(sum(p["status"] == "pending" for p in b["positions"]) for b in main),
              "sourcePosts": len(d["posts"]),
              "sourcePostsWithMissingCounts": sum(any(v is None for v in p["countsDisplay"].values()) for p in d["posts"])}


def tag_rows(d):
    posts = {p["id"]: p for p in d["posts"]}
    tags = collections.defaultdict(lambda: {"brands": set(), "posts": set()})
    for b in d["brands"]:
        if b["status"] == "supplementary":
            continue
        for pos in b["positions"]:
            p = posts.get(pos.get("postId"))
            if not p or p.get("postType") == "outside_window_metadata":
                continue
            for t in p["tags"]:
                tags[t]["brands"].add(b["brandKey"])
                tags[t]["posts"].add(p["id"])
    return sorted(({"tag": t, "brands": sorted(v["brands"]), "posts": sorted(v["posts"], key=lambda x:int(x[1:]))}
                   for t, v in tags.items() if len(v["brands"]) >= 2), key=lambda r:(-len(r["brands"]),r["tag"]))


def cell(x):
    return str(x if x is not None else "未核").replace("|", "／").replace("\n", " ")


def render(d):
    st, posts = stats(d), {p["id"]: p for p in d["posts"]}
    rows = tag_rows(d)
    readme = [f"# {d['title']}", "", f"**目标100个；完成{st['completedBrands']}个、部分完成{st['partialBrands']}个。尚未完成，不是100品牌结论。**", "",
              f"本检查点累计核对{st['observedPositions']}个主样本位置，另有{st['pendingPositions']}处待补。小红书出现滑块安全验证，未操作验证码。",
              "", "[逐品牌与最近10条](BRANDS.md) · [重复标签与来源](TAGS.md) · [事实数据](observations.json)", "",
              "本目录是事实与探索性观察记录，不构成新方法规范；方法仍以[MARKET_RESEARCH.md](../../../MARKET_RESEARCH.md)为准。接续[此前标签链观察](../kol-tag-trends-20261024/README.md)。本轮依用户最新指示先扩100品牌，暂不做在在适配。", "",
              f"读取时点：{d['startedAt']} 至 {d['checkpointAt']}；100品牌扩展授权时点：{d['target'].get('authorizedAt', '见记录')}。原定时长已被“不限时”替代。",
              "", f"原帖事实记录{st['sourcePosts']}份，包含主样本和先前开放发现池，不能当成主面板近期帖总数；其中{st['sourcePostsWithMissingCounts']}份至少一项详情计数缺失。未缺失的卡片赞数另存，不冒充详情读数。", "",
              "## 目前能看到什么", "",
              "- 品牌公共玩法、自有活动、产品宣传和常青互动混排。不能从已挑出的爆款推断最新10条都在追趋势。",
              "- 角色号、主号、旗舰店的任务不同。例如花洛莉亚副号曾接飞车，主号这批集中唇妆；所选泡泡玛特号是旗舰店。",
              "- 最新10条覆盖的日数不等。三养和茶百道密集更新，较早的同窗热点可能已被挤出10条；酵色和OPPO则有大量超窗位置。",
              "- 同词不等于同形式。橘朵和珀莱雅的“不烧心”借用与RIO正文的“立规矩”结构，证据层次不同。",
              "- 跟进时间值得记，但目前只有公开日期与编辑标记，不能排获知速度或宣称谁最早发起。", "",
              "## 接下来如何继续", "", "先补可口可乐和酵色未读位置，再沿已冻结名单扩展至100个不同品牌。原名单及实际已读位置保留，不用成功品牌替换失败记录。",
              "", "跨品牌比较先核具体玩法、来源独立性与时间，再筛反复较早采用多种玩法的账号。当前只是发现机制的观察草稿，不修改仓库市场研究规范，不进入在在设计。", "",
              "## 边界", "", *[f"- {v}" for v in d["sourceBoundary"]], "",
              "生成检查：`python build_brand_panel.py render --input observations.json --output . --check`。", ""]

    brands_md = ["# 品牌与10条位置", "", "完成指10个非置顶位置已核；近窗数量沿用逐帖日期核查，日期边界不填进近期计数。点击账号名回原主页，展开具体作品。", "",
                 "| 品牌／账号 | 粉丝展示 | 状态 | 近窗／边界 | 此批内容主线 |", "| --- | ---: | --- | --- | --- |"]
    for b in d["brands"]:
        label = f"[{b['brandKey']} · {b['accountName']}]({b['profileUrl']})" if b.get("profileUrl") else b["accountName"]
        status = {"complete":"10位置已核", "partial":"部分待补", "supplementary":"补充矩阵，不计100"}[b["status"]]
        dominant = b["annotation"].get("dominant") or b.get("finding") or "待汇总"
        brands_md.append(f"| {label} | {cell(b['followersDisplay'])} | {status} | {cell(b['insideCountDeclared'])}／{cell(b['boundaryCountDeclared'])} | {cell(dominant)} |")
    brands_md += ["", "## 原帖索引", ""]
    for b in d["brands"]:
        brands_md += [f"<details><summary>{b['id']} · {html.escape(b['brandKey'])} · {html.escape(b['accountName'])}</summary>", "",
                      f"冻结/观察：{b['frozenAt']}。身份边界：{cell(b.get('identityBoundary'))}。", "",
                      f"具体公共形式：{cell(b['annotation'].get('observedPublicForm') or b.get('finding'))}", "",
                      f"限制：{cell(b['annotation'].get('limit') or b.get('boundary'))}", "",
                      "| 位置 | 原帖 | 日期展示 | 赞／藏／评 | 实际标签 |", "| ---: | --- | --- | --- | --- |"]
        for pos in b["positions"]:
            p = posts.get(pos.get("postId"))
            if p:
                counts = "／".join(cell(p["countsDisplay"].get(k)) for k in ("likes", "saves", "comments"))
                brands_md.append(f"| {pos['rank']} | [{p['id']} · {cell(p['title'])}]({p['url']}) | {cell(p['dateDisplay'])} | {counts} | {cell('、'.join('#'+t for t in p['tags'])) or '无可见标签'} |")
            else:
                title = f"[{cell(pos.get('title'))}]({pos['url']})" if pos.get("url") else cell(pos.get("title"))
                brands_md.append(f"| {pos['rank']} | {title} | {cell(pos.get('dateDisplay'))} · {'超窗，仅核日期' if pos['status']=='outside' else '未读成功'} | 未入比较 | — |")
        brands_md += ["", "</details>", ""]

    tags_md = ["# 已读主样本中的重复标签", "", "这是当前已读范围的字面交集，不是趋势TOP榜。不同消费品牌可能属于同一生态，重复标签也可能是泛词、活动、自有品牌或旧形式。未读位置和超窗作品不补入。", "",
               "| 实际标签 | 不同品牌数 | 品牌 | 原帖来源 |", "| --- | ---: | --- | --- |"]
    for r in rows:
        links = "、".join(f"[{pid}]({posts[pid]['url']})" for pid in r["posts"])
        tags_md.append(f"| #{cell(r['tag'])} | {len(r['brands'])} | {cell('、'.join(r['brands']))} | {links} |")
    tags_md += ["", "## 需要语境核对的例子", "",
                "- “抽象”跨多个品牌，但太宽，不能直接作一个可执行玩法。",
                "- 词语缺席不代表形式缺席：淘小宝宝盒与RIO小暖酒正文复用了规矩句式，但未必带相同标签。",
                "- 词语相同不代表完整同构：橘朵的选色、珀莱雅的选面膜仅借“不烧心”口吻，不能直接算完整舞蹈或视频模板复刻。",
                "- “能飞”卫星新闻与曲面公路飞车、“冰”歌词与规矩不烧心分别处理。",
                "- 暂不计算首发滞后、近期增速或品牌ROI。日期分辨率与覆盖尚不足。", ""]
    h = ['<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>100品牌观察｜进度</title>',
         '<style>body{max-width:1100px;margin:40px auto;padding:0 22px;font:16px/1.7 system-ui;color:#25313a;background:#f8fafb}h1{font-size:28px}small{color:#677}table{border-collapse:collapse;width:100%;background:white}td,th{padding:10px;border-bottom:1px solid #ddd;text-align:left}a{color:#175b91}details{margin:12px 0;padding:12px;background:white}summary{cursor:pointer;font-weight:600}.progress{font-size:28px;font-weight:bold}nav{margin:20px 0}</style>',
         '<h1>小红书100品牌趋势面板</h1>',f'<p class="progress">{st["completedBrands"]} / 100 完成 · {st["partialBrands"]} 个部分完成</p>',
         '<p>安全验证阻断后续读取。这里是中途检查点，未完成的品牌没有计入完成数。</p>',
         '<nav><a href="BRANDS.md">全部逐帖链接</a> · <a href="TAGS.md">重复标签</a> · <a href="observations.json">事实JSON</a></nav>',
         '<p>先看每个品牌最新10条里在做什么，再比较共同形式。完成只代表10个位置核对；不等于全片或全评论已读，也不等于10条均在近10天。</p>',
         '<table><tr><th>品牌 / 账号</th><th>粉丝</th><th>状态</th><th>这批内容</th></tr>']
    for b in d["brands"]:
        ann=b["annotation"]
        state_label={"complete":"10位置已核","partial":"部分待补","supplementary":"补充矩阵"}[b["status"]]
        h.append(f'<tr><td><a href="{html.escape(b.get("profileUrl") or "#",quote=True)}">{html.escape(b["brandKey"])}</a><br><small>{html.escape(b["accountName"])}</small></td><td>{html.escape(str(b.get("followersDisplay") or "未核"))}</td><td>{html.escape(state_label)}</td><td>{html.escape(ann.get("dominant") or b.get("finding") or "待汇总")}</td></tr>')
    h.append('</table><h2>具体作品</h2>')
    for b in d["brands"]:
        h.append(f'<details><summary>{html.escape(b["brandKey"])}：查看10个位置</summary><p>{html.escape(b["annotation"].get("limit") or b.get("boundary") or "")}</p><ol>')
        for pos in b["positions"]:
            p=posts.get(pos.get("postId"))
            if p:
                h.append(f'<li><a href="{html.escape(p["url"],quote=True)}">{html.escape(p["title"] or p["id"])}</a> <small>{html.escape(p["dateDisplay"] or "日期未核")} · 赞/藏/评 {html.escape(" / ".join(cell(p["countsDisplay"].get(k)) for k in ("likes","saves","comments")))}</small><br>{html.escape(" ".join("#"+t for t in p["tags"]))}</li>')
            else:
                h.append(f'<li>{html.escape(pos.get("title") or "未读")} <small>{html.escape(pos["status"])} {html.escape(pos.get("dateDisplay") or "")}</small></li>')
        h.append('</ol></details>')
    h.append('<p>原始截图和完整正文留在本地。原站累计赞藏不能直接归因为跟进效果；不是实时全站趋势榜。</p></html>')
    return {"README.md":"\n".join(readme),"BRANDS.md":"\n".join(brands_md),"TAGS.md":"\n".join(tags_md),"index.html":"\n".join(h),"stats.json":json.dumps(st,ensure_ascii=False,indent=2)+"\n"}


def validate(d):
    ids=[p["id"] for p in d["posts"]]
    assert len(ids)==len(set(ids)), "duplicate case IDs"
    native_ids=[p["nativeId"] for p in d["posts"]]
    assert len(native_ids)==len(set(native_ids)), "duplicate platform post IDs"
    pids=set(ids)
    for b in d["brands"]:
        assert len(b["positions"])==10, (b["id"],"not ten enumerated positions")
        assert [p["rank"] for p in b["positions"]]==list(range(1,11))
        if b["status"]=="complete":
            assert all(p["status"]!="pending" for p in b["positions"])
        assert all(p.get("postId") in pids for p in b["positions"] if p.get("postId"))
    assert stats(d)["completedBrands"]<=d["target"]["count"]
    serialized=json.dumps(d,ensure_ascii=False)
    assert 'container noteContainer' not in serialized, "raw AX leaked"
    assert 'bodyExcerpt' not in serialized and 'rawEvidenceFile' not in serialized
    for p in d["posts"]:
        assert p["url"].startswith('https://www.xiaohongshu.com/'),p["id"]
        assert p["nativeId"]==native_id(p["url"]),p["id"]


_normalize_v1, _render_v1, _validate_v1 = normalize, render, validate


def normalize(raw):
    """Keep both actual reading designs; a screened card is never a read detail."""
    import copy
    staged=copy.deepcopy(raw)
    for s in staged['brandSamples']:
        s['scanComplete']=bool(s.get('screenComplete',s.get('scanComplete')))
        if s.get('excludeFromTarget'):
            s['panelStatus']=s.get('panelStatus') or '资格未确认，不纳入100'
    d=_normalize_v1(staged)
    original={s['id']:s for s in raw['brandSamples']}
    for b in d['brands']:
        s=original[b['id']]
        if b.get('profileUrl'):
            b['profileUrl']=urljoin('https://www.xiaohongshu.com',b['profileUrl'])
        b['readingDesign']=s.get('readMode','previous_ten_detail_attempts')
        b['accountBoundary']=s.get('brandBoundary')
        b['exclusionReason']=s.get('panelStatus') if b['status']=='supplementary' else None
        b['selectedDetailAttempted']=s.get('selectedDetailAttempted',0)
        decisions={x['rank']:x for x in s.get('screenDecisions',[])}
        for pos in b['positions']:
            if pos.get('url'):
                old_href=pos['url']
                pos['url']=urljoin('https://www.xiaohongshu.com',old_href)
                if old_href!=pos['url']:
                    pos['observedHref']=old_href
            it=(s.get('items') or [{}]*10)[pos['rank']-1]
            de=decisions.get(pos['rank'],{})
            if pos['status']=='pending' and s.get('screenComplete'):
                pos['status']='screen_only'
                pos.pop('reason',None)
            pos['cardLikesDisplay']=str(it['cardLikes']) if it.get('cardLikes') is not None else None
            pos['screenCode']=de.get('screenCode','previous_detail_design')
            pos['screenReason']=de.get('screenReason')
            if pos['status']=='screen_only':
                pos.update(dateDisplay=None,tags=None,metadataBoundary='未点入；日期、实际标签、收藏和评论未核')
        if not b['annotation'] and s.get('screenDecisions'):
            count=collections.Counter(x['screenCode'] for x in s['screenDecisions'])
            b['annotation']={'dominant':f"前台预筛：{count['obvious_own_marketing']}条明确自有营销，{count['public_form_candidate']}条公共形式候选，其余仅卡片待定",
                             'limit':'这是前台判断，不是全部详情编码；营销正文也可能嵌有热点，未读不当零跟进。'}
    active_blocks=[x for x in raw.get('accessBlocks',[]) if not x.get('resolvedAt')]
    d.update(schemaVersion=2,title='小红书100品牌快筛｜结果与发现线索',status='screening_complete' if not active_blocks else 'verification_pending',
             checkpointAt=raw.get('screeningCompletedAt') or d['checkpointAt'],
             sampling='目的性消费品牌/服务品牌入口；每号10个非置顶前台位置。同品牌矩阵合并；不同服务品牌可能来自同一经营生态。非概率抽样。',
             completionDefinition='完成指10个前台位置已筛，不是1000条详情、完整封面或评论已读。',
             visualBoundary=raw.get('visualBoundary'),familyReviews=raw.get('familyReviews',[]),
             familyRelations=raw.get('familyRelations',[]),nodeCandidates=raw.get('nodeCandidates',[]),
             synthesis=raw.get('synthesis',{}),followupAttempts=raw.get('followupAttempts',[]),
             readDesignChanges=raw.get('steering',[]),checkpoints=raw.get('checkpoints',[]))
    d['sourceBoundary']=[x for x in d['sourceBoundary'] if '尚未完成' not in x]+[
        '前33品牌逐条尝试详情/核日期；后67品牌按用户新指示先筛明显营销，只选择公共形式候选点入，两阶段不当统一详情采用率。',
        '仅卡片营销判断不等于已证明无热点成分，未读标签不是0。',
        '最新10条不等于最近10天；具体时间线仅用已核日期，并分原站非编辑标记日期、仅编辑日期及边界。',
        '所选账号含角色号、传播号、旗舰店和购物业务号；一个账号不能代表全品牌矩阵。',
        '本次品牌复用不等于全站初主升、受众认同、内部选题模型或商业回报已经证实。']
    return d


def stats(d):
    main=[b for b in d['brands'] if b['status']!='supplementary']
    old=[b for b in main if b.get('readingDesign')!='cover_title_then_selective_detail']
    new=[b for b in main if b.get('readingDesign')=='cover_title_then_selective_detail']
    selected=sum(b.get('selectedDetailAttempted',0) for b in new)
    return {'target':d['target']['count'],'completedBrands':len({b['brandKey'] for b in main if b['status']=='complete'}),
            'attemptedBrands':len({b['brandKey'] for b in main}),'partialBrands':sum(b['status']=='partial' for b in main),
            'screenedPositions':sum(len(b['positions']) for b in main),'accountRecords':len(d['brands']),
            'excludedOrSupplementaryAccountRecords':len(d['brands'])-len(main),
            'previousDetailDesignBrands':len(old),'selectiveDesignBrands':len(new),
            'selectedDetailAttempts':selected,'targetedFollowupAttempts':len(d.get('followupAttempts',[])),
            'detailOrDatePositionAttempts':len(old)*10+selected+len(d.get('followupAttempts',[])),
            'detailSourcePositions':sum(bool(p.get('postId')) for b in main for p in b['positions']),
            'outsideDateOnlyPositions':sum(p['status']=='outside' for b in main for p in b['positions']),
            'screenOnlyPositions':sum(p['status']=='screen_only' for b in main for p in b['positions']),
            'observedPositions':sum(p['status']!='screen_only' for b in main for p in b['positions']),
            'pendingPositions':sum(p['status']=='pending' for b in main for p in b['positions']),
            'sourcePosts':len(d['posts']),
            'sourcePostsWithMissingCounts':sum(any(v is None for v in p['countsDisplay'].values()) for p in d['posts']),
            'sourcePostsWithMissingDates':sum(not p['dateDisplay'] for p in d['posts'])}


def family_metrics(d,f):
    posts={p['id']:p for p in d['posts']}
    owners={pos['postId']:b['brandKey'] for b in d['brands'] if b['status']!='supplementary'
            for pos in b['positions'] if pos.get('postId')}
    by_brand=collections.defaultdict(list)
    for pid in f['refs']:
        if pid in owners:
            by_brand[owners[pid]].append(pid)
    nonedit={b for b,ids in by_brand.items() if any('编辑于' not in (posts[i]['dateDisplay'] or '') for i in ids)}
    return {'brands':sorted(by_brand),'brandCount':len(by_brand),'nonEditedDateBrands':len(nonedit),
            'editedOnlyBrands':len(set(by_brand)-nonedit),'mainRefs':[i for ids in by_brand.values() for i in ids]}


def stamp(iso):
    from datetime import datetime,timedelta,timezone
    return datetime.fromisoformat(iso.replace('Z','+00:00')).astimezone(timezone(timedelta(hours=8))).strftime('%Y-%m-%d %H:%M')


def render(d):
    # Keep the verbatim tag intersection; semantic grouping is separately reviewed.
    outputs=_render_v1(d)
    st=stats(d); posts={p['id']:p for p in d['posts']}; brands={b['id']:b for b in d['brands']}
    main=[b for b in d['brands'] if b['status']!='supplementary']
    link=lambda pid:f"[{pid} · {cell(posts[pid]['brand'])}｜{cell(posts[pid]['title'])}]({posts[pid]['url']})"
    top=d.get('familyReviews',[])[:4]
    readme=['# 小红书100品牌快筛', '',
       f"**已完成{st['completedBrands']}个消费品牌／服务品牌、{st['screenedPositions']}个非置顶前台位置。不是1000条详情全部读完。**",'',
       '[行业侧面理解](INDUSTRY_REVIEW.md) · [先看复用线索](FAMILIES.md) · [账号入口与100品牌表](BRANDS.md) · [原始标签交集](TAGS.md) · [事实JSON](observations.json)','',
       '## 最值得保留的结果','',
       '| 复用线索 | 主面板已见品牌 | 非编辑标记日期／仅编辑日期 | 具体怎样接回品牌 |',
       '| --- | ---: | ---: | --- |']
    for f in top:
        m=family_metrics(d,f)
        readme.append(f"| [{f['name']}](FAMILIES.md#{f['id']}) | {m['brandCount']} | {m['nonEditedDateBrands']}／{m['editedOnlyBrands']} | {cell(f['summary'])} |")
    readme += ['', '数字是本次选读中已找到引用的品牌数，不是平台占比、独立经营机构数或趋势增速；四组不互斥。仅编辑日不能证明近10天首次采用。边界、旧帖与补充池另列。','',
       '## 这轮形成的发现思路','',
       '1. **先选对具体账号。** 品牌名扩入口；角色／人格传播号、产品主号、旗舰店、业务号承担的任务不同。不要由一个店铺号推断整个品牌。',
       '2. **先快筛，再核具体形式。** 明确自家营销跳过；具名音乐、动作、画面关系或完整句式才进入候选。实际#与无标签的正文引用同时保留。',
       '3. **横看多个品牌，再核时间。** 同标签可以不同内容，无共同标签也可能共用结构；同生态、同场联动、同一活动连发分别标注。最新10条会被密集宣发挤掉较早跟进。',
       '4. **回访候选号，观察新增采用。** 本轮能筛出可复查的商业复用线索；长期谁更早、是否初主升，需要同面板后续新增与更精确日期，不能由这一次排速度冠军。','',
       '这是观察后的工作建议，未改写[MARKET_RESEARCH.md](../../../MARKET_RESEARCH.md)唯一方法规范；本轮不做在在适配、不生成新作品、不创建自动监控。','',
       '## 到底看了多少','',
       f"- {st['previousDetailDesignBrands']}品牌：逐条尝试10条详情或核日期；{st['selectiveDesignBrands']}品牌：按用户新指示，封面／标题先筛，只打开{st['selectedDetailAttempts']}个候选位置，另有{st['targetedFollowupAttempts']}次跨品牌定向补证。",
       f"- 共{st['detailOrDatePositionAttempts']}次详情／核日期位置尝试。{st['screenOnlyPositions']}个位置只保留前台；日期、实际标签与收藏未核，未填0。",
       f"- 原帖事实记录{st['sourcePosts']}份，含此前开放发现池，不能直接当主面板近期帖总数。至少一项详情计数缺失{st['sourcePostsWithMissingCounts']}份，日期缺失{st['sourcePostsWithMissingDates']}份。",
       f"- 另保留{st['excludedOrSupplementaryAccountRecords']}份补充／资格未确认账号，不计入100个。门槛失败、同名个人和搜索失败没有用成功账号覆盖。",
       f"- 记录跨度：{stamp(d['startedAt'])} 至 {stamp(d['checkpointAt'])}，北京时间，包含等待、验证和间隔，**不是连续有效浏览时长**。",'',
       d.get('visualBoundary') or '', '',
       '## 仍不能下什么结论','',
       '- 不能据此说所有品牌必须追热点，或品牌内部一定用了某个严谨选题模型。内部来源、投放、转化和ROI未取得。',
       '- 卡片赞数、详情赞藏、抽奖和代言粉丝语境分开。跳过营销详情后，不能再假装有完整“跟进／不跟进”赞藏实验。',
       '- 本轮评论未系统读取，不能由品牌表达代替目标女性的真实感受或人口构成。',
       '- 这是目的性入口调查，账号分工和读取方式不同，不能算全站趋势采用率。','',
       '本目录接续[此前标签链记录](../kol-tag-trends-20261024/README.md)。生成检查：`python build_brand_panel.py render --input observations.json --output . --check`。','']
    outputs['README.md']='\n'.join(readme)

    fm=['# 复用线索、原帖与时间证据','','这里只说本次可定位的引用。并非全站热榜，分组并非互斥，未证实初主升或同一音频。','']
    for f in d.get('familyReviews',[]):
        m=family_metrics(d,f)
        fm += [f'<a id="{f["id"]}"></a>',f"## {f['name']}",'',f"状态：`{f['status']}`。主面板已见{m['brandCount']}个品牌：{'、'.join(m['brands'])}。",'',f['summary'],'',f"边界：{f['boundary']}",'',
               '| 来源 | 原站日期展示 | 详情赞／藏／评 | 实际标签 | 阅读／复核范围 |','| --- | --- | --- | --- | --- |']
        for pid in f['refs']:
            p=posts[pid]
            counts='／'.join(cell(p['countsDisplay'].get(k)) for k in ('likes','saves','comments'))
            fm.append(f"| {link(pid)} | {cell(p['dateDisplay'])} | {counts} | {cell('、'.join('#'+t for t in p['tags'])) or '无可见／未核，见阅读范围'} | {cell(p.get('reviewedScope') or p.get('readScope'))} |")
        for key,label in [('supplementaryRefs','面板外补证，不移动到最新10条分母'),('boundaryRefs','日期边界，不计上表当前组'),('possibleRefs','疑似，未计此组'),('notEquivalentRefs','不能等同的反例')]:
            if f.get(key): fm += ['',label+'：'+'；'.join(link(pid) for pid in f[key])+'。']
        for e in f.get('historicalEvidence',[]):
            fm += ['',f"历史线索：[{cell(e['title'])}]({e['url']})，{e['dateDisplay']}；{e['readingScope']}。"]
        fm.append('')
    fm += ['## 时间解释','','原站未标编辑的日期按界面保留，也有相对天数取整。编辑日期只给编辑证据，不能代首次发布。最新10条不是完整10天历史，最早已见帖也不是品牌首次采用。没有完整事件锚、同窗全覆盖和后续增量，不排获知／决策速度。','']
    outputs['FAMILIES.md']='\n'.join(fm)

    bm=['# 账号入口与100品牌记录','','## 可继续回访的入口','','以下按本次记录顺序列出，不是速度或商业胜率排名；同生态账号不是独立扩散来源。','',
        '| 品牌／具体账号 | 为什么保留 | 原帖 |','| --- | --- | --- |']
    for n in d.get('nodeCandidates',[]):
        b=brands[n['sampleId']]
        bm.append(f"| [{b['accountName']}]({b['profileUrl']}) | {cell(n['reason'])} | {'、'.join(link(pid) for pid in n['refs'])} |")
    bm += ['','## 全部账号','','前台完成与详情读取分开；卡片判断是预筛意见，不是读完后的采用率。','',
           '| 品牌／账号 | 粉丝展示 | 读取方式 | 本批内容／限制 |','| --- | ---: | --- | --- |']
    for b in d['brands']:
        mode=('前台10条，选读'+str(b.get('selectedDetailAttempted',0))+'条') if b['readingDesign']=='cover_title_then_selective_detail' else '10位置逐条详情／核日期'
        if b['status']=='supplementary': mode='未纳入100：'+cell(b.get('exclusionReason'))
        text=b['annotation'].get('dominant') or b.get('finding') or '待汇总'
        if b.get('accountBoundary'): text+='；'+b['accountBoundary']
        bm.append(f"| [{b['brandKey']} · {b['accountName']}]({b['profileUrl']}) | {cell(b['followersDisplay'])} | {cell(mode)} | {cell(text)} |")
    bm += ['','## 逐条卡片与详情来源','']
    for b in d['brands']:
        bm += [f"<details><summary>{b['id']} · {html.escape(b['brandKey'])} · {html.escape(b['accountName'])}</summary>",'',
               f"观察/冻结：{b['frozenAt']}。身份：{cell(b.get('identityBoundary'))}；企业标识观察={b.get('companyBadgeObserved')}，未额外核运营法人。",'',
               '| 位置 | 卡片／原帖 | 卡片赞 | 详情赞／藏／评 | 日期／读取范围 | 实际# |','| ---: | --- | ---: | --- | --- | --- |']
        for pos in b['positions']:
            p=posts.get(pos.get('postId'))
            if p:
                title=link(p['id']); date=cell(p['dateDisplay'])+'；详情或局部已读'
                tags='、'.join('#'+t for t in p['tags']) or '无可见标签／按记录'
            else:
                title=f"[{cell(pos.get('title'))}]({pos['url']})" if pos.get('url') else cell(pos.get('title'))
                date=(cell(pos.get('dateDisplay'))+'；超窗仅核日期') if pos['status']=='outside' else '仅前台；日期/标签/收藏未核'
                tags='未核'
            counts='／'.join(cell(p['countsDisplay'].get(k)) for k in ('likes','saves','comments')) if p else '未核'
            bm.append(f"| {pos['rank']} | {title} | {cell(pos.get('cardLikesDisplay'))} | {counts} | {date} | {cell(tags)} |")
        bm += ['',f"预筛限制：{cell(b['annotation'].get('limit') or b.get('boundary'))}",'','</details>','']
    outputs['BRANDS.md']='\n'.join(bm)

    css='body{max-width:1180px;margin:36px auto;padding:0 24px;background:#f7f8fa;color:#24313a;font:15px/1.65 system-ui}h1{font-size:30px}h2{margin-top:34px}a{color:#196294}table{width:100%;border-collapse:collapse;background:white}td,th{padding:10px;border-bottom:1px solid #e5e8eb;text-align:left;vertical-align:top}small{color:#667}details{background:white;padding:12px;margin:10px 0}summary{cursor:pointer;font-weight:650}.metrics,.forms{display:flex;gap:14px;flex-wrap:wrap}.metric,.form{background:white;border:1px solid #e0e4e8;border-radius:12px;padding:16px;flex:1;min-width:150px}.num{font-size:30px;font-weight:750}input,button{font:inherit;padding:8px 12px;border:1px solid #ccc;border-radius:6px}button{cursor:pointer;background:white}.warning{border-left:4px solid #bd8738;padding:12px;background:#fff7e7}.hide{display:none}nav{margin:18px 0}li{padding:4px 0}'
    page=['<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>100品牌快筛</title><style>'+css+'</style>',
          '<h1>100品牌快筛：看到了什么</h1><p>品牌／服务品牌合并矩阵计数。观察入口，不是全站榜、速度榜或ROI报告。</p><div class="metrics">',
          f'<div class="metric"><div class="num">{st["completedBrands"]}</div>品牌入口完成</div><div class="metric"><div class="num">{st["screenedPositions"]}</div>非置顶前台位置</div><div class="metric"><div class="num">{st["previousDetailDesignBrands"]} / {st["selectiveDesignBrands"]}</div>逐条查看 / 快筛选读品牌</div></div>',
          '<nav><a href="README.md">结果说明</a> · <a href="INDUSTRY_REVIEW.md">行业侧面理解</a> · <a href="FAMILIES.md">形式与时间证据</a> · <a href="BRANDS.md">完整原帖索引</a> · <a href="TAGS.md">实际标签</a> · <a href="observations.json">事实JSON</a></nav>',
          f'<p class="warning">不是1000条详情全部读完。后{st["selectiveDesignBrands"]}个品牌按用户新规则跳过明显自家营销，只打开{st["selectedDetailAttempts"]}个候选位置，另{st["targetedFollowupAttempts"]}次定向补证。未读日期与标签不记0；编辑日不当首发。</p>',
          '<h2>四条清楚的复用线索</h2><div class="forms">']
    for f in top:
        m=family_metrics(d,f)
        page.append(f'<div class="form"><strong>{html.escape(f["name"])}</strong><div class="num">{m["brandCount"]}</div><small>主面板品牌已见引用 · 非平台占比</small><p>{html.escape(f["summary"])}</p><a href="#family-{f["id"]}">查看原帖与日期</a></div>')
    page += ['</div><h2>四组原帖</h2><p>按组展开；计数为观察时公开累计值，缺失不填0。编辑日不能当首次跟进日；四组会重叠。</p>']
    for f in top:
        page.append(f'<details id="family-{f["id"]}"><summary>{html.escape(f["name"])}</summary><p>{html.escape(f["boundary"])}</p><ol>')
        for pid in f['refs']:
            p=posts[pid]; counts=' / '.join(cell(p['countsDisplay'].get(k)) for k in ('likes','saves','comments'))
            page.append(f'<li><a href="{html.escape(p["url"],quote=True)}">{html.escape(str(p["brand"]))}｜{html.escape(p["title"])}</a><br><small>{html.escape(cell(p["dateDisplay"]))} · 赞/藏/评 {html.escape(counts)} · {html.escape(p.get("reviewedScope") or p.get("readScope") or "范围见事实记录")}</small></li>')
        page.append('</ol></details>')
    page += ['<h2>更可用的发现路径</h2><p>先识别账号职能 → 快筛具体公共形式 → 核实际#、正文与日期 → 跨品牌对照 → 固定账号回访新增采用。</p><p>品牌名用于扩大入口，具体角色／人格传播号更适合持续观察。没有增长曲线，先叫“可复查的复用线索”。</p>',
             '<h2>回访入口</h2><p>按记录顺序，非速度或商业胜率排名：'+ ' · '.join(f'<a href="{html.escape(brands[n["sampleId"]]["profileUrl"],quote=True)}">{html.escape(brands[n["sampleId"]]["accountName"])}</a>' for n in d.get('nodeCandidates',[])) +'</p>',
             '<h2>100品牌与逐条来源</h2><p><input id="q" placeholder="搜索品牌、标题或标签" aria-label="搜索记录"> <button id="all">全部</button> <button id="signals">仅看有公共形式候选的账号</button></p><div id="records">']
    for b in d['brands']:
        selected=b.get('selectedDetailAttempted',0)
        has_signal=any(n['sampleId']==b['id'] for n in d.get('nodeCandidates',[])) or selected>0
        search=' '.join([b['brandKey'],b['accountName']]+[(posts.get(p.get('postId'),{}).get('title') or p.get('title') or '') for p in b['positions']]+[' '.join(posts.get(p.get('postId'),{}).get('tags',[])) for p in b['positions']])
        badge='未纳入100' if b['status']=='supplementary' else ('前台10条 · 选读'+str(selected)) if b['readingDesign']=='cover_title_then_selective_detail' else '逐条详情／核日期'
        page.append(f'<details class="record" data-search="{html.escape(search.lower(),quote=True)}" data-signal="{int(has_signal)}"><summary>{html.escape(b["brandKey"])} <small>｜{html.escape(b["accountName"])} · {html.escape(str(b.get("followersDisplay") or "未核"))}粉 · {html.escape(badge)}</small></summary><p>{html.escape(b["annotation"].get("dominant") or b.get("finding") or "")}</p><p><a href="{html.escape(b.get("profileUrl") or "#",quote=True)}">原账号</a> <small>{html.escape(b.get("accountBoundary") or b.get("boundary") or "仅代表所选账号及本批读取范围")}</small></p><ol>')
        for pos in b['positions']:
            p=posts.get(pos.get('postId')); title=(p.get('title') if p else pos.get('title')) or '未核'; url=p['url'] if p else pos.get('url')
            label=f'<a href="{html.escape(url,quote=True)}">{html.escape(title)}</a>' if url else html.escape(title)
            detail=(p.get('dateDisplay') or '日期未核') if p else ('超窗 '+str(pos.get('dateDisplay'))) if pos['status']=='outside' else '仅前台；日期与#未核'
            counts=' / '.join(cell(p['countsDisplay'].get(k)) for k in ('likes','saves','comments')) if p else '未核'
            page.append(f'<li>{label} <small>｜卡片赞 {html.escape(cell(pos.get("cardLikesDisplay")))} · 详情赞/藏/评 {html.escape(counts)} · {html.escape(detail)}</small>'+('<br>'+html.escape(' '.join('#'+t for t in p['tags'])) if p else '')+'</li>')
        page.append('</ol></details>')
    page += ['</div><p>同生态／业务关联不当独立扩散；本轮未系统读评论，也未取得自然曝光或转化数据。原始截图、完整正文与普通用户资料留本地。</p>',
             '<script>const q=document.getElementById("q");let signal=false;function apply(){document.querySelectorAll(".record").forEach(e=>e.classList.toggle("hide",!e.dataset.search.includes(q.value.trim().toLowerCase())||(signal&&e.dataset.signal!=="1")))}q.addEventListener("input",apply);document.getElementById("all").onclick=()=>{signal=false;apply()};document.getElementById("signals").onclick=()=>{signal=true;apply()};</script></html>']
    outputs['index.html']='\n'.join(page)
    outputs['stats.json']=json.dumps(st,ensure_ascii=False,indent=2)+'\n'
    return outputs


def validate(d):
    _validate_v1(d)
    st=stats(d)
    if d.get('status')=='screening_complete':
        assert st['completedBrands']==d['target']['count']
        assert st['screenedPositions']==d['target']['count']*10
    pids={p['id'] for p in d['posts']}
    for f in d.get('familyReviews',[]):
        for key in ['refs','supplementaryRefs','boundaryRefs','possibleRefs','notEquivalentRefs']:
            assert all(pid in pids for pid in f.get(key,[])),(f['id'],key)
    assert st['screenedPositions']==st['detailSourcePositions']+st['outsideDateOnlyPositions']+st['screenOnlyPositions']
    for b in d['brands']:
        assert b['profileUrl'].startswith('https://www.xiaohongshu.com/'),b['id']
        for pos in b['positions']:
            if pos.get('url'):
                assert pos['url'].startswith('https://www.xiaohongshu.com/'),(b['id'],pos['rank'])


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('action',choices=['prepare','render'])
    ap.add_argument('--input',type=Path,required=True)
    ap.add_argument('--output',type=Path,required=True)
    ap.add_argument('--check',action='store_true')
    ns=ap.parse_args()
    source=json.loads(ns.input.read_text(encoding='utf-8-sig'))
    d=normalize(source) if ns.action=='prepare' else source
    validate(d)
    outputs=render(d)
    if ns.action=='prepare':
        outputs['observations.json']=json.dumps(d,ensure_ascii=False,indent=2)+'\n'
    if ns.check:
        bad=[name for name,text in outputs.items() if not (ns.output/name).exists() or (ns.output/name).read_text(encoding='utf-8')!=text]
        if bad:
            raise SystemExit('stale: '+', '.join(bad))
    else:
        ns.output.mkdir(parents=True,exist_ok=True)
        for name,text in outputs.items():
            (ns.output/name).write_text(text,encoding='utf-8',newline='\n')
    print(json.dumps({'check':ns.check,**stats(d)},ensure_ascii=False))


if __name__=='__main__':
    main()
