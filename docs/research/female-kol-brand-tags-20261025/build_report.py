"""Generate the local research view and Markdown evidence from recorded UI observations."""
import argparse
import hashlib
import html
import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent

def read(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8-sig"))

def esc(value):
    return html.escape(str(value if value is not None else "未读到"))

def metric(post, key):
    display = post.get(key + "Display")
    return str(display) if display is not None else str(post.get(key)) if post.get(key) is not None else "未读到"

def counts(post):
    return "/".join(metric(post, k) for k in ("likes", "saves", "comments"))

def md(value):
    return str(value if value is not None else "未读到").replace("|", "\\|").replace("\n", " ")

def bullets(values):
    return "\n".join("- " + md(x) for x in values)

def query_text(value):
    if isinstance(value, dict):
        return "；".join(f"{k}：{v}" for k, v in value.items())
    return str(value)

def comment_lines(post):
    lines = []
    for field, label in (("audienceComments", "可见评论摘句或摘意"), ("authorComments", "作者自述摘句或摘意")):
        for c in post.get(field, []):
            suffix = f"（评论赞{c['likes']}）" if c.get("likes") is not None else "（评论赞未读到数值）"
            if c.get("level"):
                suffix += "；二层回复"
            if c.get("boundary"):
                suffix += "；" + c["boundary"]
            lines.append(f"- {label}：{md(c.get('text'))} {suffix}")
    labels = {"commentSummary": "评论摘要", "replySummary": "回复摘要", "readingScope": "实际阅读范围", "boundary": "证据边界"}
    for field in ("commentSummary", "replySummary", "readingScope", "boundary"):
        if post.get(field):
            lines.append(f"- {labels[field]}：{md(post[field])}")
    return lines

def validate(data, session):
    errors = []
    now = datetime.now(timezone.utc)
    posts = [p for c in data["cases"] for p in [c["post"], *c["comparators"]]]
    ids = [p["nativeId"] for p in posts]
    if len(ids) != len(set(ids)):
        errors.append("duplicate post ID")
    if len({c["accountId"] for c in data["cases"]}) != len(data["cases"]):
        errors.append("duplicate included account")
    refs = {x["id"] for x in data.get("brandReferences", [])}
    for c in data["cases"]:
        if not 50000 <= c["followersApprox"] <= 300000:
            errors.append("out-of-range followers: " + c["id"])
        if not c.get("eligibilityBasis"):
            errors.append("missing eligibility basis: " + c["id"])
        for ref in c.get("brandReferenceIds", []):
            if ref not in refs:
                errors.append("missing brand reference: " + ref)
    for p in posts:
        if not re.fullmatch(r"[0-9a-f]{24}", p["nativeId"]):
            errors.append("invalid post ID")
        if p["url"] != "https://www.xiaohongshu.com/explore/" + p["nativeId"]:
            errors.append("URL/ID mismatch")
        if not p.get("dateDisplay") or not p.get("observedAt"):
            errors.append("missing time evidence: " + p["nativeId"])
        if datetime.fromisoformat(p["observedAt"].replace("Z", "+00:00")) > now:
            errors.append("future timestamp: " + p["nativeId"])
        for key in ("likes", "saves", "comments"):
            value = p.get(key)
            if value is not None and (not isinstance(value, int) or value < 0):
                errors.append("invalid count: " + p["nativeId"])
        if p.get("likesDisplay") and p.get("likes") is not None:
            errors.append("rounded display converted to exact count")
    raw = json.dumps(data, ensure_ascii=False)
    if "xsec_token" in raw or "@126.com" in raw or "@gmail.com" in raw:
        errors.append("unnecessary token or contact data in evidence")
    included = len(data["cases"])
    return {
        "checkedAt": now.isoformat(), "passed": not errors, "errors": errors,
        "includedAccounts": included, "includedPostDetails": len(posts),
        "tagTrails": len(data["tagTrails"]), "screenedOutAccounts": len(data["screenedOutAccounts"]),
        "distinctIncludedPostIds": len(set(ids)),
        "checks": ["5W–30W range", "unique account/post IDs", "canonical source links match IDs", "observation times not in future", "missing counts remain null", "rounded likes remain display values", "brand references resolve", "no xsec tokens or irrelevant contact information"],
        "remoteLinkBoundary": "结构与来源ID检查通过不等于逐个无令牌链接可匿名打开；登录和平台签名可能影响回访。未对小红书批量抓取。",
        "samplingBoundary": "便利/目的抽样，不是随机样本；无曝光、投放、发布首刻和完整评论数据。",
        "casesSha256": hashlib.sha256((ROOT / "cases.json").read_bytes()).hexdigest(),
        "sessionStatus": session["status"],
    }

def generate(data, session):
    cases = data["cases"]
    findings = data["findings"]
    total = sum(1 + len(c["comparators"]) for c in cases)
    lead = f"本轮保留{len(cases)}个5W–30W女性账号，读取{total}条主体/同号对照详情，记录{len(data['tagTrails'])}条标签分支。近10天优先，置顶不作基线。"
    overview = ["# 品牌标签如何被女性KOL接续", "", "2026-10-25｜小红书前台观察", "", lead, "", "## 本轮结论", "", bullets(findings), "", "## 同号对照", "", "数值顺序为**赞 / 藏 / 评**。万为原站取整显示。两条计数的观察时刻、帖龄、形式均可能不同，不视作收益实验。", "", "| 账号（本轮粉丝） | 接续帖与赞/藏/评 | 同号对照与赞/藏/评 | 评论支持的具体看点 |", "|---|---|---|---|"]
    evidence = ["# 本轮逐条证据", "", "事实底表：[cases.json](cases.json)。计数为当时页面表显，不代表播放、独立观众、付费流量或因果收益。", ""]
    cards = []
    for c in cases:
        p = c["post"]
        profile_url = "https://www.xiaohongshu.com/user/profile/" + c["accountId"]
        comp_md = "<br>".join(f"[{md(q['title'])}]({q['url']})：{counts(q)}；{md(q['dateDisplay'])}" for q in c["comparators"])
        observation = data["caseSummaries"][c["id"]]
        overview.append(f"| [{md(c['account'])}]({profile_url})（{c['followersDisplay']}） | [{md(p['title'])}]({p['url']})<br>**{counts(p)}**；{md(p['dateDisplay'])} | {comp_md} | {md(observation)} |")
        evidence += [f"## {c['account']}｜{c['followersDisplay']}｜{c['tag']}", "", f"主页：{profile_url}", "", "- 资格依据：" + c["eligibilityBasis"], "- 主页观察：" + c["profileObservedAt"] + "；" + c.get("timePrecision", ""), "- 前十非置顶卡片赞：" + json.dumps(c.get("profileFirstTenNonPinnedLikes", []), ensure_ascii=False), "- 前十仅作背景：部分低频账号跨越十天，不把卡片中未读详情的作品纳入近期效果比较。", ""]
        for n, q in enumerate([p, *c["comparators"]]):
            evidence += [f"### {'接续帖' if n == 0 else '同号对照'}：{q['title']}", "", q["url"], "", f"- 页面日期：{q['dateDisplay']}；观察：{q['observedAt']}（{q.get('timePrecision', c.get('timePrecision', '记录时点'))}）", "- 赞/藏/评：" + counts(q), "- 实际标签：" + " / ".join("#" + t for t in q.get("tags", []))]
            labels = {"classification": "对照性质", "visualObserved": "实际画面观察", "bodySummary": "正文摘意", "format": "形式/画面记录", "durationSeconds": "视频秒数（UI读数）"}
            for f in ("classification", "visualObserved", "bodySummary", "format", "durationSeconds"):
                if q.get(f):
                    evidence.append("- " + labels[f] + "：" + str(q[f]))
            evidence += comment_lines(q) + [""]
        evidence += ["判断（由上述证据推断，不是作者制作过程自述）：", "", bullets(c.get("interpretation", [])), "", "限制：", "", bullets(c.get("limits", [])), ""]
        rows = "".join(f"<tr><td><a href='{esc(q['url'])}'>{esc(q['title'])}</a><small>{esc(q['dateDisplay'])}</small></td><td>{esc(counts(q))}</td></tr>" for q in [p, *c["comparators"]])
        comments = "".join(f"<li>{esc(x['text'])}{' · 评论赞'+str(x['likes']) if x.get('likes') is not None else ''}</li>" for x in p.get("audienceComments", []))
        cards.append(f"<article><div class='eyebrow'>{esc(c['tag'])} · {esc(c['followersDisplay'])}粉</div><h2><a href='{esc(profile_url)}'>{esc(c['account'])}</a></h2><p>{esc(observation)}</p><table><thead><tr><th>作品 / 页面日期</th><th>赞 / 藏 / 评</th></tr></thead><tbody>{rows}</tbody></table><details><summary>评论、画面与证据边界</summary><ul>{comments}</ul><p>{esc(p.get('visualObserved',''))}</p><p>{esc(p.get('readingScope',''))}</p><ul>{''.join('<li>'+esc(x)+'</li>' for x in c.get('limits',[]))}</ul></details></article>")
    overview += ["", "## 品牌与个人的异同", "", "- **相同**：沿用能识别的作品、动作或画面组织；保留自己已有的身份，再让观众具体评价一次演绎。", "- **品牌**：JOY用毛绒身体完成丝滑动作；淘小宝用造型和表情；脑白金用经典爷奶进入新歌。品牌不必每次把商品卖点写入剧情。佳能的可见评论则直接提到背着的相机。", "- **个人**：汤圆圆圆周的高赞评论评价踢腿控制，Wing被评价拖鞋与专业能力反差，三岁娜拉的反馈涉及年龄身份。Peiyao的评论同时评价创意、表情和服装。", "- **保留反例**：大水候选只能核词汇，风扇不胜所有常规内容。熟悉模板加本人出现，仍不足以推定爆款原因。", "", "## 标签入口的修正", "", "用户指出“大结果”才可能是某关键帧核心后，本轮改为：**先识别具体记忆点，再定位承载它的标签；其余标签只作语境或分发索引。**", "", "| 层次 | 本轮例子 | 如何记录 |", "|---|---|---|", "| 可识别的传播单元 | NEON开头动作、上方风扇与换装空间 | 同形式的画面/动作证据优先 |", "| 搜索标签 | NEON、风扇变装，以及不同拼写/变体 | 实际写了什么，点击了什么，追加了什么词分别记录 |", "| 语境/定位 | 穿搭、创意、纯过日子等 | 不能仅因共现就视为同等核心；它们在别的作品仍可能成为核心 |", "| 待核的核心线索 | 本轮用户指向的大结果 | 优先验证，未找到合格个人配对就保留空白 |", "", "**这不是从标签文字判断内核的固定词典。**同一个词在不同图片里作用不同；组图要落到具体第几张，本轮天猫11图仅核到1、2、3、4、6、8、11张，不能把未看的图一并归因。", "", "## 本轮覆盖与缺口", "", "| 标签分支 | 本轮状态 |", "|---|---|"]
    evidence += ["## 品牌对照来源", "", "前三条为上一轮同日较早观察，来源提交固定为`2f4de7e9d9b15932c89ed77e1dfd219d38ae5f52`；不是本轮与个人帖同时刷新。", ""]
    for b in data["brandReferences"]:
        evidence += [f"### {b['brand']}｜{b['id']}", "", b["url"], "", f"- 来源：{b.get('sourceRound','本轮')}；观察：{b.get('observedAt','本轮记录时段，未逐条精确时标')}", "- 画面/回应摘要：" + b["summary"], ""]
    for t in data["tagTrails"]:
        status = t.get("status", "已得到个人配对；详情见案例")
        seed_url = t.get("seedUrl") or ("https://www.xiaohongshu.com/explore/" + t["seedPostId"] if t.get("seedPostId") else None)
        tag_label = f"[{md(t['tag'])}]({seed_url})" if seed_url else md(t["tag"])
        overview.append(f"| {tag_label} | {md(status)} |")
        evidence += [f"## 标签分支：{t['tag']}", "", f"- 品牌入口：{t.get('seedBrand') or '未成立'}；原帖ID：{t.get('seedPostId') or '无'}", "- 原帖链接：" + (seed_url or "无"), "- 实际点击标签：" + str(t.get("actualTagClicked")), "- 查询：" + " → ".join(query_text(q) for q in t.get("queries", [])), "- 结果：" + status]
        for f in ("boundary", "priorityCorrection"):
            if t.get(f):
                evidence.append("- " + f + "：" + str(t[f]))
        if t.get("brandCurrent"):
            evidence += ["", "本轮品牌详情记录：", "", "```json", json.dumps(t["brandCurrent"], ensure_ascii=False, indent=2), "```"]
        evidence += [""]
    evidence += ["## 未纳入个人配对的账号", "", "这些是筛选结果，不是对账号内容质量的评级。", "", "| 账号 | 本轮粉丝表显 | 排除或保留疑问 |", "|---|---|---|"]
    for x in data["screenedOutAccounts"]:
        name = x.get("name", x.get("account", "未命名"))
        pid = x.get("profileId", x.get("accountId"))
        label = f"[{md(name)}](https://www.xiaohongshu.com/user/profile/{pid})" if pid else md(name)
        evidence.append(f"| {label} | {md(x.get('followersDisplay',x.get('followers')))} | {md(x.get('reason', x.get('boundary','')))} |")
    overview += ["", "## 本轮能与不能回答", "", "能回答这些创作者采用了什么具名形式、观众把评价落在哪些细节、同号帖的累计计数怎样不同。不能回答跟进是否造成增量、观众人口、谁首创、谁最早发现，或现在是否仍在初主升。", "", "视频多次缓冲：部分案例只核封面/静态帧和文字评论；没有把黑屏等待写成看完视频，也没有独立核验音轨。评论按可见层级记录，没有代表性抽样，不据此认定全部目标用户的需求。", "", "## 文件", "", "- [逐条原帖、评论、品牌来源和未收敛分支](EVIDENCE.md)", "- [事实数据](cases.json) · [过程入口](observations.json) · [会话范围](session.json) · [检查结果](validation.json)", "- [本地/下载后HTML](index.html) · [生成器](build_report.py)", "- [上一轮品牌回访](../brand-breakout-followups-20261025/README.md)", ""]
    body = "".join(f"<li>{esc(x)}</li>" for x in findings)
    page = f"""<!doctype html><html lang='zh-CN'><meta charset='utf-8'><meta name='viewport' content='width=device-width, initial-scale=1'><title>品牌标签如何被女性KOL接续 · 2026-10-25</title><style>:root{{color-scheme:light;--ink:#202b32;--sub:#5e6d76;--line:#dbe3e8;--accent:#06796f}}*{{box-sizing:border-box}}body{{margin:0;background:#f3f6f7;color:var(--ink);font:16px/1.75 system-ui,'Microsoft YaHei',sans-serif}}main{{max-width:1120px;margin:auto;padding:40px 24px 70px}}h1{{font-size:32px;line-height:1.3;margin:10px 0}}h2{{font-size:21px;margin:4px 0 16px}}a{{color:var(--accent);text-decoration:none}}a:hover{{text-decoration:underline}}header>p,.muted{{color:var(--sub)}}.eyebrow{{font-size:13px;letter-spacing:.04em;color:var(--sub)}}section,article{{border:1px solid var(--line);background:white;border-radius:16px;padding:24px;margin:20px 0}}.highlight{{border-top:4px solid var(--accent)}}li+li{{margin-top:10px}}table{{width:100%;border-collapse:collapse;font-size:14px}}td,th{{text-align:left;border-top:1px solid var(--line);padding:12px 8px;vertical-align:top}}th:last-child,td:last-child{{min-width:120px}}small{{display:block;color:var(--sub);font-size:12px;margin-top:5px}}details{{margin-top:18px;border-top:1px solid var(--line);padding-top:14px}}summary{{cursor:pointer;color:var(--accent)}}nav{{display:flex;gap:18px;flex-wrap:wrap;font-size:14px}}.boundary{{font-size:14px;color:var(--sub)}}@media(max-width:600px){{main{{padding:24px 12px}}h1{{font-size:26px}}section,article{{padding:18px}}table{{font-size:13px}}}}</style><main><header><div class='eyebrow'>小红书前台观察 · 2026-10-25</div><h1>品牌标签如何被女性KOL接续</h1><p>{esc(lead)}</p><nav><a href='#comparison'>同号比较</a><a href='EVIDENCE.md'>逐条证据</a><a href='cases.json'>数据</a><a href='README.md'>完整结论</a></nav></header><section class='highlight'><h2>先看这五点</h2><ol>{body}</ol></section><p class='boundary'>计数顺序：赞 / 藏 / 评。万为原站取整显示。公开计数无法控制曝光、投放、帖龄与本人影响。</p><div id='comparison'>{''.join(cards)}</div><section><h2>下一轮入口规则</h2><p>具体画面或动作 → 承载它的实际标签 → 本人参与的合格账号 → 近期同号对照。共现标签不等权扩散；没有合格结果就记录未收敛。</p><p class='boundary'>本轮大水仅核词汇接续；大结果没有形成合格配对；斜构图未找到明确品牌入口。部分视频缓冲，不能判断完整动作与音轨。女性创作者也不等于其观众全部为女性。</p></section><footer class='muted'>资料含原帖与主页链接。完整阅读范围、作者自述、普通评论和推断在证据表中分开。生成于本地事实底表，非平台总体统计。</footer></main></html>"""
    return {"README.md": "\n".join(overview), "EVIDENCE.md": "\n".join(evidence), "index.html": page}

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    data, session = read("cases.json"), read("session.json")
    validation = validate(data, session)
    if not validation["passed"]:
        raise SystemExit(json.dumps(validation, ensure_ascii=False, indent=2))
    outputs = generate(data, session)
    mismatches = []
    for name, value in outputs.items():
        if args.check:
            if not (ROOT / name).exists() or (ROOT / name).read_text(encoding="utf-8") != value:
                mismatches.append(name)
        else:
            (ROOT / name).write_text(value, encoding="utf-8")
    if mismatches:
        raise SystemExit("Generated output differs: " + ", ".join(mismatches))
    if not args.check:
        (ROOT / "validation.json").write_text(json.dumps(validation, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"passed": True, "mode": "check" if args.check else "generate", "accounts": validation["includedAccounts"], "posts": validation["includedPostDetails"], "trails": validation["tagTrails"]}, ensure_ascii=False))

if __name__ == "__main__":
    main()
