"""Normalize the local UI log and render a reviewable, explicitly partial brand panel.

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
