#!/usr/bin/env python3
"""Generate the GitHub casebook from its sole structured fact source.

Run from the publication directory (or use an absolute script path elsewhere):
    python tools/generate_frontier_video_casebook.py
    python tools/generate_frontier_video_casebook.py --check

Only docs/production/FRONTIER_VIDEO_CASEBOOK.md is written. The generator uses
the standard library, never fetches URLs, and never changes the source JSON.
Source and output paths are resolved relative to this script, not the shell cwd.
--check validates the source and compares the expected UTF-8/LF output without
writing. Add or edit facts in the JSON, not in this generated Markdown.
"""

from __future__ import annotations

import argparse
from collections import Counter
from datetime import date, datetime, timezone
import difflib
import json
from pathlib import Path
import re
import sys
from urllib.parse import quote, urlsplit


PUBLICATION_ROOT = Path(__file__).resolve().parents[1]
SOURCE_PATH = PUBLICATION_ROOT / "docs/production/data/frontier-video-cases.json"
OUTPUT_PATH = PUBLICATION_ROOT / "docs/production/FRONTIER_VIDEO_CASEBOOK.md"
GROUPS = (
    ("main_case", "主要作品", "主要作品"),
    ("engineering_reference", "工程参考", "工程参考"),
    ("counterevidence", "对照与反证", "对照与反证"),
    ("method_history", "方法历史", "方法历史与公开解释"),
)
METRICS = (
    ("views", "浏览"),
    ("likes", "赞"),
    ("reposts", "转帖"),
    ("replies", "回复"),
    ("bookmarks", "收藏"),
)


class SourceError(ValueError):
    """The source is inconsistent or cannot be rendered without guessing."""


def unique_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise SourceError(f"duplicate JSON object key: {key}")
        result[key] = value
    return result


def require_text(value, context):
    if not isinstance(value, str) or not value.strip():
        raise SourceError(f"{context}: expected a nonempty string")
    return value


def one_line(value):
    return " ".join(str(value).split())


def label(value):
    return one_line(value).replace("[", r"\[").replace("]", r"\]")


def require_url(value, context):
    value = require_text(value, context)
    parsed = urlsplit(value)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise SourceError(f"{context}: expected a public http(s) URL")
    if parsed.username or parsed.password:
        raise SourceError(f"{context}: credentials must not appear in a URL")
    return value


def original_key(url):
    """Deduplicate X status IDs even if the author handle or host differs."""
    parsed = urlsplit(url)
    if parsed.hostname in ("x.com", "www.x.com", "twitter.com", "www.twitter.com"):
        match = re.search(r"/status/(\d+)(?:/|$)", parsed.path)
        if match:
            return "x-status:" + match.group(1)
    return parsed._replace(fragment="").geturl().rstrip("/")


def utc_time(value, context):
    try:
        parsed = datetime.fromisoformat(require_text(value, context).replace("Z", "+00:00"))
    except ValueError as exc:
        raise SourceError(f"{context}: expected an ISO timestamp") from exc
    if parsed.tzinfo is None:
        raise SourceError(f"{context}: timestamp must include a timezone")
    return parsed.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")


