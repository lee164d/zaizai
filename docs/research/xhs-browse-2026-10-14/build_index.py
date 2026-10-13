#!/usr/bin/env python3
"""Rebuild the local Chinese observation index without changing source batches.

Input: session.json and round-*.json arrays beside this script.
Output: observations.json (the original record objects) and README.md.
Only session.json's round_files property is updated. No network or dependencies.
"""

from __future__ import annotations

import argparse
import copy
import hashlib
import json
from pathlib import Path
import re
import sys
import tempfile
from urllib.parse import urlparse


class InputError(ValueError):
    pass


COMPANION_NAMES = ("audit-notes.json", "synthesis.json", "access-log.json")


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def formatted(value):
    return json.dumps(value, ensure_ascii=False, indent=2) + "\n"


def read_json(path):
    try:
        return json.loads(path.read_text(encoding="utf-8-sig"))
    except (OSError, json.JSONDecodeError) as exc:
        raise InputError(f"读取失败 {path.name}: {exc}") from exc


def batch_key(path):
    # round-01.json precedes its continuation, and round-9 precedes round-10.
    match = re.fullmatch(r"round-(\d+)(.*?)\.json", path.name)
    if not match:
        return (sys.maxsize, path.name)
    return (int(match.group(1)), match.group(2))


def identity(record):
    if record.get("id"):
        return ("post", str(record["id"]))
    url = record.get("url")
    if isinstance(url, str):
        match = re.search(r"/(?:explore|discovery/item)/([0-9a-fA-F]{24})(?:[/?#]|$)", url)
        if match:
            return ("post", match.group(1))
        return ("url", url)
    return None


def sequence_key(record, where):
    value = record.get("sequence")
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise InputError(f"{where}: sequence 必须为正整数或缺失，实际为 {value!r}")
    return value


def load_batches(directory):
    paths = sorted(directory.glob("round-*.json"), key=batch_key)
    if not paths:
        raise InputError("没有找到 round-*.json")
    records, origins, sequences, missing_identities = [], [], {}, {}
    duplicate_count = 0
    for path in paths:
        batch = read_json(path)
        if not isinstance(batch, list):
            raise InputError(f"{path.name}: 顶层必须为数组")
        for offset, record in enumerate(batch, 1):
            where = f"{path.name}[{offset}]"
            if not isinstance(record, dict):
                raise InputError(f"{where}: 每条记录必须为对象")
            seq = sequence_key(record, where)
            key = identity(record)
            existing = sequences.get(seq) if seq is not None else missing_identities.get(key)
            if existing is not None:
                if canonical(records[existing]) != canonical(record):
                    reason = f"sequence={seq}" if seq is not None else f"缺少 sequence 的相同原帖 {key}"
                    raise InputError(f"记录冲突（{reason}）：{origins[existing][0]} 与 {where}。未覆盖输出，请先核对来源。")
                origins[existing].append(where)
                duplicate_count += 1
                continue
            index = len(records)
            records.append(record)
            origins.append([where])
            if seq is not None:
                sequences[seq] = index
            elif key is not None:
                missing_identities[key] = index
    # Keep source order: missing sequences must not be silently assigned or moved.
    return paths, records, origins, duplicate_count


def cell(value):
    if value is None:
        return "未记录"
    if isinstance(value, bool):
        return "是" if value else "否"
    if isinstance(value, (dict, list)):
        value = canonical(value)
    return str(value).replace("\\", "\\\\").replace("|", "\\|").replace("\r\n", "<br>").replace("\n", "<br>")


def first(record, *fields):
    for field in fields:
        if field in record:
            return record[field]
    return None


def link(label, url):
    if not isinstance(url, str) or not url.startswith(("https://", "http://")):
        return cell(label) + "（链接未记录）"
    label = cell(label).replace("[", "\\[").replace("]", "\\]")
    return f"[{label}](<{url}>)"


def metrics(record):
    groups = []
    for field in ("metrics_before", "metrics"):
        group = record.get(field)
        if isinstance(group, dict):
            values = [first(group, "likes_display", "likes", "detail_likes_display"), first(group, "saves_display", "saves"), first(group, "comments_display", "comments")]
            groups.append(" / ".join(cell(value) for value in values) + f"（{field}）")
            # Feed and retry snapshots can differ: never substitute one silently.
            basic = {"likes_display", "likes", "detail_likes_display", "saves_display", "saves", "comments_display", "comments"}
            extra = {key: value for key, value in group.items() if key not in basic}
            if extra:
                groups.append("其他原始计数快照：" + cell(extra))
    return "<br>".join(groups) if groups else "未记录"


