"""Curate this exploratory session without raw screenshots or commenter identities.
Research rules remain in MARKET_RESEARCH.md. Run with --check for deterministic QA.
"""
import argparse
import hashlib
import json
import re
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--input", type=Path)
parser.add_argument("--output-dir", type=Path)
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
source = args.input or (ROOT / "session.json" if (ROOT / "session.json").exists() else ROOT / "followup-20261024.json")
OUT = args.output_dir or (ROOT / "publication" if source.name == "session.json" else ROOT)
raw = json.loads(source.read_text(encoding="utf-8"))

def select(obj, fields):
    return {k: obj[k] for k in fields if k in obj}

def cell(v):
    return str(v if v is not None else "未核").replace("|", "／").replace("\n", " ")

def bj(v):
    return datetime.fromisoformat(v.replace("Z", "+00:00")).astimezone(timezone(timedelta(hours=8))).strftime("%m-%d %H:%M:%S")

def encoded(v):
    return json.dumps(v, ensure_ascii=False, indent=2) + "\n"

posts = [select(p, ["id", "platform", "author", "title", "url", "publishedDisplay",
    "observedAt", "likes", "saves", "commentsCount", "format", "tags", "selectedBecause",
    "readScope", "commentFinding", "classification", "next", "sourceClaim", "metricBoundary"]) for p in raw["posts"]]
accounts = [select(a, ["id", "author", "url", "followers", "observedAt", "type",
    "readScope", "decision", "reason", "novelty"]) for a in raw["accounts"]]
queries = [select(q, ["id", "query", "keyword", "selectedBecause", "why", "url",
    "observedAt", "finding", "classification", "next", "dedup"]) for q in raw["queries"]]
comparisons = [{**select(c, ["id", "author", "account", "comparisonKind", "finding", "limits"]),
    "postRefs": c.get("posts", c.get("postIds", c.get("postRefs", [])))} for c in raw.get("comparisons", [])]
chains = [select(c, ["id", "path", "finding"]) for c in raw["chains"]]
interactions = [select(i, ["at", "postId", "actions", "reason", "verification"]) for i in raw.get("interactions", [])]
patterns = raw.get("crossBrandPatterns", [])
loops = []
asset_sources = {}
for original in raw.get("designLoops", []):
    item = select(original, ["id", "tag", "sourcePosts", "selectedReference", "referenceSlide",
        "referenceFrameTimeSeconds", "commonKernel", "targetEmotion", "whyReference", "logic",
        "constraints", "status", "startedAt", "finishedAt", "selectedOutput",
        "keyframeAdaptation", "assessment", "userReview", "lifestyleRevision", "revisitRefs", "next"])
    item["outputs"] = [select(o, ["version", "file", "prompt", "review"]) for o in original.get("outputs", [])]
    item["generationTool"] = "Codex内置图像生成；工具未提供具体模型版本，不归因给参考帖的制作工具。"
    for output in item["outputs"]:
        for field in ["file", "prompt"]:
            rel = output.get(field)
            if rel and source.name == "session.json":
                asset_sources[rel] = ROOT / rel
    loops.append(item)

by_id = {p["id"]: p for p in posts}
start = raw.get("startedAt", raw.get("observationWindow", {}).get("startedAt"))
ended = max(p["observedAt"] for p in posts)
last_activity = raw.get("lastActivityAt", raw.get("observationWindow", {}).get("lastActivityAt", ended))
elapsed = (datetime.fromisoformat(last_activity.replace("Z", "+00:00")) - datetime.fromisoformat(start.replace("Z", "+00:00"))).total_seconds() / 60
counts = {"posts": len(posts), "profiles": len(accounts), "queries": len(queries),
    "chains": len(chains), "descriptiveComparisons": len(comparisons),
    "crossBrandPatterns": len(patterns), "designLoops": len(loops),
    "generatedVariants": sum(len(x["outputs"]) for x in loops), "postRevisits": len(raw.get("revisits", []))}