def validate(data):
    if not isinstance(data, dict) or not isinstance(data.get("cases"), list):
        raise SourceError("expected a JSON object with cases[]")
    cases = data["cases"]
    require_text(data.get("updated_at"), "updated_at")
    utc_time(data["updated_at"], "updated_at")
    scope = data.get("scope")
    if not isinstance(scope, dict):
        raise SourceError("expected scope object")
    if type(scope.get("record_count")) is not int or scope["record_count"] != len(cases):
        raise SourceError("scope.record_count does not equal len(cases)")
    allowed = {role for role, _, _ in GROUPS}
    declared = scope.get("role_counts")
    if not isinstance(declared, dict) or set(declared) != allowed:
        raise SourceError("scope.role_counts must contain exactly the four known groups")
    if any(type(value) is not int or value < 0 for value in declared.values()):
        raise SourceError("scope.role_counts must contain nonnegative integers")

    ids, posts, counts = set(), set(), Counter()
    for case in cases:
        if not isinstance(case, dict):
            raise SourceError("every case must be an object")
        case_id = require_text(case.get("id"), "case.id")
        if case_id in ids:
            raise SourceError(f"duplicate case id: {case_id}")
        ids.add(case_id)
        role = case.get("selection_role")
        if role not in allowed:
            raise SourceError(f"{case_id}: unknown selection_role {role!r}")
        counts[role] += 1
        require_text(case.get("title"), f"{case_id}.title")
        creator = case.get("creator")
        if not isinstance(creator, dict):
            raise SourceError(f"{case_id}: expected creator object")
        require_text(creator.get("name") or creator.get("handle"), f"{case_id}.creator")
        published = require_text(case.get("publication_date"), f"{case_id}.publication_date")
        if published != "unknown":
            try:
                date.fromisoformat(published)
            except ValueError as exc:
                raise SourceError(f"{case_id}: invalid publication_date") from exc

        urls = case.get("urls")
        if not isinstance(urls, dict):
            raise SourceError(f"{case_id}: expected urls object")
        original = urls.get("original_post")
        if original is not None:
            key = original_key(require_url(original, f"{case_id}.original_post"))
            if key in posts:
                raise SourceError(f"duplicate original post: {original}")
            posts.add(key)
        for field in ("source", "live", "disclosures"):
            values = urls.get(field, [])
            if not isinstance(values, list):
                raise SourceError(f"{case_id}.urls.{field}: expected a list")
            for value in values:
                require_url(value, f"{case_id}.urls.{field}")
        if not original and not any(urls.get(k) for k in ("source", "live", "disclosures")):
            raise SourceError(f"{case_id}: no source link for the reading index")
        workflow = case.get("workflow", {})
        if not isinstance(workflow, dict):
            raise SourceError(f"{case_id}: expected workflow object")
        require_text(workflow.get("route"), f"{case_id}.workflow.route")
        require_text(workflow.get("boundary"), f"{case_id}.workflow.boundary")
        attribution = case.get("model_attribution", {})
        if not isinstance(attribution, dict):
            raise SourceError(f"{case_id}: expected model_attribution object")
        require_text(attribution.get("claim"), f"{case_id}.model_attribution.claim")

        snapshots = case.get("metrics_snapshots", [])
        if not isinstance(snapshots, list):
            raise SourceError(f"{case_id}.metrics_snapshots: expected a list")
        for snapshot in snapshots:
            if not isinstance(snapshot, dict):
                raise SourceError(f"{case_id}: expected metric snapshot object")
            utc_time(snapshot.get("observed_at"), f"{case_id}.metrics.observed_at")
            values = snapshot.get("values")
            if not isinstance(values, dict) or not values:
                raise SourceError(f"{case_id}: empty metrics values")
            for key, _ in METRICS:
                if key in values and (type(values[key]) is not int or values[key] < 0):
                    raise SourceError(f"{case_id}.{key}: expected a nonnegative integer")
                if f"{key}_display" in values:
                    require_text(values[f"{key}_display"], f"{case_id}.{key}_display")
            if not any(key in values or f"{key}_display" in values for key, _ in METRICS):
                raise SourceError(f"{case_id}: no supported metric to render")
    if {role: counts[role] for role in allowed} != declared:
        raise SourceError("scope.role_counts do not equal actual case groups")


def link(text, url):
    # Parentheses in URLs must not terminate a CommonMark link.
    target = quote(url, safe=":/?#[]@!$&'*+,;=%~-._")
    return f"[{text}]({target})"


def source_line(case):
    urls, links = case["urls"], []
    if urls.get("original_post"):
        links.append(link("原帖", urls["original_post"]))
    if urls.get("source"):
        source = urls["source"][0]
        title = "固定工程" if re.search(r"/tree/[0-9a-f]{40}(?:/|$)", source) else "公开工程"
        links.append(link(title, source))
    if urls.get("live"):
        links.append(link("在线呈现", urls["live"][0]))
    if not urls.get("original_post") and urls.get("disclosures"):
        links.append(link("作者/方法披露", urls["disclosures"][0]))
    return "来源：" + " · ".join(links) + "。"


def publication_label(case):
    published = case["publication_date"]
    if published == "unknown":
        return "首次公开日期未定"
    basis = case.get("publication_date_basis", "")
    if "prompt 回复" in basis:
        return f"prompt 回复 {published}（UTC）"
    original = case["urls"].get("original_post") or ""
    if re.search(r"https://(?:www\.)?(?:x|twitter)\.com/.+/status/\d+", original):
        return f"{published}（原帖 UTC）"
    return f"{published}（文章/方法记录）"


def route_line(case):
    workflow = case["workflow"]
    text = one_line(workflow["route"]).rstrip("。") + "。" + one_line(case["model_attribution"]["claim"])
    manifest = workflow.get("texture_manifest")
    if isinstance(manifest, dict):
        # Values are copied from the source manifest; not runtime RAM or speed.
        for key in ("texture_count", "texture_bytes", "archive_count"):
            if type(manifest.get(key)) is not int or manifest[key] < 0:
                raise SourceError(f"{case['id']}.texture_manifest.{key}: expected a nonnegative integer")
        text += (
            f"纹理清单：{manifest['texture_count']:,} 项、"
            f"{manifest['texture_bytes']:,} bytes、{manifest['archive_count']} 包。"
        )
        if workflow.get("steps"):
            text += one_line(workflow["steps"][-1])
    # Keep explicit BGM provenance visible without duplicating any music claim.
    for asset in case.get("external_assets", []):
        if "BGM" in asset:
            text += one_line(asset)
    return "路线/工具：" + text