def evidence_scope(record):
    fields = ("visual", "content_observation", "visual_scope", "comments_scope", "comment_scope", "scope", "evidence_status")
    return "<br>".join(f"{field}：{cell(record[field])}" for field in fields if field in record) or "未记录"


def engagement(record):
    parts = []
    if "engagement" in record:
        translations = {"none": "未操作", "liked_and_saved_verified": "已点赞、收藏并核对"}
        parts.append(translations.get(record["engagement"], cell(record["engagement"])))
    for key, label in (("liked", "点赞"), ("saved", "收藏")):
        if key in record:
            parts.append(f"{label}：{cell(record[key])}")
    for key in ("after", "after_saves_display"):
        if key in record:
            parts.append(f"操作后 {key}：{cell(record[key])}")
    actions = record.get("actions")
    if isinstance(actions, dict):
        for key, value in actions.items():
            if key != "proof":
                labels = {"liked": "点赞", "saved": "收藏", "verified_likes_display": "核对后点赞显示值", "verified_saves_display": "核对后收藏显示值"}
                parts.append(f"actions.{labels.get(key, key)}：{cell(value)}")
    proofs = [record.get("proof"), actions.get("proof") if isinstance(actions, dict) else None]
    for proof in dict.fromkeys(value for value in proofs if isinstance(value, str)):
        if "/" not in proof and "\\" not in proof:
            parts.append(f"[操作凭证](<{proof}>)")
        else:
            parts.append(f"操作凭证路径：{cell(proof)}")
    return "；".join(parts) or "未记录"


def profile(record):
    groups = []
    for field in ("profile", "author_profile"):
        value = record.get(field)
        if isinstance(value, dict):
            parts = []
            if value.get("url"):
                parts.append(link("主页", value["url"]))
            labels = {"followers_display": "粉丝显示值", "total_likes_saves_display": "总赞藏显示值", "likes_saves_display": "总赞藏显示值", "bio": "简介", "scope": "核对范围", "gender": "性别"}
            for key, item in value.items():
                if key != "url":
                    parts.append(f"{labels.get(key, key)}：{cell(item)}")
            groups.append(f"{field}：" + "<br>".join(parts))
    if groups:
        return "<br>".join(groups)
    parts = []
    for key in ("creator_scale", "audience_identity"):
        if key in record:
            parts.append(f"{key}：{cell(record[key])}")
    return "主页核对未记录" + ("；" + "；".join(parts) if parts else "")


def boundaries(record):
    parts = []
    for field in ("alternative", "limitations", "limits", "counterevidence"):
        if field in record:
            value = record[field]
            text = "；".join(cell(item) for item in value) if isinstance(value, list) else cell(value)
            parts.append(f"{field}：{text}")
    return "<br>".join(parts)


def adaptation(record):
    parts = [f"{field}：{cell(record[field])}" for field in ("adaptation_hypothesis", "zaizai_adaptation_hypothesis") if field in record]
    return "<br>".join(parts) or "未记录"


def observation_time(record):
    text = cell(record.get("observed_at"))
    if "observation_time_precision" in record:
        text += "（记录精度：" + cell(record["observation_time_precision"]) + "）"
    return text


def comment_lines(record):
    lines = []
    found = False
    for field in ("comments", "comments_observed"):
        if field not in record:
            continue
        found = True
        comments = record[field]
        if not isinstance(comments, list):
            lines.append(f"- {field} 原始值：{cell(comments)}")
            continue
        if not comments:
            lines.append(f"- {field} 为实际空数组；不代表原帖无评论。")
        for comment in comments:
            if isinstance(comment, str):
                lines.append(f"- 记录文本（未记录评论层级及赞数）：{cell(comment)}")
                continue
            if not isinstance(comment, dict):
                lines.append(f"- 原始记录：{cell(comment)}")
                continue
            if "paraphrase" in comment:
                label, text = "观察者转述", comment["paraphrase"]
            elif "quote" in comment:
                label, text = "摘录" if comment.get("excerpt") else "记录引文", comment["quote"]
            elif isinstance(comment.get("excerpt"), str):
                label, text = "摘录", comment["excerpt"]
            else:
                label, text = "记录文本", comment.get("text", "文本未记录")
            extra = []
            for key, value in comment.items():
                if key not in {"text", "quote", "paraphrase", "excerpt"}:
                    extra.append(f"{key}={cell(value)}")
            lines.append(f"- {label}：{cell(text)}" + ("（" + "；".join(extra) + "）" if extra else ""))
    if not found:
        lines.append("- 评论证据未记录。")
    return lines


