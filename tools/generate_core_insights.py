"""Render the excerpt appendix; factual excerpts live in the JSON, not this file."""
import argparse
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlsplit


def social_post(value):
    if not isinstance(value, str) or not value.startswith("https://"):
        return None
    p = urlsplit(value)
    host = p.hostname or ""
    if host in {"xiaohongshu.com", "www.xiaohongshu.com"}:
        m = re.search(r"/(?:explore|user/profile/[^/]+)/([a-f0-9]{24})(?:/|$)", p.path)
        return f"https://www.xiaohongshu.com/explore/{m[1]}" if m else None
    if host in {"tiktok.com", "www.tiktok.com"} and re.search(r"/@[^/]+/video/\d+", p.path):
        return f"https://www.tiktok.com{p.path.rstrip('/')}"
    if host in {"instagram.com", "www.instagram.com"}:
        m = re.search(r"/(p|reel|reels)/([\w-]{8,})(?:/|$)", p.path)
        if m and "/c/" not in p.path:
            return f"https://www.instagram.com/{'p' if m[1] == 'p' else 'reel'}/{m[2]}/"
    return None


def walk(value):
    yield value
    if isinstance(value, dict):
        for child in value.values():
            yield from walk(child)
    elif isinstance(value, list):
        for child in value:
            yield from walk(child)


def post_links(card):
    return list(dict.fromkeys(p for v in walk(card["evidence"]) if (p := social_post(v))))


def post_entries(card):
    entries = {}
    for node in walk(card["evidence"]):
        if not isinstance(node, dict):
            continue
        p = social_post(node.get("canonicalUrl") or node.get("url"))
        if p:
            label = node.get("title") or node.get("postTitle") or node.get("creator") or node.get("account") or node.get("brand") or node.get("author") or "原帖"
            who = node.get("creator") or node.get("account") or node.get("brand") or node.get("author")
            if isinstance(who, str) and who not in str(label):
                label = f"{who} · {label}"
            entries.setdefault(p, str(label))
    for p in post_links(card):
        entries.setdefault(p, "原帖")
    return entries


def original_source_entries(card):
    entries = {}
    for node in walk(card["evidence"]):
        if not isinstance(node, dict):
            continue
        url = node.get("url")
        if node.get("sourceType") and isinstance(url, str) and url.startswith("https://") and not social_post(url):
            entries.setdefault(url, node.get("title") or "原始来源")
    return entries


def profile_entries(card):
    entries = {}
    for node in walk(card["evidence"]):
        if not isinstance(node, dict):
            continue
        url = node.get("profileUrl") or node.get("url")
        if not isinstance(url, str) or not url.startswith("https://"):
            continue
        parts = urlsplit(url)
        valid = (parts.hostname in {"xiaohongshu.com", "www.xiaohongshu.com"} and re.fullmatch(r"/user/profile/[a-f0-9]{24}/?", parts.path))
        valid = valid or (parts.hostname in {"instagram.com", "www.instagram.com"} and re.fullmatch(r"/(?!p/|reel/|reels/)[\w.]+/?", parts.path))
        valid = valid or (parts.hostname in {"tiktok.com", "www.tiktok.com"} and re.fullmatch(r"/@[\w.]+/?", parts.path))
        if valid:
            entries.setdefault(url, node.get("name") or node.get("account") or node.get("brand") or node.get("creator") or "作者主页")
    return entries


def snapshots(card):
    result = []
    for node in walk(card["evidence"]):
        if isinstance(node, dict):
            for key in ["observedAt", "latestObservedAt", "reviewedAt", "recordedAt", "observedLocalDate"]:
                value = node.get(key)
                if isinstance(value, str) and value.startswith("2026-"):
                    result.append(value)
            window = node.get("observationWindow")
            if isinstance(window, dict):
                for endpoint in ["from", "to"]:
                    value = window.get(endpoint)
                    if isinstance(value, str) and value.startswith("2026-"):
                        result.append(value)
    return list(dict.fromkeys(result))


