"""Build this Instagram scan's README.md and index.html from observations.json.

Standard library only. Facts are read once and never modified. Unknown fields
remain available in expandable evidence. Run: python build_report.py
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse


HERE = Path(__file__).resolve().parent
BJT = timezone(timedelta(hours=8))
TITLE = "Instagram 日韩标签链 · 2026-10-26"
BASE_LIMITS = [
    "账号是发现入口，不因被记录就成为合格趋势样本；粉丝5万–30万优先，可按内容放宽。",
    "近期主升是入选硬门槛。单条近期作品、累计高赞、同音源总量或作者自称流行均不能替代增长证据。",
    "最新10条卡片不等于最近10天；日期、互动量按各次原站观察解释。赞、播放、评论分别记录。",
    "不同账号采用不自动证明独立、自发传播；品牌合作、广告标记与付费分发证据应分开。",
    "日韩是发现入口；语言、作者地域与受众所在地分开，不据此推断国内目标用户效果。",
    "用户指定视觉测试通过，不等于标签主升或市场验证通过。",
]


def first(record, *keys, default=None):
    for key in keys:
        value = record.get(key)
        if value is not None and value != "" and value != []:
            return value
    return default


def items(value):
    if value is None:
        return []
    return value if isinstance(value, list) else [value]


def text(value):
    if value is None:
        return "未记录"
    if isinstance(value, str):
        return value
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False)
    return str(value)


def esc(value):
    return html.escape(text(value), quote=True)


def safe_url(value, local=False):
    raw = str(value or "").replace("\\", "/")
    if urlparse(raw).scheme in ("https", "http"):
        return raw
    if local and raw and not raw.startswith(("/", "#")) and ":" not in raw and ".." not in raw.split("/"):
        return raw
    return None


def link(label, url, local=False):
    target = safe_url(url, local)
    return f'<a href="{esc(target)}">{esc(label)}</a>' if target else esc(label)


def rich(value):
    """Escape source material; only explicit HTTP(S) values become links."""
    if isinstance(value, dict):
        return '<dl>' + ''.join(f'<dt>{esc(k)}</dt><dd>{rich(v)}</dd>' for k, v in value.items()) + '</dl>'
    if isinstance(value, list):
        return '<ul>' + ''.join(f'<li>{rich(v)}</li>' for v in value) + '</ul>'
    if isinstance(value, str) and safe_url(value) and not re.search(r"\s", value):
        return link(value, value)
    return esc(value).replace("\n", "<br>")


def normalize_posts(data):
    result = []
    for raw in data.get("posts") or []:
        p = dict(raw)
        p["id"] = str(first(p, "id", "post_id", "url", default=f"未编号-{len(result) + 1}"))
        p["account"] = first(p, "account", "account_id", "handle", "author", default="账号待核")
        p["date_display"] = first(p, "date_display", "published_display", "publishedDisplay", "published", default="日期待核")
        p["visual"] = first(p, "visual", "visual_observation", "observation", default="")
        p["tags"] = first(p, "tags", "hashtags", default=[])
        p["comment_count"] = first(p, "comments_count", "comment_count", "commentsCount", "commentTotal")
        if p["comment_count"] is None and not isinstance(p.get("comments"), (list, dict)):
            p["comment_count"] = p.get("comments")
        result.append(p)
    return result


def metrics(p):
    bits = [text(p.get("date_display", "日期待核"))]
    if bits[0] in ("1周前", "1 周前", "一周前"):
        bits[0] += "（边界未核）"
    for key, aliases, label in (
        ("likes", ("likes_display", "likesDisplay"), "赞"),
        ("comment_count", (), "评"),
        ("views", ("views_display", "plays"), "播放"),
        ("saves", ("bookmarks",), "收藏"),
        ("shares", (), "分享"),
    ):
        value = first(p, key, *aliases)
        if value is not None:
            bits.append(f"{text(value)}{label}")
    return " · ".join(bits)


def local_time(value):
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return dt.astimezone(BJT).strftime("%Y-%m-%d %H:%M:%S") if dt.tzinfo else str(value)
    except (ValueError, TypeError):
        return text(value)


def timing(data):
    result = []
    if data.get("started_at"):
        result.append("开始：" + local_time(data["started_at"]))
    ended = first(data, "ended_at", "completed_at", "finished_at")
    if ended:
        result.append("结束：" + local_time(ended))
    elif data.get("planned_end_at"):
        result.append("计划结束：" + local_time(data["planned_end_at"]) + "（计划不等于完成）")
    return "；".join(result) + ("，北京时间" if result else "观察时段待记录")


def reference(value, post_map):
    key = text(value)
    p = post_map.get(key)
    if p:
        return link(p["id"], p.get("url")) + f' <span class="muted">{esc(metrics(p))}</span>'
    if isinstance(value, dict):
        return rich(value)
    return link(key, key)


def record_fields(record, exclude=()):
    return ''.join(f'<p><strong>{esc(k)}：</strong>{rich(v)}</p>' for k, v in record.items() if k not in exclude and v is not None)


def fold(title, body):
    return f'<details><summary>{esc(title)}</summary>{body}</details>'


def comment_post_key(c, post_map):
    """Resolve explicit post IDs, post URLs, or Instagram comment permalinks."""
    for field in ("post", "post_id", "source_post", "url", "source"):
        value = c.get(field)
        if not isinstance(value, (str, int)):
            continue
        key = str(value)
        if key in post_map:
            return post_map[key]["id"]
        parsed = urlparse(key)
        if parsed.hostname and (parsed.hostname == "instagram.com" or parsed.hostname.endswith(".instagram.com")):
            match = re.search(r"/(?:p|reel|reels)/([^/]+)", parsed.path)
            if match and match.group(1) in post_map:
                return post_map[match.group(1)]["id"]
    return None


def is_comment_summary(c):
    return bool(c.get("is_summary")) or isinstance(c.get("likes"), list) or isinstance(c.get("individual_likes"), list)


def comment_section_title(comments):
    groups = sum(is_comment_summary(c) for c in comments)
    excerpts = len(comments) - groups
    labels = []
    if excerpts:
        labels.append(f"{excerpts}条摘录")
    if groups:
        labels.append(f"{groups}组评论概述（非逐条原文）")
    return "评论记录 · " + "＋".join(labels) + " · 非全量"


def comment_block(c):
    grouped = is_comment_summary(c)
    if grouped:
        represented = first(c, "comment_count", "represented_comment_count")
        role = "合并概述" + (f"（{text(represented)}条评论；非逐条原文）" if represented is not None else "（非逐条原文）")
        separate_likes = first(c, "individual_likes", default=c.get("likes") if isinstance(c.get("likes"), list) else None)
        count = " · 各条分别：" + " / ".join(text(v) for v in items(separate_likes)) + "赞（不合计）" if separate_likes else " · 各条赞数未记录"
    else:
        role = first(c, "role", "type", default="评论摘录")
        count = f' · {text(c["likes"])}赞' if c.get("likes") is not None else " · 赞数未记录"
    body = f'<p class="muted">{esc(role)}{esc(count)}</p><p>{rich(first(c, "text", "content", default="原文未记录"))}</p>'
    for field in ("url", "source"):
        if isinstance(c.get(field), str) and safe_url(c[field]):
            body += f'<p>{link("回访评论来源", c[field])}</p>'
    omitted = ("text", "content", "likes", "post", "post_id", "source_post", "role", "type", "is_summary", "individual_likes", "comment_count", "represented_comment_count")
    omitted += tuple(field for field in ("url", "source") if isinstance(c.get(field), str) and safe_url(c[field]))
    body += record_fields(c, omitted)
    return '<article class="comment">' + body + '</article>'


def post_block(p, comments):
    body = f'<p>{link("打开原帖", p.get("url"))} · {esc(metrics(p))}</p>'
    if p.get("visual"):
        body += f'<p><strong>画面：</strong>{rich(p["visual"])}</p>'
    if p.get("decision"):
        body += f'<p><strong>决定：</strong>{rich(p["decision"])}</p>'
    omit = ("id", "url", "account", "account_id", "date_display", "published_display", "publishedDisplay", "published", "visual", "visual_observation", "observation", "decision", "comment_count")
    body += record_fields(p, omit)
    if comments:
        body += fold(comment_section_title(comments), ''.join(comment_block(c) for c in comments))
    return fold(f'{text(p["account"])} · {p["id"]} · {metrics(p)}', body)


def adaptation_block(a, post_map):
    state = text(a.get("status", "未评价"))
    if state in ("user_positive", "user_accepted", "accepted_by_user"):
        badge = "用户肯定 / 通过 · 静态测试，非趋势或市场验收"
    elif any(x in state.lower() for x in ("failed", "reject", "not_passed", "not_accepted", "未通过", "未验收")):
        badge = "测试未通过 / 未验收"
    else:
        badge = "状态以评价为准：" + state
    body = f'<p class="notice"><strong>{esc(badge)}</strong></p>'
    for key in ("support", "reference"):
        if a.get(key):
            body += f'<p><strong>{key}：</strong>' + '；'.join(reference(v, post_map) for v in items(a[key])) + '</p>'
    body += record_fields(a, ("id", "status", "support", "reference", "images", "case_file", "prompt_file"))
    for field, label in (("case_file", "案例记录"), ("prompt_file", "生成提示词")):
        if a.get(field):
            body += f'<p>{link(label, a[field], local=True)}</p>'
    pictures = []
    for i, entry in enumerate(a.get("images") or [], 1):
        pic = entry if isinstance(entry, dict) else {"path": entry}
        path = safe_url(first(pic, "path", "src"), local=True)
        if path:
            label = first(pic, "label", "caption", default=f"测试图 {i}")
            pictures.append(f'<figure><a href="{esc(path)}"><img src="{esc(path)}" alt="{esc(label)}" loading="lazy"></a><figcaption>{esc(label)}</figcaption></figure>')
    if pictures:
        body += '<div class="pictures">' + ''.join(pictures) + '</div>'
    return fold("视觉测试 · " + text(first(a, "topic", "id", default="未命名")), body)


CSS = """
*{box-sizing:border-box}body{margin:0;background:#f5f6f2;color:#193a35;font:15px/1.65 system-ui,'Microsoft YaHei',sans-serif}main{max-width:1280px;margin:auto;padding:32px 24px 60px}h1{font-size:30px;line-height:1.25}h2{font-size:19px;margin-top:30px}a{color:#087667;text-decoration:none}a:hover{text-decoration:underline}.muted,footer{color:#627670;font-size:13px}.intro{max-width:1080px}.rules,.notice{padding:14px 18px;background:#edf2e7;border-left:3px solid #7e9970}.table-wrap{overflow:auto;background:white;border:1px solid #d8e3da;border-radius:10px}table{width:100%;border-collapse:collapse;min-width:700px}th,td{text-align:left;vertical-align:top;padding:13px;border-bottom:1px solid #e0e7df}th{background:#ebf1e8;font-size:13px}td:first-child{width:24%}td:last-child{width:25%}p{margin:9px 0}details{padding:0 16px;margin:12px 0;border:1px solid #d8e3da;border-radius:9px;background:#fff;overflow-wrap:anywhere}summary{font-weight:600;cursor:pointer;padding:14px 0}details[open]>summary{border-bottom:1px solid #e0e7df;margin-bottom:12px}.comment{padding:10px 12px;border-left:2px solid #d8e3da;margin:10px 0;background:#fafbf7}dl{margin:8px 0}dt{font-weight:600}dd{margin:0 0 8px 16px}.pictures{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px}.pictures figure{margin:6px 0}.pictures img{width:100%;height:auto;border-radius:8px}figcaption{font-size:13px}footer{margin-top:30px}li{margin:6px 0}@media(max-width:650px){main{padding:22px 14px}h1{font-size:26px}}@media print{body{background:white}main{padding:0}.table-wrap{overflow:visible}table{min-width:0}}
"""


def build(data, digest):
    posts = normalize_posts(data)
    post_map = {p["id"]: p for p in posts}
    post_map.update({p["url"]: p for p in posts if p.get("url")})
    comments_by_post = {}
    unmatched = []
    for c in data.get("comments") or []:
        key = comment_post_key(c, post_map)
        if key is None:
            unmatched.append(c)
        else:
            comments_by_post.setdefault(key, []).append(c)
    accounts, chains = data.get("accounts") or [], data.get("chains") or []
    summary = data.get("summary") or ["记录持续更新中；下面仅呈现已经保存的观察与决定，不自动判定趋势成立。"]
    if isinstance(summary, dict):
        summary = [f"{k}：{text(v)}" for k, v in summary.items()]
    summary = [text(s) for s in items(summary)]
    rules = text(first(data, "selection_rules", "scope", default="日韩入口；粉丝5万–30万优先、可放宽；近期主升是硬门槛。用户指定视觉测试与趋势验证分开。"))
    state = {"in_progress": "观察中快照", "completed": "已完成", "complete": "已完成", "finished": "已完成"}.get(data.get("status"), text(data.get("status", "状态待记录")))
    meta = f'{state} · {len(accounts)}个账号入口 · {len(posts)}条帖子记录 · {len(chains)}条链路；不表示全部近期或符合入选门槛。'
    intro = '<div class="intro"><ul>' + ''.join(f'<li>{esc(s)}</li>' for s in summary[:5]) + '</ul></div>'
    table_rows = []
    for chain in chains:
        title = first(chain, "topic", "tag", "via", "from", default="未命名链路")
        entry = '<strong>' + rich(title) + '</strong>'
        for key in ("from", "via"):
            if chain.get(key) and chain[key] != title:
                entry += f'<p class="muted">{esc(key)}：{rich(chain[key])}</p>'
        evidence = rich(first(chain, "finding", "evidence", default="尚未记录"))
        support = first(chain, "source_posts", "support", default=[])
        if support:
            evidence += '<p>' + '；'.join(reference(v, post_map) for v in items(support)) + '</p>'
        decision = first(chain, "decision", "decision_status", default="决定未记录")
        table_rows.append(f'<tr><td>{entry}</td><td>{evidence}</td><td>{rich(decision)}</td></tr>')
    if not table_rows:
        table_rows = ['<tr><td colspan="3">尚无已保存链路；不据空记录判断平台是否存在近期主升。</td></tr>']
    table = '<div class="table-wrap"><table><thead><tr><th>标签 / 形式入口</th><th>已记录证据</th><th>决定</th></tr></thead><tbody>' + ''.join(table_rows) + '</tbody></table></div>'
    evidence = []
    if accounts:
        evidence.append(fold(f"账号入口 {len(accounts)} 个 · 不是合格样本计数", ''.join('<article>' + record_fields(a) + '</article>' for a in accounts)))
    for p in posts:
        pcs = list(comments_by_post.get(p["id"], []))
        pcs += p.get("comments", []) if isinstance(p.get("comments"), list) else []
        evidence.append(post_block(p, pcs))
    if unmatched:
        evidence.append(fold("尚未匹配原帖的评论", ''.join(comment_block(c) for c in unmatched)))
    for adaptation in data.get("adaptations") or []:
        evidence.append(adaptation_block(adaptation, post_map))
    extra = []
    if len(summary) > 5:
        extra.append(fold("补充结论", '<ul>' + ''.join(f'<li>{esc(s)}</li>' for s in summary[5:]) + '</ul>'))
    for field, title in (("chains", "链路完整字段"), ("queries", "查询记录"), ("exclusions", "排除与降级"), ("iterations", "口径调整"), ("failures", "未完成路径")):
        if data.get(field):
            extra.append(fold(title, rich(data[field])))
    handled = {"schema_version", "started_at", "planned_end_at", "ended_at", "completed_at", "finished_at", "status", "scope", "selection_rules", "summary", "accounts", "posts", "comments", "chains", "adaptations", "queries", "exclusions", "iterations", "failures", "limitations"}
    other = {key: value for key, value in data.items() if key not in handled}
    if other:
        extra.append(fold("其他记录字段", rich(other)))
    limits = list(dict.fromkeys(BASE_LIMITS + [text(v) for v in items(data.get("limitations"))]))
    extra.append(fold("边界", '<ul>' + ''.join(f'<li>{esc(v)}</li>' for v in limits) + '</ul>'))
    updated = datetime.now(BJT).strftime("%Y-%m-%d %H:%M:%S")
    footer = f'生成：{updated} 北京时间。来源 SHA256：{digest}。数据不被生成器修改。'
    md = [f"# {TITLE}", "", meta, "", timing(data), "", "## 本轮结论", ""]
    md += [f"- {s}" for s in summary[:5]]
    md += ["", "## 筛选规则", "", rules, "", "## 链路快览", "", table, "", "## 作品与评论 · 按需展开", ""]
    md += evidence or ["尚无已保存的作品证据。"]
    md += ["", "## 补充记录与边界", ""] + extra
    md += ["", "[原始记录](observations.json) · [网页快览](index.html) · [生成脚本](build_report.py)", "", footer, ""]
    body = f'<h1>{esc(TITLE)}</h1><p class="muted">{esc(meta)}</p><p class="muted">{esc(timing(data))}</p><nav>{link("原始记录", "observations.json", True)} / {link("文字版", "README.md", True)}</nav>'
    body += '<h2>本轮结论</h2>' + intro + '<h2>筛选规则</h2><div class="rules">' + rich(rules) + '</div>'
    body += '<h2>链路快览</h2>' + table + '<h2>作品与评论 · 按需展开</h2>' + (''.join(evidence) or '<p>尚无已保存的作品证据。</p>')
    body += '<h2>补充记录与边界</h2>' + ''.join(extra) + f'<footer>{esc(footer)}</footer>'
    page = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(TITLE) + '</title><style>' + CSS + '</style></head><body><main>' + body + '</main></body></html>\n'
    return "\n".join(md), page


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
        print("Source changed during generation; rerun for the latest saved snapshot.")
    print(f"Generated README.md and index.html; source SHA256 {digest}")


if __name__ == "__main__":
    main()