limitations = [
    "本段新增原站观察仅小红书；没有新增INS或TT实看，不构成跨平台面板。",
    "前段个人／非品牌记录属于历史阶段，不能追溯称全程品牌样本。品牌专线及后续过滤从用户提出时起生效。",
    "新过滤为只沿明确品牌、熟知品牌深读、情绪细分相关标签、近10天；10/14日期边界不作现行主链，编辑日期不等于首发。",
    "开放发现与默认评论是便利观察；不能估计平台采用率、目标女性总体偏好或模型胜率。",
    "相同标签、内容家族、相同画面结构、共同心理内核、共同活动分别记录；缺历史不确认初主升。",
    "原页赞藏评不是曝光、独立观众或商业ROI。抽奖、互助、品牌接话与作者回复不混成自然正向需求。",
    "同号对照未控制帖龄、形式、投放和曝光，只描述差异，不估计跟进加成。",
    "视频仅按各条已记范围抽看，没有完整音轨或逐帧证据。",
    "关键帧为来源表达的研究适配原型；吊牌为设计目标，不是市场验收结果。没有对外发布、评论或私信。",
    "公众作品链接保留便于复访；原始AX、截图、评论者资料与身份母本不进入本发布包。",
    "用户认可方法迁移，不等于认可猫喝大水题目或任一生成图达标。"
]
data = {"schemaVersion": 2, "title": "品牌标签链到在在关键帧｜2026-10-24",
    "observationWindow": {"startedAt": start, "lastPostObservedAt": ended,
        "lastActivityAt": last_activity, "wallClockSpanMinutes": round(elapsed, 1),
        "note": "整段首末记录跨度，含此前阶段、阅读、记录和设计，不是本次2小时连续浏览。"},
    "extensions": raw.get("extensions", []), "scope": raw["scope"],
    "activeSelection": raw.get("activeSelection", {}), "counts": counts,
    "limitations": limitations, "designLoops": loops, "crossBrandPatterns": patterns,
    "posts": posts, "accounts": accounts, "queries": queries, "chains": chains,
    "comparisons": comparisons, "interactions": interactions,
    "revisits": [select(x, ["id", "postId", "aliasRetired", "observedAt", "publishedDisplay", "likes", "saves", "commentsCount", "readScope", "commentFinding", "classification", "additionalRead", "decision"]) for x in raw.get("revisits", [])],
    "dedupCorrections": raw.get("dedupCorrections", []),
    "excludedBySteering": [select(x, ["id", "author", "title", "publishedDisplay", "reason", "url"]) for x in raw.get("excludedBySteering", [])]}
def link(pid):
    p = by_id[pid]
    return f'[{cell(p["author"])} · {cell(p["title"])}]({p["url"]})'
def ref_label(ref):
    return link(ref) if ref in by_id else cell(ref)
def refs(values):
    return "<br>".join(ref_label(x) for x in values)

lines = ["# 品牌标签链到在在关键帧", "",
    "**先有市场表达，再选择最贴近的品牌画面，做在在适配。保留未收敛与生成失败点，不把出图当市场通过。**", "",
    "[结构化记录](followup-20261024.json) · [同日较早记录](README.md) · [生成器](build_followup.py) · [检查](followup-review.json)", "",
    "## 本段先看", "",
    "| 标签 | 来源与选择 | 当前画面判断 |", "|---|---|---|"]
for l in loops:
    lines.append(f'| {cell(l["tag"])} | {refs(l["sourcePosts"])}<br>选择：{ref_label(l["selectedReference"])} | {cell(l.get("assessment", l["status"]))} |')
lines += ["", "这里确认的是可回看的研究链。未确认这些标签仍在初主升，也未证明目标用户已接受我们的适配。", ""]
for l in loops:
    lines += [f'## {l["id"]} · #{l["tag"]}', "",
        f'**情绪落点：** {l["targetEmotion"]}', "",
        f'**为什么选这家：** {l["whyReference"]}', "",
        "**来源 → 关键帧**", ""]
    lines += [f'{i}. {s}' for i, s in enumerate(l["logic"], 1)]
    if l.get("selectedOutput"):
        lines += ["", f'![在在关键帧设计候选]({l["selectedOutput"]})', ""]
    if l.get("assessment"):
        lines += ["**画面评估：** " + l["assessment"], ""]
    for o in l["outputs"]:
        lines += [f'- [{o["version"]}画面]({o["file"]}) · [完整提示词]({o["prompt"]})：{o.get("review", "见本轮记录")}']
    lines += ["", "边界：" + "；".join(l.get("constraints", [])) + "。", ""]

lines += ["## 同标签里，哪些相同、哪些不同", "",
    "| 表达组 | 来源 | 共性与差异 | 评论边界 |", "|---|---|---|---|"]
for p in patterns:
    lines.append(f'| {cell(p["name"])} | {refs(p["postRefs"])} | {cell(p.get("sharedExpression"))}<br>{cell(p.get("sharedVisibleForm"))}<br>{cell(p.get("brandReplacement"))} | {cell(p.get("commentBoundary"))} |')
lines += ["", "## 账号回访用途", "", "| 账号 | 当时粉丝 | 保留／降频及原因 |", "|---|---:|---|"]
for a in accounts:
    lines.append(f'| [{cell(a["author"])}]({a["url"]}) | {cell(a.get("followers"))} | {cell(a.get("decision"))}；{cell(a.get("reason", a.get("readScope")))} |')
lines += ["", "## 同号赞藏参照", "", "| 来源 | 描述 | 可比性边界 |", "|---|---|---|"]
for c in comparisons:
    lines.append(f'| {refs(c["postRefs"])} | {cell(c.get("finding"))} | {cell(c.get("limits"))} |')