def boundary_line(case):
    text = one_line(case["workflow"]["boundary"])
    checkpoint = case["workflow"].get("reported_checkpoint")
    if isinstance(checkpoint, dict):
        text += f" {one_line(checkpoint['name'])}：" + one_line(checkpoint["boundary"])
    rights = case.get("rights")
    if isinstance(rights, dict) and rights.get("boundary"):
        text += " " + one_line(rights["boundary"])
    return "核心边界：" + text


def metrics_line(case):
    snapshots = case.get("metrics_snapshots", [])
    if not snapshots:
        return "原站计数：本记录未采集；工程、方法或线索不据此算成高传播作品。"
    parts = []
    for snapshot in snapshots:
        values, entries = snapshot["values"], []
        for key, title in METRICS:
            if f"{key}_display" in values:
                display = one_line(values[f"{key}_display"]) + "（页面约数）"
            elif key in values:
                display = f"{values[key]:,}"
            else:
                continue
            entries.append(f"{title} {display}")
        precision = one_line(snapshot.get("time_precision") or "原记录未说明精度")
        parts.append(
            " · ".join(entries) + "；采集 "
            + utc_time(snapshot["observed_at"], "metrics.observed_at")
            + f"（{precision}）"
        )
    return "原站快照：" + "；另一次快照：".join(parts) + "。"


def render(data):
    validate(data)
    total, counts = len(data["cases"]), data["scope"]["role_counts"]
    summary = "、".join(f"{short} {counts[role]}" for role, short, _ in GROUPS)
    lines = [
        "# 前沿代码视频案例索引", "",
        "[返回能力研究正文](FRONTIER_VIDEO_CAPABILITIES.md)", "",
        f"本索引对应 **{total} 条不同作品、支持实验或方法记录，不是 {total} 部已经完整观看的影片**。只有明确标注的原站抽帧、在线演示及静态源码已核；未执行陌生工程，未以截图代替完整动作和声音验收。", "",
        "[结构化案例 JSON](data/frontier-video-cases.json) 是唯一结构化事实源；本页从该文件生成，只作 GitHub 阅读索引。更完整的来源等级、素材、人力、失败与未知项请回 JSON。少量非 5.5 工程对照已明确标注，不能计作 5.5 作品。原站计数是观察时快照，不能相加为独立受众；未列计数表示未采集，不表示零传播。", "",
        f"数据版本：\x60{data['updated_at']}\x60。分组：{summary}。所有计数采集时间使用 UTC；“日期”依具体原帖、文章或回复而定，不保证首次公开日。", "",
        "导航：[主要作品](#主要作品) · [工程参考](#工程参考) · [对照与反证](#对照与反证) · [方法历史与公开解释](#方法历史与公开解释)", "",
    ]
    for role, _, heading in GROUPS:
        lines += [f"## {heading}", ""]
        for case in data["cases"]:
            if case["selection_role"] != role:
                continue
            creator = case["creator"].get("name") or case["creator"]["handle"]
            lines += [
                f"### {label(case['title'])} — {label(creator)} · {publication_label(case)}", "",
                source_line(case), "",
                route_line(case), "",
                boundary_line(case), "",
                metrics_line(case), "",
            ]
    return "\n".join(lines).rstrip() + "\n"


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="validate and fail if generated Markdown differs; do not write")
    args = parser.parse_args(argv)
    try:
        data = json.loads(SOURCE_PATH.read_text(encoding="utf-8-sig"), object_pairs_hook=unique_keys)
        expected = render(data)
        current = OUTPUT_PATH.read_bytes() if OUTPUT_PATH.exists() else None
        expected_bytes = expected.encode("utf-8")
        if args.check:
            if current != expected_bytes:
                before = current.decode("utf-8-sig") if current is not None else ""
                diff = difflib.unified_diff(before.splitlines(), expected.splitlines(), fromfile=str(OUTPUT_PATH), tofile="generated", lineterm="")
                print("\n".join(list(diff)[:100]), file=sys.stderr)
                print("Casebook is out of date. Run the generator without --check.", file=sys.stderr)
                return 1
            print(f"OK: {len(data['cases'])} cases; groups, IDs, original posts, and generated Markdown match.")
            return 0
        if current == expected_bytes:
            print(f"Unchanged: {len(data['cases'])} cases.")
        else:
            OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
            OUTPUT_PATH.write_bytes(expected_bytes)
            print(f"Generated: {len(data['cases'])} cases -> {OUTPUT_PATH}")
        return 0
    except (OSError, ValueError, TypeError, KeyError) as exc:
        print(f"Casebook error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())