def metric(value):
    if value is None:
        return "未取得"
    if value in {"收藏", "评论", "点赞", "赞", "喜欢", "-"}:
        return "未显示数字"
    return str(value)


def counter(data, *keys):
    for key in keys:
        value = data.get(key)
        if isinstance(value, (str, int, float)) and not isinstance(value, bool):
            return value
    return None


def metric_rows(card):
    rows = []
    for node in walk(card["evidence"]):
        if not isinstance(node, dict):
            continue
        link = social_post(node.get("canonicalUrl") or node.get("url"))
        if not link:
            continue
        data = node.get("metrics") or node.get("counts") or node.get("countsDisplay") or node
        likes = counter(data, "likesDisplay", "detailLikesDisplay", "likesDisplayed", "likes")
        saves = counter(data, "savesDisplay", "savesDisplayed", "saves")
        comments = counter(data, "commentsDisplayed", "commentsDisplay", "commentTotal", "commentsCount", "comments")
        if any(x is not None for x in [likes, saves, comments]):
            stamp = node.get("observedAt") or node.get("reviewedAt") or node.get("recordedAt") or "见源记录的轮次时点"
            if node.get("timePrecision"):
                stamp += "（案例级记录，非逐项计时）"
            rows.append((link, metric(likes), metric(saves), metric(comments), stamp))
    return list(dict.fromkeys(rows))


def esc(value):
    return str(value).replace("|", "\\|").replace("\n", " ")


def validate(data, archive_root=None):
    sources = {s["id"]: s for s in data["sources"]}
    assert len(sources) == len(data["sources"]), "Duplicate source ID"
    ids = [c["id"] for c in data["cases"]]
    assert len(ids) == len(set(ids)), "Duplicate evidence card ID"
    for c in data["cases"]:
        assert re.fullmatch(r"E\d{2}", c["id"]), c["id"]
        assert all(x in sources for x in c["sourceIds"]), c["id"]
        assert len(c["sourceIds"]) == len(set(c["sourceIds"])), c["id"]
        assert c["sourceRecordRefs"] and len(c["sourceRecordRefs"]) == len(set(c["sourceRecordRefs"])), c["id"]
        for key in ["readingNote", "observation", "responseParaphrase", "interpretation", "boundary"]:
            assert c[key].strip(), (c["id"], key)
    grouped = [cid for g in data["readingGroups"] for cid in g["caseIds"]]
    assert sorted(grouped) == sorted(ids), "Reading groups must cover each card exactly once"
    assert "xsec_token" not in json.dumps(data, ensure_ascii=False), "Session-bearing XHS URLs retained"
    verified = [s for s in data["sources"] if s["repositoryPath"]]
    assert all(s["repositoryMappingStatus"] == "verified_same_git_blob" for s in verified), "Source mapping not verified"
    for s in data["sources"]:
        assert re.fullmatch(r"[a-f0-9]{64}", s["sha256"]), s["id"]
        assert re.fullmatch(r"[a-f0-9]{40}", s["gitBlobSha1"]), s["id"]
        if s["repositoryPath"]:
            expected = f"https://github.com/{data['repository']}/blob/{data['sourceRepositorySnapshot']}/{s['repositoryPath']}"
            assert s["repositorySnapshotUrl"] == expected, s["id"]
            assert s["repositoryBlobSha1"] == s["gitBlobSha1"], s["id"]
        if archive_root:
            payload = (archive_root / s["archivePath"]).read_bytes()
            assert hashlib.sha256(payload).hexdigest() == s["sha256"], s["id"]
    return {"evidenceCards": len(ids), "sourceArchives": len(sources), "verifiedRepositorySources": len(verified),
            "distinctSocialPostUrls": len(set(p for c in data["cases"] for p in post_links(c))),
            "cardCountIsIndependentSampleSize": False, "allSocialLinksRefreshed": False,
            "targetedLiveRecheckIds": data.get("targetedLiveRecheckIds", [])}


