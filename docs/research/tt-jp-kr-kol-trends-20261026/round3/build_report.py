"""Build the third-round README.md and index.html; Python stdlib only.

Run: python build_report.py
Optional input: python build_report.py --input path/to/observations.json
Only the two report files beside this script are written. Source data is read-only.
Accounts appear in source order. Their report fields supply the short overview;
there are no account-specific conclusions or IDs in this generator. Detailed
evidence and scope limits remain collapsed behind the overview.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
from collections import defaultdict
from datetime import datetime, timezone, timedelta
from pathlib import Path


HERE = Path(__file__).resolve().parent
BASE_LIMITS = [
    "最新10条卡片不等于近10天；未核日期的卡片不计为同期趋势证据。",
    "卡片数据按记录中的点赞单位展示，不换算为播放；仅显示“1周前”的帖子保留日期边界未核。",
    "自有系列、季节题材、作者自称流行与已核跨作者采用分别记录；同名声音或标签本身不证明趋势。",
    "计数是原站一次累计快照，不能推出净增益、投放效果或购买/到访转化。",
    "不计算趋势阶段比例，不做日韩国家比较；国籍自述、账号市场和受众所在地分别记录。",
    "产品提及、平台品牌合作标识、既有合作背景分别保存；未见标识不等于无商业关系。",
    "画面以片段/封面观察为主，评论为默认可见摘录；不是完整观看或代表性抽样。",
]


def e(value):
    return html.escape(str(value), quote=True)


def md(value):
    return str(value).replace("|", "\\|").replace("\n", " ")


def as_text(value):
    if isinstance(value, list):
        return "、".join(str(x) for x in value)
    if isinstance(value, dict):
        return json.dumps(value, ensure_ascii=False)
    return str(value)


def first_field(record, *names, default=None):
    """Read schema aliases without treating a numeric zero as missing."""
    for name in names:
        value = record.get(name)
        if value is not None and value != "" and value != []:
            return value
    return default


def normalized_records(data):
    """Return render-only copies; leave facts and their original keys untouched."""
    posts = []
    for original in data.get("posts", []):
        p = dict(original)
        p["account"] = first_field(p, "account", "account_id")
        p["comments"] = first_field(p, "comments", "comments_count")
        p["tags"] = first_field(p, "tags", "hashtags", default=[])
        p["date_display"] = first_field(p, "date_display", "published_display")
        p["visual"] = first_field(p, "visual", "visual_observation", "observation", default="")
        posts.append(p)
    comments = []
    for original in data.get("comments", []):
        c = dict(original)
        c["post"] = first_field(c, "post", "post_id")
        c["meaning"] = first_field(c, "meaning", "interpretation")
        comments.append(c)
    return posts, comments


def link(label, url):
    return f'<a href="{e(url)}" target="_blank" rel="noopener noreferrer">{e(label)}</a>'


def post_metric(p):
    bits = [str(p.get("date_display") or "日期待核")]
    if bits[0] in ("1周前", "1 周前", "一周前"):
        bits[0] += "（边界未核）"
    for key, label in (("likes", "赞"), ("comments", "评")):
        if p.get(key) is not None:
            bits.append(f'{p[key]}{label}')
    return " · ".join(bits)


def get_row(a, posts):
    default = (a.get("name", a.get("handle", a["id"])),
               posts[0].get("classification", "待核") if posts else "待核",
               posts[0].get("visual", posts[0].get("evidence_depth", "尚无画面记录")) if posts else "尚无帖子记录",
               "待定 · 新增候选")
    name, follow, expression, keep = default
    overrides = a.get("report") or {}
    return {"name": overrides.get("name", name), "follow": overrides.get("follow", follow),
            "expression": overrides.get("expression", expression), "keep": overrides.get("keep", keep)}


def conclusions(data):
    """Describe coverage only; never infer trend adoption from matching IDs/tags."""
    summary = data.get("summary")
    if isinstance(summary, str) and summary.strip():
        return [summary.strip()]
    if isinstance(summary, list) and summary:
        return [as_text(item) for item in summary]
    if isinstance(summary, dict) and summary:
        return [f"{key}：{as_text(value)}" for key, value in summary.items()]
    result = ["每个账号只概述跟什么、怎么表达和本次数据，随后看下一个；疑点留在折叠证据中。"]
    observed_text = " ".join(
        as_text(a.get("report", {})) + " " + str(a.get("identity", ""))
        for a in data.get("accounts", [])
    )
    categories = []
    for label, terms in (
        ("美妆", ("美妆", "妆容", "猫妆", "上妆")),
        ("关系/日常", ("夫妻", "关系", "日常", "朋友")),
        ("感官/食物", ("感官", "食感", "试吃", "ASMR", "asmr")),
        ("穿搭/季节", ("穿搭", "季节", "万圣节")),
        ("舞蹈/音乐", ("舞蹈", "跟舞", "歌曲", "动作段落")),
    ):
        if any(term in observed_text for term in terms):
            categories.append(label)
    if categories:
        result.append("本轮已记录方向：" + "、".join(categories) + "。内容方向不等于已确认外部趋势。")
    return result


def display_time(value):
    if not value:
        return "未记录"
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            return str(value) + "（时区未标明）"
        return dt.astimezone(timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M:%S")
    except ValueError:
        return str(value)


def research_timing(data):
    start = display_time(data.get("started_at"))
    end = first_field(data, "ended_at", "finished_at", "completed_at", "research_completed_at")
    if end:
        return f"记录时段：{start}—{display_time(end)}（北京时间；含记录与整理，不等同纯浏览时长）"
    planned = data.get("planned_end_at")
    if planned:
        return f"开始：{start}；计划结束：{display_time(planned)}（北京时间；计划时间不是完成时间）"
    return f"开始：{start}（北京时间）；结束时间未记录"


def chain_block(record, index):
    """Make recorded decisions visible; never infer a decision from the finding."""
    raw = first_field(record, "decision", "decision_status", default="")
    decision = as_text(raw) if raw else "决策未记录"
    labels = {
        "skip_unconverged": "未收敛跳过", "unconverged_skip": "未收敛跳过",
        "enter_test": "进入测试", "entered_test": "进入测试",
        "test_failed": "测试未通过", "failed_test": "测试未通过",
        "not_accepted": "测试未通过",
    }
    decision_label = labels.get(decision, decision)
    tone = "not-confirmed"
    if decision_label in ("测试未通过", "未通过", "未收敛跳过"):
        tone = "not-accepted" if decision_label != "未收敛跳过" else "not-confirmed"
    title = first_field(record, "topic", "tag", "from", "id", default=f"链路 {index}")
    parts = [f'<details><summary>{e(as_text(title))} · <span class="chain-decision {tone}">{e(decision_label)}</span></summary>']
    if raw:
        parts.append(f'<p><strong>记录决策：</strong>{e(decision)}</p>')
    for key, value in record.items():
        if key in ("decision", "decision_status"):
            continue
        if key == "url":
            parts.append(f'<p>{link("打开链路来源", value)}</p>')
        else:
            parts.append(f'<p><span class="muted">{e(key)}：</span>{e(as_text(value))}</p>')
    parts.append('</details>')
    return "\n".join(parts)


def account_details(a, posts, comments):
    rows = [f'<p class="muted">{e(a.get("eligibility", "身份/范围待核"))}</p>']
    if a.get("identity"):
        rows.append(f'<p>{e(a["identity"])}</p>')
    if a.get("latest10_likes"):
        rows.append(f'<p class="muted">主页卡片赞：{e(" / ".join(map(str, a["latest10_likes"])))}。{e(a.get("latest10_status", "日期未逐条核，不能统称近10天。"))}</p>')
    for p in posts:
        rows.append(f'<article class="post"><p class="post-head">{link(p["id"], p["url"])} <span>{e(post_metric(p))}</span></p>')
        rows.append(f'<p>{e(p.get("caption", ""))}</p><p>{e(p.get("classification", ""))}</p>')
        for key, label in (("visual", "画面"), ("duration", "时长"), ("evidence_depth", "观察深度"),
                           ("sound", "音轨"), ("audio", "音轨记录"), ("brand_mention", "品牌提及"),
                           ("commercial_evidence", "商业证据"), ("promotional_disclosure", "页面披露"),
                           ("limits", "本帖边界"), ("decision", "本帖决策")):
            if p.get(key):
                rows.append(f'<p class="{"commercial" if key == "commercial_evidence" else "muted"}">{label}：{e(as_text(p[key]))}</p>')
        if p.get("tags"):
            rows.append(f'<p class="tags">{e(" ".join("#" + x for x in p["tags"]))}</p>')
        if p.get("saves") is not None or p.get("shares") is not None:
            rows.append(f'<p class="muted">收藏：{e(p.get("saves", "未核"))} · 分享：{e(p.get("shares", "未核"))}</p>')
        if p.get("bookmark_button_unlabeled") is not None:
            rows.append(f'<p class="muted">未标名按钮计数：{e(p["bookmark_button_unlabeled"])}；不当作已确认收藏。</p>')
        pcs = comments.get(p["id"], [])
        if pcs:
            rows.append(f'<details class="comments"><summary>评论摘录 {len(pcs)} 条</summary><ul>')
            for c in pcs:
                interpretation = f'；{e(c["meaning"])}' if c.get("meaning") else ""
                rows.append(f'<li><span class="muted">{e(c.get("type", "评论"))} · {e(c.get("likes", "未知"))}赞</span><br>{e(c.get("text", ""))}{interpretation}')
                if c.get("author_reply"):
                    rows.append(f'<p class="muted"><strong>作者回复（关联）：</strong>{e(as_text(c["author_reply"]))}</p>')
                rows.append('</li>')
            rows.append('</ul></details>')
        rows.append('</article>')
    return "\n".join(rows)


def record_details(title, records):
    parts = [f'<details><summary>{e(title)} · {len(records)}条</summary>']
    for record in records:
        parts.append('<div class="record">')
        for key, value in record.items():
            if key == "url":
                parts.append(f'<p>{link("打开来源", value)}</p>')
            else:
                parts.append(f'<p><span class="muted">{e(key)}：</span>{e(as_text(value))}</p>')
        parts.append('</div>')
    parts.append('</details>')
    return "\n".join(parts)


def adaptation_block(item, posts_by_id):
    """Render the recorded workflow without promoting generated drafts to approval."""
    raw_status = str(item.get("status") or "not_evaluated")
    negative = any(x in raw_status.lower() for x in (
        "not_accepted", "not_passed", "failed", "rejected", "未通过", "未验收", "不通过"
    ))
    if negative:
        status_label, status_class = "未通过 / 未验收 · 工作样张", "not-accepted"
    elif raw_status == "user_positive":
        status_label, status_class = "用户正向反馈 · 静态测试，非市场验收", "recorded-acceptance"
    elif raw_status in ("user_accepted", "accepted_by_user"):
        status_label, status_class = "记录：用户已验收", "recorded-acceptance"
    else:
        status_label, status_class = "尚未确认通过 · 以评价记录为准", "not-confirmed"

    def post_ref(value):
        value = str(value)
        p = posts_by_id.get(value)
        if p and p.get("url"):
            return link(value, p["url"]) + f' <span class="muted">{e(p.get("date_display") or "日期待核")}</span>'
        if value.startswith(("https://", "http://")):
            return link("参考链接", value)
        return e(value) + ' <span class="muted">（未匹配原帖）</span>'

    support = item.get("support") or []
    if not isinstance(support, list):
        support = [support]
    matched = [posts_by_id[str(value)] for value in support if str(value) in posts_by_id]
    support_accounts = {p.get("account") or p.get("account_id") for p in matched if p.get("account") or p.get("account_id")}
    fields = [
        ("标签 / 题材", e(item.get("topic") or item.get("tag") or "待记录")),
        ("支持帖子 support", "；".join(post_ref(x) for x in support) or "尚未记录"),
        ("核心结构 kernel", e(as_text(item.get("kernel") or "尚未记录"))),
        ("参考 reference", post_ref(item["reference"]) if item.get("reference") else "尚未记录"),
        ("复刻 replicate", e(as_text(item.get("replicate") or "尚未记录"))),
        ("改编 adapt", e(as_text(item.get("adapt") or "尚未记录"))),
        ("评价 evaluation", e(as_text(item.get("evaluation") or "尚未评价，不能视为通过"))),
    ]
    parts = [f'<article class="adaptation"><p><strong>适配闭环 · {e(item.get("id", "未编号"))}</strong></p>',
             f'<p class="adapt-status {status_class}"><strong>{e(status_label)}</strong></p>',
             '<p class="muted">标签 / 指定参考 → 支持证据 → 内核 → 选参照 → 复刻 / 适配 → 评价</p>',
             f'<p class="muted">支持项在本轮匹配到{len(matched)}条帖子、{len(support_accounts)}个账号；数量本身不证明同一内核。</p>']
    parts += [f'<p><strong>{label}：</strong>{value}</p>' for label, value in fields]
    for field, label in (("case_file", "完整案例记录"), ("prompt_file", "生成提示词")):
        if item.get(field):
            parts.append(f'<p>{link(label, item[field])}</p>')
    if item.get("exclude_from_kernel"):
        parts.append(f'<p class="muted">不纳入核心：{e(as_text(item["exclude_from_kernel"]))}</p>')
    if item.get("limits"):
        parts.append(f'<p class="adapt-limit"><strong>边界：</strong>{e(as_text(item["limits"]))}</p>')
    if item.get("additional_evidence"):
        additional = item["additional_evidence"]
        if not isinstance(additional, list):
            additional = [additional]
        parts.append('<p class="muted">补充证据：' + '；'.join(post_ref(value) for value in additional) + '</p>')
    pictures = []
    for index, entry in enumerate(item.get("images") or []):
        picture = entry if isinstance(entry, dict) else {"path": entry}
        relative = str(picture.get("path") or picture.get("src") or "").replace("\\", "/")
        # Keep references local to this report folder; do not fetch or edit images.
        if not relative or relative.startswith("/") or ":" in relative or ".." in relative.split("/"):
            pictures.append('<td><p>图片路径未采用：需要报告目录内的相对路径。</p></td>')
            continue
        default_label = ("复刻图 A", "改编图 B")[index] if index < 2 else f"工作图 {index + 1}"
        label = picture.get("label") or picture.get("caption") or default_label
        pictures.append(f'<td width="50%"><p><strong>{e(label)}</strong></p><a href="{e(relative)}"><img src="{e(relative)}" alt="{e(label)}" loading="lazy" style="width:100%;height:auto"></a></td>')
    if pictures:
        parts.append('<table class="adapt-images"><tbody>')
        for offset in range(0, len(pictures), 2):
            pair = pictures[offset:offset + 2]
            if len(pair) == 1:
                pair.append('<td></td>')
            parts.append('<tr>' + ''.join(pair) + '</tr>')
        parts.append('</tbody></table>')
    else:
        parts.append('<p class="muted">尚无图片记录。</p>')
    parts.append('</article>')
    return "\n".join(parts)


CSS = """
:root{color-scheme:light;--ink:#173333;--muted:#627474;--line:#dce5df;--paper:#f5f6f1;--accent:#116b5b}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.65 system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
main{max-width:1440px;padding:36px 32px 64px;margin:auto}a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
.eyebrow{font-size:12px;letter-spacing:.1em;color:var(--accent);font-weight:700}h1{font-size:clamp(26px,3.3vw,42px);line-height:1.2;margin:10px 0 14px}p{margin:8px 0}.muted{color:var(--muted);font-size:13px}
.top{display:flex;align-items:start;justify-content:space-between;gap:24px}.links{white-space:nowrap;font-size:13px}.intro{max-width:1120px;margin:18px 0 24px;display:grid;gap:8px}.intro p{margin:0}.lead{font-weight:600}
.meta{font-size:12px;color:var(--muted)}.table-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:14px;background:#fff}table{border-collapse:collapse;width:100%;min-width:1010px}th,td{text-align:left;vertical-align:top;padding:16px 14px;border-bottom:1px solid var(--line)}th{background:#eaf0e9;font-size:12px;white-space:nowrap}td{font-size:14px}tbody tr:last-child td{border-bottom:none}tbody tr:hover{background:#fafcf9}td:first-child{width:18%}td:nth-child(2){width:8%;font-variant-numeric:tabular-nums}td:nth-child(3){width:17%}td:nth-child(4){width:21%}td:nth-child(5){width:22%}.handle{display:block;font-size:12px;font-weight:400;color:var(--muted);overflow-wrap:anywhere}.metric{display:block;white-space:nowrap;font-size:12px;margin:3px 0}.keep{display:inline-block;background:#edf4ee;color:#2d604b;padding:3px 8px;border-radius:6px;font-size:12px}.note{font-size:12px;color:var(--muted);margin:12px 0 24px}
.evidence{margin-top:30px}details{border:1px solid var(--line);border-radius:10px;background:#fff;margin:10px 0;padding:0 18px}summary{cursor:pointer;font-weight:600;padding:15px 0;list-style-position:inside}details[open]>summary{border-bottom:1px solid var(--line);margin-bottom:12px}.post{border-top:1px dashed var(--line);padding:14px 0}.post-head{font-weight:600}.post-head span{font-size:12px;color:var(--muted);font-weight:400;margin-left:12px}.comments{background:#f8faf7;font-size:13px}.comments li{padding:8px 0}.record{padding:10px 0;border-bottom:1px solid var(--line);font-size:13px}.record:last-child{border:0}.commercial{background:#fff3db;padding:8px 12px;border-radius:6px;font-size:13px}.tags{font-size:12px;color:var(--accent)}footer{margin-top:28px;color:var(--muted);font-size:12px}li{margin:7px 0}
.adaptation{background:#fff;border:1px solid var(--line);border-radius:12px;padding:18px;margin:16px 0}.adaptation>p{font-size:14px}.adapt-status{padding:11px 14px;border-radius:7px}.not-accepted{background:#fff0ec;color:#a32d1c;border:1px solid #e9a99b}.not-confirmed{background:#fff6df;color:#75540f;border:1px solid #e5cf94}.recorded-acceptance{background:#edf4ee;color:#2d604b}.adapt-limit{padding:10px 12px;background:#f4f6f3;border-left:3px solid #899b8c}.adapt-images{min-width:0;table-layout:fixed;margin-top:16px}.adapt-images td,.adapt-images td:first-child,.adapt-images td:nth-child(2){width:50%;padding:10px;vertical-align:top}.adapt-images img{display:block;border-radius:8px}.adapt-images p{font-size:13px}
.chain-decision{display:inline-block;padding:2px 8px;border-radius:5px;font-size:12px;font-weight:600}
@media(max-width:700px){main{padding:24px 16px}.top{display:block}.links{margin:14px 0}h1{font-size:28px}.intro{font-size:14px}.table-wrap{border-radius:8px}th,td{padding:12px 10px}details{padding:0 12px}}
@media print{body{background:#fff}main{max-width:none;padding:0}.table-wrap{overflow:visible}table{min-width:0}a{color:inherit}.links{display:none}details{break-inside:avoid}}
"""


def build(data, source_hash):
    posts, comments = normalized_records(data)
    by_account = defaultdict(list)
    by_comment = defaultdict(list)
    for p in posts:
        by_account[p.get("account")].append(p)
    for c in comments:
        by_comment[c.get("post")].append(c)
    accounts = data.get("accounts", [])
    window = data.get("window", {})
    dates = f'{window.get("from", "待核")}—{window.get("to", "待核")}'
    updated = datetime.now(timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M 北京时间")
    status = {"in_progress": "观察中快照", "completed": "已完成", "complete": "已完成", "finished": "已完成"}.get(data.get("status"), "状态待核")
    timing = research_timing(data)
    leads = conclusions(data)
    limits = list(dict.fromkeys(BASE_LIMITS + data.get("limitations", [])))
    card_count = sum(len(a.get("latest10_likes", [])) for a in accounts)
    counts = f'{len(accounts)}个账号概述 · {card_count}条主页卡片记录 · {len(posts)}条帖子记录（含辅助）'
    posts_by_id = {p["id"]: p for p in posts}
    adaptation_blocks = [adaptation_block(item, posts_by_id) for item in data.get("adaptations", [])]

    gate = "50K–300K为优先入口，可按内容放宽；近期主升证据仍是入选硬门槛。两次用户指定视觉测试不计为趋势验证通过。"
    md_lines = ["# 日韩 TikTok 女性KOL快览 · 第三轮", "", f"近10天 {dates} · {status}", "", gate, "", timing, "", "**本轮实际观察**", ""]
    md_lines.extend(f"- {line}" for line in leads)
    md_lines += ["", counts + "。这不是同等深度或全部近期的样本。", "", "| 账号 | 粉丝 | 跟什么 | 怎么表达 | 本次数据 | 是否保留 |", "|---|---:|---|---|---|---|"]
    table_rows = []
    details_blocks = []
    for a in accounts:
        aps = by_account[a["id"]]
        row = get_row(a, aps)
        metrics = [f'[{md(post_metric(p))}]({p["url"]})' for p in aps[:2]]
        data_md = "<br>".join(metrics) or "仅主页浅扫；暂无原帖数据"
        if len(aps) > 2:
            data_md += f'<br>另{len(aps) - 2}条见下方证据'
        if any(p.get("commercial_evidence") for p in aps):
            data_md += "<br>商业证据：见详情"
        md_lines.append(f'| [{md(row["name"])}]({a.get("url", "")})<br>{md(a.get("handle", ""))} | {md(a.get("followers", "待核"))} | {md(row["follow"])} | {md(row["expression"])} | {data_md} | {md(row["keep"])} |')
        metric_html = "".join(f'<span class="metric">{link(post_metric(p), p["url"])}</span>' for p in aps[:2]) or "仅主页浅扫"
        if len(aps) > 2:
            metric_html += f'<span class="metric">另{len(aps) - 2}条见下方证据</span>'
        if any(p.get("commercial_evidence") for p in aps):
            metric_html += '<span class="metric">商业证据：见详情</span>'
        table_rows.append(f'<tr><td><strong>{link(row["name"], a.get("url", ""))}</strong><span class="handle">{e(a.get("handle", ""))}</span></td><td>{e(a.get("followers", "待核"))}</td><td>{e(row["follow"])}</td><td>{e(row["expression"])}</td><td>{metric_html}</td><td><span class="keep">{e(row["keep"])}</span></td></tr>')
        detail = account_details(a, aps, by_comment)
        block = f'<details><summary>{e(row["name"])} · {len(aps)}条帖子记录</summary>\n{detail}\n</details>'
        details_blocks.append(block)

    md_lines += ["", "“跟什么”包含待核线索、自有系列和季节题材，不默认都是外部趋势；保留是快扫建议。表中为累计赞/评。", "", "**账号卡片与原帖证据 · 按需展开**", ""]
    md_lines += adaptation_blocks + details_blocks
    orphan_posts = [p for p in posts if p.get("account") not in {a["id"] for a in accounts}]
    evidence_blocks = []
    boundary_blocks = []
    if orphan_posts:
        evidence_blocks.append(record_details("辅助帖子（未列为主账号）", orphan_posts))
    if data.get("chains"):
        evidence_blocks.append('<p><strong>标签链与决策</strong> <span class="muted">实际发现路径不等于传播因果。</span></p>')
        evidence_blocks.extend(chain_block(chain, index) for index, chain in enumerate(data["chains"], 1))
    for key, title in (("exclusions", "排除、降频与外围入口"), ("iterations", "观察调整"), ("failures", "未完成路径")):
        if data.get(key):
            boundary_blocks.append(record_details(title, data[key]))
    limit_block = '<details><summary>范围与限制</summary><ul>' + "".join(f'<li>{e(x)}</li>' for x in limits) + '</ul></details>'
    boundary_blocks.insert(0, limit_block)
    md_lines += [""] + evidence_blocks + ["", "**边界**", ""] + boundary_blocks
    md_lines += ["", "[原始记录](observations.json) · [网页快览](index.html) · [生成脚本](build_report.py)", "", f"生成：{updated}。来源SHA256：`{source_hash}`。运行 `python build_report.py` 可更新两份报告；观察数据不被修改。", ""]
    readme = "\n".join(md_lines)

    header = f'<div class="top"><div><div class="eyebrow">TIKTOK · CREATOR SCAN · ROUND 3</div><h1>看跟什么，再看下一个</h1><p class="meta">日韩女性KOL · 近10天 {e(dates)} · {status}</p><p class="meta">{e(gate)}</p><p class="meta">{e(timing)}</p></div><nav class="links"><a href="observations.json">原始记录</a> / <a href="README.md">文字版</a></nav></div>'
    intro = '<div class="intro">' + ''.join(f'<p class="{"lead" if i == 0 else ""}">{e(x)}</p>' for i, x in enumerate(leads)) + '</div>'
    table = '<div class="table-wrap"><table><thead><tr>' + ''.join(f'<th>{x}</th>' for x in ["账号", "粉丝", "跟什么", "怎么表达", "本次数据", "是否保留"]) + '</tr></thead><tbody>' + ''.join(table_rows) + '</tbody></table></div>'
    body = header + intro + '<p><strong>本轮实际观察</strong></p>' + f'<p class="meta">{e(counts)}；不表示全部在窗口内或同等深度。</p>' + table + '<p class="note">“跟什么”包含待核线索、自有系列和季节题材，不默认都是外部趋势；保留是快扫建议。表中为累计赞/评，点击数字打开原帖。</p>'
    body += '<section class="evidence"><p><strong>账号卡片与原帖证据 · 按需展开</strong></p>' + ''.join(adaptation_blocks + details_blocks + evidence_blocks) + '</section>'
    body += '<section class="evidence"><p><strong>边界</strong></p>' + ''.join(boundary_blocks) + '</section>'
    body += f'<footer>生成：{e(updated)} · 来源 observations.json · SHA256 {e(source_hash[:16])}…<br>由标准库脚本生成，更新数据后重新运行 build_report.py。</footer>'
    page = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>日韩 TikTok 女性KOL快览 · 第三轮</title><style>' + CSS + '</style></head><body><main>' + body + '</main></body></html>\n'
    return readme, page


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=HERE / "observations.json")
    args = parser.parse_args()
    raw = args.input.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    data = json.loads(raw.decode("utf-8-sig"))
    readme, page = build(data, digest)
    (HERE / "README.md").write_text(readme, encoding="utf-8")
    (HERE / "index.html").write_text(page, encoding="utf-8")
    if hashlib.sha256(args.input.read_bytes()).hexdigest() != digest:
        print("Source changed while generating; rerun to include the latest observation snapshot.")
    print(f'Generated README.md and index.html from {len(data.get("accounts", []))} accounts / {len(data.get("posts", []))} posts. Source SHA256: {digest}')


if __name__ == "__main__":
    main()
