"""Render the one-hour continuation from recorded foreground observations."""
import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent

def load():
    return json.loads((ROOT / "cases.json").read_text(encoding="utf-8-sig"))

def val(p, k):
    if p.get(k + "Display") is not None:
        return str(p[k + "Display"])
    return str(p[k]) if p.get(k) is not None else "未读到"

def counts(p):
    return " / ".join(val(p, k) for k in ("likes", "saves", "comments"))

def safe(s):
    return str(s).replace("|", "\\|").replace("\n", " ")

def bullets(xs):
    return "\n".join("- " + str(x) for x in xs)

def post_evidence(p):
    lines = [f"### {p.get('title', '原帖')}", "", p["url"], "", "- 观察时间：" + p["observedAt"], "- 页面日期：" + p.get("dateDisplay", "未读到"), "- 赞 / 藏 / 评：" + counts(p)]
    if p.get("tags"):
        lines.append("- 实际标签：" + " ".join("#" + x for x in p["tags"]))
    labels = {"visualObserved": "实际画面", "bodySummary": "正文摘意", "classification": "对照性质", "readingScope": "阅读范围", "boundary": "证据边界", "versionBoundary": "版本边界", "authorReplySummary": "作者回复", "replySummary": "二层回复"}
    for k, label in labels.items():
        if p.get(k):
            lines.append("- " + label + "：" + p[k])
    for k, label in (("audienceComments", "可见评论摘句/摘意"), ("officialComments", "官方/作者回应")):
        for x in p.get(k, []):
            n = f"；评论赞{x['likes']}" if x.get("likes") is not None else "；评论赞未读到数值"
            who = (x.get("identity", "") + "：") if x.get("identity") else ""
            stance = "；" + x["stance"] if x.get("stance") else ""
            lines.append(f"- {label}：{who}{x['text']}{n}{stance}")
    return lines + [""]

def check(data):
    now = datetime.now(timezone.utc)
    errors, records = [], []
    for c in data["cases"]:
        if not 50000 <= c["followersApprox"] <= 300000:
            errors.append("XHS follower range: " + c["id"])
        records += [c["post"], *c["comparators"]]
        for x in c.get("crossPlatform", []):
            records += [x["post"], x["comparator"]]
            if not x.get("rangeBoundary"):
                errors.append("missing cross-platform range boundary")
    for t in data["tagTrails"]:
        if t.get("brandPost"):
            records.append(dict(t["brandPost"], url=t["seedUrl"], nativeId=t["seedPostId"]))
    urls = [p["url"] for p in records]
    if len(urls) != len(set(urls)):
        errors.append("duplicate post in this round")
    for p in records:
        if not p["url"].startswith(("https://www.xiaohongshu.com/", "https://www.instagram.com/")):
            errors.append("unexpected source domain")
        if p.get("nativeId") and p["nativeId"] not in p["url"]:
            errors.append("source URL/ID mismatch")
        if p.get("shortcode") and p["shortcode"] not in p["url"]:
            errors.append("source URL/shortcode mismatch")
        if datetime.fromisoformat(p["observedAt"].replace("Z", "+00:00")) > now:
            errors.append("future observation time")
        for k in ("likes", "saves", "comments"):
            if p.get(k) is not None and (not isinstance(p[k], int) or p[k] < 0):
                errors.append("invalid count")
    raw = json.dumps(data, ensure_ascii=False)
    if "xsec_token" in raw or "@gmail.com" in raw or "@126.com" in raw:
        errors.append("unnecessary access token/contact data")
    return {"checkedAt": now.isoformat(), "passed": not errors, "errors": errors, "qualifiedXhsAccountsRevisited": len(data["cases"]), "newAccountDiscoveries": 0, "postDetails": len(records), "xhsPersonalPostDetails": sum(1+len(c["comparators"]) for c in data["cases"]), "insPersonalPostDetails": sum(2*len(c.get("crossPlatform", [])) for c in data["cases"]), "brandPostDetails": sum(bool(t.get("brandPost")) for t in data["tagTrails"]), "tagTrails": len(data["tagTrails"]), "factsSha256": hashlib.sha256((ROOT / "cases.json").read_bytes()).hexdigest(), "checks": ["qualified XHS follower range", "cross-platform follower boundary retained", "distinct source links", "URL matches source ID/shortcode", "no future observation time", "missing counts remain null", "no access tokens or irrelevant contact information"], "remoteLinkBoundary": "检查链接结构和来源身份，不等于可匿名回访。小红书安全验证后未继续验证该站。"}