def validate_document_links(output, data):
    """Check the bundle's relative links and explicit anchors; no network checks."""
    checked = 0
    documents = [output, output.parent / "CORE_INSIGHTS.md"]
    card_ids = {c["id"].lower() for c in data["cases"]}
    for document in documents:
        if not document.exists():
            continue
        content = document.read_text(encoding="utf-8")
        for target in re.findall(r"\]\(([^)\s]+)\)", content):
            if urlsplit(target).scheme:
                continue
            path, _, fragment = target.partition("#")
            destination = (document.parent / path).resolve() if path else document.resolve()
            assert destination.exists(), (document.name, target)
            if fragment:
                anchors = set(re.findall(r'<a id="([^"\s]+)"', destination.read_text(encoding="utf-8")))
                assert fragment in anchors, (document.name, target)
                if destination.name == "CORE_INSIGHTS_EVIDENCE.md" and re.fullmatch(r"e\d{2}", fragment):
                    assert fragment in card_ids, (document.name, target)
            checked += 1
    return checked


def render(data):
    lines = ["# 品牌跟进与情绪内容创作的证据索引", "", "[返回主干汇总](CORE_INSIGHTS.md)", "",
             "这里保存既有记录的摘录及本轮解释。原帖计数停留在各自读取时点；链接可能失效或要求登录。定点复核另行标明，E29复看已有对照图；其他链接没有全部重新访问，不把可点击当作实时可访问已验证。", "",
             "每张卡分开写**画面/文本、已读回应、本轮解释、边界**。回应为中文概括，除特别标示外不是逐字引文。卡片包括比较组、自制小样和方法核查，其数量不代表独立样本数。", "",
             "小红书保留原帖ID、规范链接及来源；裸链失效时，可从来源记录的作者主页与标题定位。访问限制与验证另行处理，不代表原帖不存在。", "",
             "## 按问题阅读", ""]
    by_id = {c["id"]: c for c in data["cases"]}
    group_by_case = {}
    for g in data["readingGroups"]:
        lines += [f"- [{g['title']}](#{g['id']})：{g['description']}"]
        group_by_case.update({cid: g for cid in g["caseIds"]})
    lines += ["", "<details>", "<summary>展开全部证据条目</summary>", ""]
    for g in data["readingGroups"]:
        lines += [f"**{g['title']}**", ""]
        lines += [f"- [{cid} · {by_id[cid]['title']}](#{cid.lower()})" for cid in g["caseIds"]]
        lines += [""]
    lines += ["</details>"]
    ordered_cases = [by_id[cid] for g in data["readingGroups"] for cid in g["caseIds"]]
    for c in ordered_cases:
        g = group_by_case[c["id"]]
        if c["id"] == g["caseIds"][0]:
            lines += ["", f"<a id=\"{g['id']}\"></a>", "", f"## {g['title']}", "", g["description"], ""]
        lines += ["", f"<a id=\"{c['id'].lower()}\"></a>", "", f"### {c['id']} · {c['title']}", "",
                  f"类型：{c['kind']}。{c['readingNote']}", ""]
        entries = post_entries(c)
        if entries:
            lines += ["原帖：" + " · ".join(f"[{esc(label)}]({p})" for p, label in entries.items()), ""]
        source_entries = original_source_entries(c)
        if source_entries:
            lines += ["原始来源：" + " · ".join(f"[{esc(label)}]({url})" for url, label in source_entries.items()), ""]
        profiles = profile_entries(c)
        if profiles:
            lines += ["主页定位：" + " · ".join(f"[{esc(label)}]({url})" for url, label in profiles.items()), ""]
        stamps = snapshots(c)
        if stamps:
            lines += ["源记录时点（不同动作不合并）：" + "；".join(stamps), ""]
        else:
            lines += ["源记录时点：见来源轮次或文件；未补造逐帖读取时间。", ""]
        rows = metric_rows(c)
        if rows:
            lines += ["<details>", "<summary>查看当次赞藏评与记录时点</summary>", "", "| 链接 | 赞 | 藏 | 评 | 该记录时点 |", "|---|---:|---:|---:|---|"]
            for link, likes, saves, comments, stamp in rows:
                lines.append(f"| [原帖]({link}) | {esc(likes)} | {esc(saves)} | {esc(comments)} | {esc(stamp)} |")
            lines += ["", "万、K、M保留原表显精度；其余按存档字段显示，不补更高精度。未取得或未显示数字不填零，具体原因见源记录。同号参照的形式、帖龄、目的与分发可能不同，不作为因果实验。", "", "</details>", ""]
        audio_series = c["evidence"].get("audioUsageSnapshots", []) if isinstance(c["evidence"], dict) else []
        if audio_series:
            lines += ["**音轨的重复读取：**", "", "| 音轨 | 首读时点与视频计数 | 后读时点与视频计数 | 净显示差 |", "|---|---|---|---:|"]
            for series in audio_series:
                lines += [f"| [{esc(series['name'])}]({series['url']}) | {esc(series['from']['at'])}：{series['from']['count']} | {esc(series['to']['at'])}：{series['to']['count']} | {series['displayDelta']} |"]
            lines += ["", "时点为UTC，保留原记录精度。这是各音轨的视频计数，不等于独立创作者、同编舞、全歌去重采用或独立观众；不同窗口不相加，不外推日增速或加速度。", ""]
        for label, key in [("看见/记录了什么", "observation"), ("已读回应", "responseParaphrase"), ("本轮解释", "interpretation"), ("边界与其他解释", "boundary")]:
            lines += [f"**{label}：** {c[key]}", ""]
        refs = " · ".join(f"[{sid}](#{sid.lower()})" for sid in c["sourceIds"])
        lines += [f"来源：{refs}。记录定位：" + "、".join(f"`{r}`" for r in c["sourceRecordRefs"]) + "。", ""]
    lines += ["<a id=\"sources\"></a>", "", "## 来源与版本", "",
              f"既有仓库资料固定到提交 `{data['sourceRepositorySnapshot']}`；有仓库映射的原始文件已逐字节核对Git blob SHA一致。本地历史材料只摘录本次使用部分，不伪造其原仓库路径。", "",
              "事实摘录由[data/core-insights-evidence.json](data/core-insights-evidence.json)生成。修改该JSON后，在仓库根目录运行 `python tools/generate_core_insights.py`，再加 `--check` 检查同步。主干汇总是研究解释，不是自动生成的结论。", ""]
    for s in data["sources"]:
        lines += [f"<a id=\"{s['id'].lower()}\"></a>", "", f"### {s['id']} · {s['title']}", "",
                  f"归档路径：`{s['archivePath']}`。", "", f"SHA-256：`{s['sha256']}`。", ""]
        if s["repositorySnapshotUrl"]:
            lines += [f"[固定版本原文件]({s['repositorySnapshotUrl']})；Git blob `{s['repositoryBlobSha1']}`，与本地摘录源一致。", ""]
        else:
            lines += ["本地归档；本次所引事实保存在证据JSON中，完整原文件未随本次提交发布。", ""]
    lines += ["## 口径", ""] + [f"- {x}" for x in data["scope"]]
    lines += ["", "当前权威入口：" + " · ".join(f"[{x['path']}]({x['url']})" for x in data["authorities"]), ""]
    return "\n".join(lines)


def main():
    root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=root / "docs/research/data/core-insights-evidence.json")
    parser.add_argument("--output", type=Path, default=root / "docs/research/CORE_INSIGHTS_EVIDENCE.md")
    parser.add_argument("--archive-root", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    data = json.loads(args.data.read_text(encoding="utf-8"))
    result = validate(data, args.archive_root)
    text = render(data)
    if args.check:
        assert args.output.read_text(encoding="utf-8") == text, "Generated appendix is stale"
    else:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(text, encoding="utf-8")
    result["internalLinksChecked"] = validate_document_links(args.output, data)
    print(json.dumps({"ok": True, "mode": "check" if args.check else "generate", **result}, ensure_ascii=True))


if __name__ == "__main__":
    main()
