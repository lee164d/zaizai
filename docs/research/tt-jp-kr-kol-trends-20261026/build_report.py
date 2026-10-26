"""Build README.md and index.html from observations.json; Python stdlib only.

Run: python build_report.py
Optional input: python build_report.py --input path/to/observations.json
Only the two report files beside this script are written. Source data is read-only.
The short editorial summaries below are separate from observed metrics. New accounts
are included automatically; an optional account.report dict can override the summary.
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
SUMMARY = {
    "JP01": ("Cessi", "日常あるある；外部热点未证", "自演听错话的朋友、乘车情景", "保留 · 幽默对照"),
    "JP02": ("かとあや副号", "自有饮食人格系列", "餐厅近景、口语字幕与意外反应", "保留 · 人格/饮食"),
    "JP03": ("Airi", "乌龙茶妆／低彩度妆", "8秒结果展示→步骤与产品讲解", "保留 · 具名妆容"),
    "JP04": ("とに / mochittony", "同名乌龙茶妆", "长步骤讲解、产品图与价格", "保留 · 第二作者"),
    "JP05": ("ROZA", "万圣节妆容；季节题材", "成妆封面/标题，浅扫", "保留 · 季节快扫"),
    "JP06": ("よんう / youngu", "万圣节甜点", "自制马卡龙＋家庭店铺赠品活动", "保留 · 甜点快扫"),
    "KR-JP02": ("가연 / がよん", "自述韩国流行甜点，规模未核", "引用吃播→本人制作；日语市场", "保留 · 跨境单列"),
    "KR01": ("PANXI", "自己的合作歌曲", "声线演唱与新曲告知", "低频 · 自有作品"),
    "KR02": ("스칼렛언니", "明星产品线索→平价对比", "张元英梳子与大创梳子比较；浅扫", "保留 · 韩语实用美妆"),
    "KR-AUX01": ("Duck Dance Studio", "ILLIT、NEON等舞蹈", "慢速镜面教学／原速对照", "辅助 · 身份未核"),
    "JP-AUX01": ("ISFPちゃん", "Setlog时间线／人格共鸣", "AI动画日常；部分画面观察", "辅助 · 非已核真人KOL"),
}
ORDER = ["JP03", "JP04", "JP01", "JP02", "JP05", "JP06", "KR-JP02", "KR02", "KR01", "KR-AUX01", "JP-AUX01"]
BASE_LIMITS = [
    "最新10条卡片不等于近10天；未核日期的卡片不计为同期趋势证据。",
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


def link(label, url):
    return f'<a href="{e(url)}" target="_blank" rel="noopener noreferrer">{e(label)}</a>'


def post_metric(p):
    bits = [str(p.get("date_display") or "日期待核")]
    for key, label in (("likes", "赞"), ("comments", "评")):
        if p.get(key) is not None:
            bits.append(f'{p[key]}{label}')
    return " · ".join(bits)


def get_row(a, posts):
    default = (a.get("name", a.get("handle", a["id"])),
               posts[0].get("classification", "待核") if posts else "待核",
               posts[0].get("visual", posts[0].get("evidence_depth", "尚无画面记录")) if posts else "尚无帖子记录",
               "待定 · 新增候选")
    name, follow, expression, keep = SUMMARY.get(a["id"], default)
    overrides = a.get("report", {})
    return {"name": overrides.get("name", name), "follow": overrides.get("follow", follow),
            "expression": overrides.get("expression", expression), "keep": overrides.get("keep", keep)}


def conclusions(data, posts_by_id):
    result = []
    if "JP03-P01" in posts_by_id and "JP04-P01" in posts_by_id:
        result.append("最明确的跨作者复现是乌龙茶妆：Airi与mochittony在同一窗口采用；有更早同名作品，不能称本周新生或加速。")
    else:
        result.append("先区分外部形式、自有系列和季节题材，再决定是否继续追踪。")
    if posts_by_id.get("JP03-P02", {}).get("commercial_evidence"):
        result.append("Airi步骤帖的搜索卡片显示“品牌合作”；产品讲解与结果展示分开记录，费用和投放量未知。")
    result.append("自有系列与季节内容先快扫。がよん按跨境日语账号单列，不算韩国本地市场样本。")
    return result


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
                           ("sound", "音轨"), ("brand_mention", "品牌提及"), ("commercial_evidence", "商业证据")):
            if p.get(key):
                rows.append(f'<p class="{"commercial" if key == "commercial_evidence" else "muted"}">{label}：{e(p[key])}</p>')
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
                rows.append(f'<li><span class="muted">{e(c.get("type", "评论"))} · {e(c.get("likes", "未知"))}赞</span><br>{e(c.get("text", ""))}{interpretation}</li>')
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


CSS = """
:root{color-scheme:light;--ink:#173333;--muted:#627474;--line:#dce5df;--paper:#f5f6f1;--accent:#116b5b}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.65 system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
main{max-width:1440px;padding:36px 32px 64px;margin:auto}a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
.eyebrow{font-size:12px;letter-spacing:.1em;color:var(--accent);font-weight:700}h1{font-size:clamp(26px,3.3vw,42px);line-height:1.2;margin:10px 0 14px}p{margin:8px 0}.muted{color:var(--muted);font-size:13px}
.top{display:flex;align-items:start;justify-content:space-between;gap:24px}.links{white-space:nowrap;font-size:13px}.intro{max-width:1120px;margin:18px 0 24px;display:grid;gap:8px}.intro p{margin:0}.lead{font-weight:600}
.meta{font-size:12px;color:var(--muted)}.table-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:14px;background:#fff}table{border-collapse:collapse;width:100%;min-width:1010px}th,td{text-align:left;vertical-align:top;padding:16px 14px;border-bottom:1px solid var(--line)}th{background:#eaf0e9;font-size:12px;white-space:nowrap}td{font-size:14px}tbody tr:last-child td{border-bottom:none}tbody tr:hover{background:#fafcf9}td:first-child{width:18%}td:nth-child(2){width:8%;font-variant-numeric:tabular-nums}td:nth-child(3){width:17%}td:nth-child(4){width:21%}td:nth-child(5){width:22%}.handle{display:block;font-size:12px;font-weight:400;color:var(--muted);overflow-wrap:anywhere}.metric{display:block;white-space:nowrap;font-size:12px;margin:3px 0}.keep{display:inline-block;background:#edf4ee;color:#2d604b;padding:3px 8px;border-radius:6px;font-size:12px}.note{font-size:12px;color:var(--muted);margin:12px 0 24px}
.evidence{margin-top:30px}details{border:1px solid var(--line);border-radius:10px;background:#fff;margin:10px 0;padding:0 18px}summary{cursor:pointer;font-weight:600;padding:15px 0;list-style-position:inside}details[open]>summary{border-bottom:1px solid var(--line);margin-bottom:12px}.post{border-top:1px dashed var(--line);padding:14px 0}.post-head{font-weight:600}.post-head span{font-size:12px;color:var(--muted);font-weight:400;margin-left:12px}.comments{background:#f8faf7;font-size:13px}.comments li{padding:8px 0}.record{padding:10px 0;border-bottom:1px solid var(--line);font-size:13px}.record:last-child{border:0}.commercial{background:#fff3db;padding:8px 12px;border-radius:6px;font-size:13px}.tags{font-size:12px;color:var(--accent)}footer{margin-top:28px;color:var(--muted);font-size:12px}li{margin:7px 0}
@media(max-width:700px){main{padding:24px 16px}.top{display:block}.links{margin:14px 0}h1{font-size:28px}.intro{font-size:14px}.table-wrap{border-radius:8px}th,td{padding:12px 10px}details{padding:0 12px}}
@media print{body{background:#fff}main{max-width:none;padding:0}.table-wrap{overflow:visible}table{min-width:0}a{color:inherit}.links{display:none}details{break-inside:avoid}}
"""


def build(data, source_hash):
    posts = data.get("posts", [])
    by_account = defaultdict(list)
    by_comment = defaultdict(list)
    for p in posts:
        by_account[p.get("account")].append(p)
    for c in data.get("comments", []):
        by_comment[c.get("post")].append(c)
    by_id = {p["id"]: p for p in posts}
    rank = {key: index for index, key in enumerate(ORDER)}
    accounts = sorted(data.get("accounts", []), key=lambda a: ("AUX" in a["id"], rank.get(a["id"], len(ORDER))))
    window = data.get("window", {})
    dates = f'{window.get("from", "待核")}—{window.get("to", "待核")}'
    updated = datetime.now(timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M 北京时间")
    status = {"in_progress": "观察中快照", "completed": "已完成", "complete": "已完成", "finished": "已完成"}.get(data.get("status"), "状态待核")
    leads = conclusions(data, by_id)
    limits = list(dict.fromkeys(BASE_LIMITS + data.get("limitations", [])))
    card_count = sum(len(a.get("latest10_likes", [])) for a in accounts)
    counts = f'{len(accounts)}个账号概述 · {card_count}条主页卡片记录 · {len(posts)}条帖子记录（含辅助）'

    md_lines = ["# 日韩 TikTok KOL 快览", "", f"{dates} · {status}", ""]
    md_lines.extend(f"- {line}" for line in leads)
    md_lines += ["", counts + "。这不是同等深度或全部近期的样本。", "", "| 账号 | 粉丝 | 跟什么 | 怎么表达 | 本次数据 | 是否保留 |", "|---|---:|---|---|---|---|"]
    table_rows = []
    details_blocks = []
    for a in accounts:
        aps = by_account[a["id"]]
        row = get_row(a, aps)
        metrics = [f'[{md(post_metric(p))}]({p["url"]})' for p in aps]
        data_md = "<br>".join(metrics) or "仅主页浅扫；暂无原帖数据"
        if any(p.get("commercial_evidence") for p in aps):
            data_md += "<br>商业证据：见详情"
        md_lines.append(f'| [{md(row["name"])}]({a.get("url", "")})<br>{md(a.get("handle", ""))} | {md(a.get("followers", "待核"))} | {md(row["follow"])} | {md(row["expression"])} | {data_md} | {md(row["keep"])} |')
        metric_html = "".join(f'<span class="metric">{link(post_metric(p), p["url"])}</span>' for p in aps) or "仅主页浅扫"
        if any(p.get("commercial_evidence") for p in aps):
            metric_html += '<span class="metric">商业证据：见详情</span>'
        table_rows.append(f'<tr><td><strong>{link(row["name"], a.get("url", ""))}</strong><span class="handle">{e(a.get("handle", ""))}</span></td><td>{e(a.get("followers", "待核"))}</td><td>{e(row["follow"])}</td><td>{e(row["expression"])}</td><td>{metric_html}</td><td><span class="keep">{e(row["keep"])}</span></td></tr>')
        detail = account_details(a, aps, by_comment)
        block = f'<details><summary>{e(row["name"])} · {len(aps)}条帖子记录</summary>\n{detail}\n</details>'
        details_blocks.append(block)

    md_lines += ["", "保留=下一轮快速回访的工作建议，不是账号能力或商业效果排名。数据为点赞/评论，未标名按钮不冒充收藏。", "", "**按需展开证据**", ""]
    md_lines += details_blocks
    orphan_posts = [p for p in posts if p.get("account") not in {a["id"] for a in accounts}]
    other_blocks = []
    if orphan_posts:
        other_blocks.append(record_details("辅助帖子（未列为主账号）", orphan_posts))
    for key, title in (("chains", "实际发现路径"), ("exclusions", "排除与未入主档"), ("iterations", "观察调整"), ("failures", "未完成路径")):
        if data.get(key):
            other_blocks.append(record_details(title, data[key]))
    limit_block = '<details><summary>范围与限制</summary><ul>' + "".join(f'<li>{e(x)}</li>' for x in limits) + '</ul></details>'
    other_blocks.append(limit_block)
    md_lines += [""] + other_blocks
    md_lines += ["", "[原始记录](observations.json) · [网页快览](index.html) · [生成脚本](build_report.py)", "", f"生成：{updated}。来源SHA256：`{source_hash}`。运行 `python build_report.py` 可更新两份报告；观察数据不被修改。", ""]
    readme = "\n".join(md_lines)

    header = f'<div class="top"><div><div class="eyebrow">TIKTOK · CREATOR SCAN</div><h1>看跟什么，再看下一个</h1><p class="meta">日韩 KOL 观察 · {e(dates)} · {status}</p></div><nav class="links"><a href="observations.json">原始记录</a> / <a href="README.md">文字版</a></nav></div>'
    intro = '<div class="intro">' + ''.join(f'<p class="{"lead" if i == 0 else ""}">{e(x)}</p>' for i, x in enumerate(leads)) + '</div>'
    table = '<div class="table-wrap"><table><thead><tr>' + ''.join(f'<th>{x}</th>' for x in ["账号", "粉丝", "跟什么", "怎么表达", "本次数据", "是否保留"]) + '</tr></thead><tbody>' + ''.join(table_rows) + '</tbody></table></div>'
    body = header + intro + f'<p class="meta">{e(counts)}；不表示全部在窗口内或同等深度。</p>' + table + '<p class="note">“保留”是下一轮快速回访建议，不是能力或效果排名。表中数据为原站累计赞/评；点击数字打开原帖。</p>'
    body += '<section class="evidence"><p><strong>需要时再展开证据</strong></p>' + ''.join(details_blocks + other_blocks) + '</section>'
    body += f'<footer>生成：{e(updated)} · 来源 observations.json · SHA256 {e(source_hash[:16])}…<br>由标准库脚本生成，更新数据后重新运行 build_report.py。</footer>'
    page = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>日韩 TikTok KOL 快览</title><style>' + CSS + '</style></head><body><main>' + body + '</main></body></html>\n'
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