lines += ["", "<details><summary>逐条来源目录</summary>", "",
    "| 编号 | 原帖 | 原页时间 | 赞／藏／评 | 已读范围及用途 |", "|---|---|---|---|---|"]
for p in posts:
    lines.append(f'| {p["id"]} | {link(p["id"])} | {cell(p.get("publishedDisplay"))} | {cell(p.get("likes"))}／{cell(p.get("saves"))}／{cell(p.get("commentsCount"))} | {cell(p.get("readScope"))}<br>{cell(p.get("classification"))} |')
lines += ["", "</details>", "", "<details><summary>搜索和未收敛</summary>", "",
    "| 实际搜索 | 为什么选 | 发现与下一步 |", "|---|---|---|"]
for q in queries:
    label = cell(q.get("query", q.get("keyword", q["id"])))
    ql = f'[{label}]({q["url"]})' if q.get("url") else label
    lines.append(f'| {q["id"]} · {ql} | {cell(q.get("selectedBecause", q.get("why")))} | {cell(q.get("finding", q.get("classification")))}<br>{cell(q.get("next"))} |')
lines += ["", "</details>", "", "<details><summary>标签接续路径</summary>", ""]
for c in chains:
    lines.append(f'- {c["id"]}：{" → ".join(c["path"])}。{c["finding"]}')
lines += ["", "</details>", "", "## 覆盖与时间", "",
    f'整段记录：北京时间{bj(start)}至{bj(last_activity)}，首末跨度约{elapsed:.0f}分钟，含前后阶段及设计，不是连续观看时长。']
for e in data["extensions"]:
    lines.append(f'- 本次追加窗口从{bj(e["startedAt"])}开始，计划{e["plannedMinutes"]}分钟；{e.get("status", "进行中")}。')
lines += ["", "记录量：" + "，".join(f"{k}={v}" for k, v in counts.items()) + "。账号和帖子包含此前不同阶段，不是当前合格品牌数。", ""]
lines += ["- " + x for x in limitations]
lines += ["", "方法规则只以仓库 MARKET_RESEARCH.md 为准；本文件为运行记录。", ""]

ids = [p["id"] for p in posts]
assert len(ids) == len(set(ids)), "duplicate post IDs"
native = [re.search(r"/explore/([a-f0-9]{24})", p["url"]).group(1) for p in posts]
assert len(native) == len(set(native)), "duplicate native IDs"
for group in [comparisons, patterns]:
    for item in group:
        assert all(p in by_id for p in item["postRefs"]), "dangling source reference"
for l in loops:
    assert l["selectedReference"] in l["sourcePosts"]
    assert all(p in by_id for p in l["sourcePosts"])
for i in interactions:
    assert i["postId"] in by_id
payload = encoded(data)
assert not any(x in payload for x in ["C:/Users/", "C:\\Users\\", "evidence/", "AXWebArea"]), "raw/local leak"
manifest = {}
for rel, path in asset_sources.items():
    assert path.is_file(), str(path)
    manifest[rel] = {"bytes": path.stat().st_size, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
if not asset_sources:
    for l in loops:
        for o in l["outputs"]:
            for field in ["file", "prompt"]:
                rel = o[field]
                path = OUT / rel
                assert path.is_file(), str(path)
                manifest[rel] = {"bytes": path.stat().st_size, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
review = {"reviewedBy": "本对话主代理", "independentReview": False, "asOf": last_activity,
    "counts": counts, "checks": {"uniquePostAndNativeIds": True, "sourceReferencesResolve": True,
        "rawLocalLeaks": False, "generatedAssetsPresent": True},
    "assets": manifest, "limits": ["只作生成与静态一致性核对，未重新访问全部旧外链。", "不含原站截图或角色母本；复现需按来源链接合法取得参考素材。"]}
outputs = {"followup-20261024.json": payload, "FOLLOWUP_20261024.md": "\n".join(lines),
    "followup-review.json": encoded(review)}
if args.check:
    for name, body in outputs.items():
        assert (OUT / name).read_text(encoding="utf-8") == body, "stale generated file: " + name
    for rel, info in manifest.items():
        assert hashlib.sha256((OUT / rel).read_bytes()).hexdigest() == info["sha256"], "stale asset: " + rel
else:
    OUT.mkdir(parents=True, exist_ok=True)
    for rel, path in asset_sources.items():
        target = OUT / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        if path.resolve() != target.resolve():
            shutil.copy2(path, target)
    for name, body in outputs.items():
        (OUT / name).write_text(body, encoding="utf-8")
print(json.dumps({"check": args.check, "counts": counts, "assets": len(manifest)}, ensure_ascii=False))