def markdown(session, paths, records, origins, duplicate_count, companion_names=(), synthesis=None):
    status = session.get("status", "未记录")
    status_label = {"in_progress": "进行中", "completed": "已完成", "complete": "已完成"}.get(status, str(status))
    lines = [
        "# 小红书第三轮工作风格与情绪价值观察 · 2026-10-14",
        "",
        f"**本轮状态：{status_label}（session.status={cell(status)}）**。计划观察窗口：{cell(session.get('started_at'))} 至 {cell(session.get('planned_end_at'))}（UTC）；时区：{cell(session.get('timezone'))}。计划时长不等于已完成时长，状态按 session.json 记录。",
        "",
        "样本来自用户个性化推荐流、情感栏目及少量关联主页，不代表小红书全市场。作者或评论者的人口统计未经核实时保持未知；互动量不是独立人数、因果证据或初主升判定。默认排序评论及已展开回复也不是全量评论。",
        "",
        f"观察方法：{cell(session.get('method'))}",
        "",
        f"当前合并 **{len(records)} 条观察记录**，来自 **{len(paths)} 个批次**；完全相同的重复记录已去重 {duplicate_count} 条。相同作品若有不同 sequence，保留为不同观察，不计作独立作品或传播验证。",
        "",
        "## 数据与复跑",
        "",
        "- 原始批次只读，统一数据在 [observations.json](observations.json)，本轮状态在 [session.json](session.json)。",
        "- 运行 `python build_index.py` 生成本页和统一数据，并同步 session.round_files；`python build_index.py --check` 仅检查，不写文件。",
        "- 有 sequence 时按 sequence 去重；同一 sequence 内容不同即报错并停止。缺少 sequence 时仅对同一原帖且内容完全相同的记录去重；来源缺失的 sequence 不补造。",
        "- 下面“索引号”只是本页位置；“来源序号”保留原始 sequence。原始字段名与值在统一 JSON 中保持不变；空值、缺失和不可读均不转成零。",
        "- 计数保留原站显示形式与观察时刻，不把“万”级舍入值还原为精确计数。操作前/操作后字段分开。",
        "",
        "批次：" + "、".join(f"[{path.name}]({path.name})" for path in paths),
        "",
        "## 观察索引",
        "",
        "| 索引号 / 来源序号 | 原帖与作者 | 观察时间 | 点赞 / 收藏 / 评论显示值 | 观察范围 | 解释及边界 | 在在适配假设 | 互动 / 主页核对 |",
        "|---|---|---|---|---|---|---|---|",
    ]
    actual_end = first(session, "ended_at", "finished_at", "actual_end_at")
    if actual_end is not None:
        lines.insert(4, f"实际结束时间（session 记录）：{cell(actual_end)}。")
        lines.insert(5, "")
    companion_labels = {"audit-notes.json": "证据审计（不新增原站样本）", "synthesis.json": "本轮归纳与待验证解释", "access-log.json": "访问失败与不完整观察记录"}
    if companion_names:
        links = " · ".join(f"[{companion_labels.get(name, name)}]({name})" for name in companion_names)
        insert_at = lines.index("## 观察索引")
        lines[insert_at:insert_at] = [links, "", "这些文件是对已记录观察的审计或归纳；不替代原帖事实，不计作额外样本。", ""]
    if isinstance(synthesis, dict) and isinstance(synthesis.get("findings"), list):
        overview = ["## 本轮可读归纳", "", "以下由 [synthesis.json](synthesis.json) 自动生成，是有限样本解释；具体证据与边界见该文件和下表。", ""]
        for finding in synthesis["findings"]:
            if isinstance(finding, dict):
                overview.extend([f"- **{cell(finding.get('name'))}**：{cell(finding.get('interpretation'))}", ""])
        insert_at = lines.index("## 数据与复跑")
        lines[insert_at:insert_at] = overview
    for index, record in enumerate(records, 1):
        seq = record.get("sequence")
        conclusion = cell(record.get("interpretation"))
        if boundaries(record):
            conclusion += "<br>边界/替代解释：" + boundaries(record)
        lines.append("| " + " | ".join([
            f"[{index:02d}](#record-{index:02d}) / {cell(seq)}",
            link(record.get("title", "标题未记录"), record.get("url")) + "<br>作者：" + cell(record.get("author")),
            observation_time(record),
            metrics(record),
            evidence_scope(record),
            conclusion,
            adaptation(record),
            engagement(record) + "<br>" + profile(record),
        ]) + " |")
    lines.extend(["", "## 评论证据与来源定位", ""])
    for index, (record, source_locations) in enumerate(zip(records, origins), 1):
        lines.extend([
            f'<a id="record-{index:02d}"></a>',
            "",
            f"### {index:02d} · {cell(record.get('title', '标题未记录'))}",
            "",
            f"原帖：{link(record.get('title', '原帖'), record.get('url'))}；作者：{cell(record.get('author'))}；观察于：{observation_time(record)}。",
            "",
            "来源位置：" + "、".join(f"`{location}`" for location in source_locations) + "。",
            "",
            f"发布/编辑显示值：{cell(first(record, 'published_display', 'post_age_display'))}。进入原因/来源：{cell(first(record, 'entry_reason', 'entry_source', 'source'))}。",
            "",
            f"观察范围：{evidence_scope(record)}",
            "",
        ])
        lines.extend(comment_lines(record))
        lines.extend(["", f"解释：{cell(record.get('interpretation'))}", ""])
        if boundaries(record):
            lines.extend([f"替代解释与边界：{boundaries(record)}", ""])
        lines.extend([
            f"在在适配假设（非市场验证结论）：{adaptation(record)}",
            "",
            f"互动动作：{engagement(record)}",
            "",
            f"主页核对：{profile(record)}",
            "",
        ])
    return "\n".join(lines).rstrip() + "\n"