def render(data, validation):
    findings = data["findings"]
    readme = ["# 核心TAG续查：维密与长靴皇后", "", "2026-10-25｜原定一小时续查", "", "时间：北京时间22:17:59启动，原定23:17:59结束，实际在23:58:36记录结束。已超时；包括浏览、整理和工具等待，不是连续观看时长。", "", "本轮有效新增是**1个已知小红书账号的回访，2条小红书个人作品、2条INS对应主题作品，以及2条品牌原帖**。没有新增合格账号，不凑名单。小红书后段出现滑块验证，停止该平台后改查独立INS页面。", "", "## 结论", "", bullets(findings), "", "## 同号对照", "", "| 平台与作者范围 | 维密主题 | 日常抱狗主题 | 可见评论区别 |", "|---|---|---|---|"]
    evidence = ["# 原帖与阅读范围", "", "计数为不同观察时点的公开累计显示，赞、藏、评分开。缺失项不填零；读到的评论不是独立观众或人口统计。", ""]
    for c in data["cases"]:
        p, q = c["post"], c["comparators"][0]
        readme.append(f"| 小红书 [{c['account']}](https://www.xiaohongshu.com/user/profile/{c['accountId']}) · {c['followersDisplay']}粉 | [{safe(p['title'])}]({p['url']})<br>**{counts(p)}**<br>{p['dateDisplay']} | [{safe(q['title'])}]({q['url']})<br>**{counts(q)}**<br>{q['dateDisplay']} | 维密：外貌、笑容、超模感；日常：墨镜、相机、地点和本人。 |")
        evidence += [f"## {c['account']}｜小红书{c['followersDisplay']}", "", "- 主页观察：" + c["profileObservedAt"], "- 资格依据：" + c["eligibilityBasis"], "- 发现方式：" + c["discovery"], "- 前十非置顶卡片赞：" + json.dumps(c["profileFirstTenNonPinnedLikes"], ensure_ascii=False), "- 卡片范围：" + c["profileBoundary"], ""]
        for rec in [p, *c["comparators"]]:
            evidence += post_evidence(rec)
        for x in c.get("crossPlatform", []):
            a, b = x["post"], x["comparator"]
            readme.append(f"| INS同作者 · {x['followersDisplay']}粉，超出本轮账号规模；只作旁证 | [{safe(a['title'])}]({a['url']})<br>**{counts(a)}**<br>{a['dateDisplay']} | [{safe(b['title'])}]({b['url']})<br>**{counts(b)}**<br>{b['dateDisplay']} | 维密：天使、美神等；日常：包与整体搭配，二层追问来源。 |")
            evidence += ["## 同作者INS旁证", "", x["accountUrl"], "", "- 粉丝：" + x["followersDisplay"], "- 范围边界：" + x["rangeBoundary"], "- 比较解释：" + x["interpretation"], ""]
            evidence += post_evidence(a) + post_evidence(b)
        evidence += ["解释（推断）：", "", bullets(c["interpretation"]), "", "限制：", "", bullets(c["limits"]), ""]
    readme += ["", "数值顺序为**赞 / 藏 / 评**。两平台粉丝、发布时刻、片段版本和分发条件不一致，不能用相除结果估计平台效果。", "", "## 标签链的去留", "", "| 品牌入口 | 本轮实际看到的表达 | 结果 |", "|---|---|---|"]
    for t in data["tagTrails"]:
        v = t.get("brandPost", {})
        readme.append(f"| [{safe(t['seedBrand'])} · {safe(t['tag'])}]({t['seedUrl']}) | {safe(t.get('interpretation', '前轮已核标签，本轮未刷新原帖数据'))} | {safe(t['status'])} |")
        evidence += [f"## 标签链：{t['tag']}", "", t["seedUrl"], "", "- 实际点击标签：" + str(t.get("actualTagClicked")), "- 状态：" + t["status"], ""]
        if v:
            evidence += post_evidence(dict(v, title=t["seedBrand"] + "品牌原帖", url=t["seedUrl"]))
        for q in t["queries"]:
            evidence += ["- 搜索/入口：" + q["query"], "  - 为什么：" + q["why"], "  - 发现：" + q["result"]]
        evidence += [""]
    readme += ["", "## 对发现方式的修正", "", "这一轮继续支持把**实际片段作为判断单位**：同一维密语境可承载熊猫翅膀奇观、模特身份展示、台词和表情模仿。先确认正在演哪一段，再决定沿哪个标签追；不把共现词全部并成组合词搜索。", "", "但本轮也暴露了效率限制：挑战标签可能是合作宣发，搜索可能回填无关舞曲，日期可能混入旧帖。回访已知合格账号能更快补出对照，却不等于发现了新节点。", "", "## 本轮限制", "", bullets(data["limitations"]), "", "## 原始记录", "", "- [逐条原帖、评论与阅读范围](EVIDENCE.md)", "- [事实与过程底表](cases.json) · [检查结果](validation.json) · [生成器](build_report.py)", "- [上一轮品牌→女性KOL记录](../female-kol-brand-tags-20261025/README.md)", ""]
    evidence += ["## 过程与中断", ""]
    for p in data["process"]:
        evidence += [f"- {p['observedAt']}｜{p['action']}：{p['why']}"]
    return {"README.md": "\n".join(readme), "EVIDENCE.md": "\n".join(evidence)}

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    data = load()
    validation = check(data)
    if not validation["passed"]:
        raise SystemExit(json.dumps(validation, ensure_ascii=False))
    for name, text in render(data, validation).items():
        target = ROOT / name
        if args.check:
            if not target.exists() or target.read_text(encoding="utf-8") != text:
                raise SystemExit("Generated output differs: " + name)
        else:
            target.write_text(text, encoding="utf-8")
    if not args.check:
        (ROOT / "validation.json").write_text(json.dumps(validation, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"passed": True, "mode": "check" if args.check else "generate", "accountsRevisited": validation["qualifiedXhsAccountsRevisited"], "postDetails": validation["postDetails"]}, ensure_ascii=False))

if __name__ == "__main__":
    main()