def atomic_write(path, text):
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n", dir=path.parent, prefix=f".{path.name}.", suffix=".tmp", delete=False) as handle:
        temporary = Path(handle.name)
        handle.write(text)
    try:
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def fingerprint(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def validate_references(directory, records):
    """Validate recorded URL syntax and local evidence; no external requests."""
    for index, record in enumerate(records, 1):
        urls = [record.get("url")]
        for field in ("profile", "author_profile"):
            if isinstance(record.get(field), dict):
                urls.append(record[field].get("url"))
        for url in (item for item in urls if item is not None):
            if not isinstance(url, str):
                raise InputError(f"第 {index} 条 URL 不是字符串")
            parsed = urlparse(url)
            if parsed.scheme not in {"http", "https"} or not parsed.hostname:
                raise InputError(f"第 {index} 条 URL 结构无效：{url}")
        if record.get("id") and record.get("url") and str(record["id"]) not in record["url"]:
            raise InputError(f"第 {index} 条原帖 ID 与 URL 不一致")
        actions = record.get("actions")
        proofs = [record.get("proof"), actions.get("proof") if isinstance(actions, dict) else None]
        for proof in (item for item in proofs if item is not None):
            if not isinstance(proof, str):
                raise InputError(f"第 {index} 条 proof 不是字符串")
            target = (directory / proof).resolve()
            if not target.is_relative_to(directory) or not target.is_file():
                raise InputError(f"第 {index} 条凭证缺失或不在本轮目录：{proof}")


def build(directory, check=False):
    session_path = directory / "session.json"
    before_paths = sorted(directory.glob("round-*.json"), key=batch_key)
    companion_names = [name for name in COMPANION_NAMES if (directory / name).is_file()]
    inputs = [session_path, *before_paths, *(directory / name for name in companion_names)]
    signatures = {path: fingerprint(path) for path in inputs}
    session = read_json(session_path)
    if not isinstance(session, dict):
        raise InputError("session.json 顶层必须为对象")
    paths, records, origins, duplicates = load_batches(directory)
    validate_references(directory, records)
    companion_data = {name: read_json(directory / name) for name in companion_names}
    updated_session = copy.deepcopy(session)
    updated_session["round_files"] = [path.name for path in paths]
    outputs = {
        directory / "observations.json": formatted(records),
        directory / "README.md": markdown(updated_session, paths, records, origins, duplicates, companion_names, companion_data.get("synthesis.json")),
    }
    # Do not overwrite a concurrently written source or session snapshot.
    current_companions = [name for name in COMPANION_NAMES if (directory / name).is_file()]
    if paths != before_paths or sorted(directory.glob("round-*.json"), key=batch_key) != paths or current_companions != companion_names or any(fingerprint(path) != digest for path, digest in signatures.items()):
        raise InputError("生成期间输入发生变化；未写文件，请重新运行。")
    outdated = []
    for path, expected in outputs.items():
        actual = path.read_text(encoding="utf-8-sig") if path.exists() else None
        if actual != expected:
            outdated.append(path.name)
    if session.get("round_files") != updated_session["round_files"]:
        outdated.append("session.json:round_files")
    if check:
        if outdated:
            raise InputError("索引不同步：" + "、".join(outdated))
    else:
        for path, text in outputs.items():
            atomic_write(path, text)
        if session.get("round_files") != updated_session["round_files"]:
            atomic_write(session_path, formatted(updated_session))
    print(f"{'CHECK OK' if check else 'BUILT'}: {len(records)} records, {len(paths)} batches, {duplicates} identical duplicates removed; source batches unchanged")
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="只检查派生数据与索引是否一致")
    parser.add_argument("--directory", type=Path, default=Path(__file__).resolve().parent, help="输入/输出目录，默认脚本所在目录")
    arguments = parser.parse_args()
    try:
        return build(arguments.directory.resolve(), arguments.check)
    except (InputError, OSError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

