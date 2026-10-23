"""Build an offline, traceable report from this round's JSON records only.

Usage: python build_report.py [--session session.json] [--summary summary.json]
No network access, server, third-party package, or source mutation is required.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote, urlparse


HERE = Path(__file__).resolve().parent
CHINA_TZ = timezone(timedelta(hours=8))
COLLECTIONS = ("accounts", "posts", "comparisons", "chains", "queries", "blockers", "checkpoints")
LABELS = {
    "accounts": "账号", "posts": "原帖", "comparisons": "同账号赞藏对照", "chains": "接续链", "queries": "检索", "blockers": "受阻记录", "checkpoints": "时间记录",
    "name": "名称", "platform": "平台", "url": "原始链接", "followers": "粉丝观察值", "kind": "身份记录", "finding": "观察", "evidence": "证据",
    "observedAt": "观察时间", "title": "标题", "author": "作者", "published": "发布时间", "counts": "当时可见数据", "tags": "标签",
    "commentSignals": "评论信号", "whySelected": "为何选中", "nextHop": "为什么下一跳", "startedAt": "开始时间", "plannedEndAt": "计划结束",
    "status": "状态", "reason": "原因", "query": "检索词", "result": "结果", "from": "起点", "to": "接续目标", "steps": "路径", "note": "备注",
    "text": "内容", "quote": "原话", "role": "身份", "incentive": "激励关系", "limitation": "限制", "identity": "身份", "caption": "说明",
    "postUrl": "原帖", "accountUrl": "账号", "why": "接续理由", "source": "来源", "at": "时间", "action": "动作", "outcome": "结果",
    "keyword": "检索词", "actor": "评论者身份", "likes": "点赞", "saves": "收藏", "comments": "评论", "duration": "时长", "views": "播放",
    "image": "可见帧截图", "imageCaption": "截图说明", "limitations": "解读边界", "excludeFromRecentTrend": "不纳入近期趋势判断",
    "via": "如何接续", "path": "路径", "postUrls": "相关原帖", "commentStatus": "评论读取边界",
    "recordedCount": "摘要记录数", "accounts": "账号记录", "verification": "核对状态", "kernel": "共同内核", "window": "时间窗", "directions": "内容方向",
    "postTitle": "作品标题", "publishedDisplay": "原页时间显示", "commentsCount": "评论数", "format": "形式",
    "trendClassification": "跟进分类", "comparisonRole": "对照用途", "classification": "身份/分类", "direction": "内容方向",
    "assessment": "当前判断", "trend": "跟趋势样本", "regular": "常规对照", "snapshot": "当时数据", "post": "作品记录",
    "revisit": "本轮回访", "discoveryStatus": "是否新发现", "scannedRecentNonPinned": "查看的最近非置顶作品",
    "accountType": "账号形态", "readerUse": "本轮用途", "postIds": "原帖依据", "entry": "接续起点", "next": "下一步",
    "trendPosts": "具体玩法／主题作品", "regularPosts": "其他作品参照", "outsideWindowPosts": "窗外参照", "account": "账号",
}
READER_GROUPS = {
    "revisit": ("值得回访个人品牌", "已有多帖与持续表达，适合继续回访；不代表表现或收入已经验证。"),
    "supply": ("线索与供给层", "身份待核、选编来源、编舞或模板动作供给，先保留具体线索。"),
    "stop": ("停止分支", "本轮这条路径已止步；不评价账号的长期创作价值。"),
}


def platform_name(value):
    return "Instagram" if str(value).strip().casefold() in ("ins", "instagram") else str(value or "")


def esc(value):
    return html.escape(str(value), quote=True)


def array(value):
    if value is None or value == "":
        return []
    return value if isinstance(value, list) else [value]


def text_value(value):
    if isinstance(value, (list, dict)):
        return json.dumps(value, ensure_ascii=False)
    return "" if value is None else str(value)


def first(mapping, *keys, default=""):
    if not isinstance(mapping, dict):
        return default
    return next((mapping[k] for k in keys if mapping.get(k) not in (None, "", [])), default)


def china_time(value):
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00")).astimezone(CHINA_TZ).strftime("%m-%d %H:%M:%S 北京时间")
    except (ValueError, TypeError):
        return str(value or "")


class Report:
    def __init__(self, session_path, summary_path, output_path, publication=False):
        self.publication = publication
        self.session_path = session_path.resolve()
        self.summary_path = summary_path.resolve()
        self.output_path = output_path.resolve()
        self.base = self.output_path.parent
        self.sources = []
        self.source_bytes = {}
        self.local_links = {}
        self.session = self.read_json(self.session_path, required=True)
        self.summary = self.read_json(self.summary_path) if self.summary_path.exists() else {}
        if not isinstance(self.session, dict) or not isinstance(self.summary, dict):
            raise ValueError("session 与 summary 必须是 JSON 对象")
        self.records = {k: array(self.session.get(k)) for k in COLLECTIONS}
        self.refs = {}
        for kind, entries in self.records.items():
            for i, item in enumerate(entries, 1):
                if isinstance(item, dict):
                    for key in ("id", "recordId"):
                        if item.get(key):
                            self.refs[str(item[key])] = f"{kind}-{i}"

    def read_json(self, path, required=False):
        if not path.exists():
            if required:
                raise FileNotFoundError(f"尚无本轮记录：{path}")
            return {}
        raw = path.read_bytes()
        self.source_bytes[str(path)] = raw
        self.sources.append({"file": path.name, "path": str(path), "sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw)})
        return json.loads(raw.decode("utf-8-sig"))

    def write_readme(self, path):
        """Generate a compact GitHub entry from the same curated facts as HTML."""
        def clean(value):
            return text_value(value).replace('|', '\\|').replace('\n', ' ')
        by_id = {x.get('id'):x for rows in self.records.values() for x in rows if isinstance(x,dict)}
        def source(rid):
            x=by_id.get(rid,{})
            title=first(x,'postTitle','title','author','name',default=rid)
            author=x.get('author','')
            label=f'{author} · {title}' if author and author != title else title
            return f'[{clean(label)}]({x["url"]})' if x.get('url') else f'`{rid}`'
        done=bool(self.summary.get('finishedAt'))
        lines=[f'# {self.summary.get("title", "创作者标签链观察")}', '', '本轮已结束。' if done else '**本轮仍在持续观察；以下为阶段记录。**', '', clean(self.summary.get('overview','')), '', f'开始：{china_time(self.session.get("startedAt"))}；计划至：{china_time(self.session.get("plannedEndAt"))}。', '', '[离线可交互报告](index.html) · [作品与对照数据](observations.json) · [摘要](summary.json) · [生成器](build_report.py) · [发布字段核对](publication-review.json)', '', 'GitHub 页面不运行此 HTML；下载该目录后本地打开。原始评论、截图、完整主页与联系方式仅存本地，仓库只含公开元数据与选取的匿名改写见解。', '']
        if done: lines.extend([f'结束：{china_time(self.summary["finishedAt"])}。',''])
        for h in array(self.summary.get('highlights')):
            if not isinstance(h,dict):continue
            lines.extend([f'## {h.get("title", "观察")}', '', clean(h.get('finding','')), ''])
            for rid in array(h.get('evidence')):lines.append('- '+source(rid))
            lines.append('')
            if h.get('limitation'):lines.extend(['边界：'+clean(h['limitation']),''])
        retained=[a for a in self.records['accounts'] if a.get('status')=='保留观察']
        if retained:
            lines.extend(['## 当前保留的入口', '', '按用途保留，不是账号表现排名。', '', '| 账号 | 当时粉丝 | 保留用途 |','|---|---:|---|'])
            for a in retained:lines.append(f'| {source(a["id"])} | {clean(a.get("followers"))} | {clean(a.get("finding"))} |')
            lines.append('')
        lines.extend(['<details>','<summary>全部同账号赞藏参照</summary>','','“其他作品”只表示未采用该具体玩法，不代表完全不跟市场；发布龄、时长、商业关系与曝光未控制。','','| 账号 | 具体玩法／主题 | 其他作品 | 判断与限制 |','|---|---|---|---|'])
        for c in self.records['comparisons']:
            def samples(ids):
                parts=[]
                for rid in ids:
                    p=by_id.get(rid,{})
                    v=p.get('counts') or p
                    likes=v.get('likes');saves=v.get('saves')
                    n=lambda z:'未显示' if z is None else str(z)
                    parts.append(source(rid)+f'（赞{n(likes)}／藏{n(saves)}；{clean(first(p,"publishedDisplay","date"))}）')
                return '<br>'.join(parts) or '未匹配'
            lines.append(f'| {clean(first(c,"author","account"))} | {samples(c.get("trendPosts",[]))} | {samples(c.get("regularPosts",[]))} | {clean(c.get("finding"))} |')
        lines.extend(['','</details>','','## 证据边界',''])
        for x in array(self.summary.get('limitations')):lines.append('- '+clean(x))
        counts='、'.join(f'{LABELS[k]}{len(self.records[k])}条' for k in ('accounts','posts','comparisons','queries','chains'))
        lines.extend(['',f'目录记录数：{counts}。其中含停止分支、供给与普通参与者，不等于已确认 KOL 数。','',f'可复现命令：`python build_report.py --session observations.json --summary summary.json --output index.html --publication --readme README.md`。',''])
        path.write_text('\n'.join(lines),encoding='utf-8')

    def link(self, value, label=None):
        value = str(value).strip()
        label = label or value
        if value in self.refs:
            return f'<a href="#{esc(self.refs[value])}" data-record-link>{esc(label)}</a>'
        parsed = urlparse(value)
        if parsed.scheme.lower() in ("http", "https"):
            return f'<a href="{esc(value)}" target="_blank" rel="noopener noreferrer">{esc(label)} ↗</a>'
        if value.startswith("#"):
            anchor = value[1:]
            valid = anchor in self.refs.values() or anchor in ("focus", "cases", "archive") or anchor in {f"archive-{k}" for k in COLLECTIONS}
            return f'<a href="{esc(value)}" data-record-link>{esc(label)}</a>' if valid else esc(label)
        # No active or file URL schemes. Ordinary local evidence links remain local.
        if re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", value) and not re.match(r"^[a-zA-Z]:[\\/]", value):
            return esc(value)
        path = Path(value)
        if not path.is_absolute():
            path = self.session_path.parent / path
        path = path.resolve()
        try:
            relative = os.path.relpath(path, self.base).replace("\\", "/")
            href = quote(relative, safe="/._-")
        except ValueError:
            return esc(value)
        self.local_links[str(path)] = {
            "value": value, "resolved": str(path), "exists": path.is_file(),
            "inReportFolder": path == self.base or self.base in path.parents,
        }
        missing = ' <span class="missing">（本地文件缺失）</span>' if not path.is_file() else ""
        return f'<a href="{esc(href)}">{esc(label)}</a>{missing}'

    def rich(self, value, evidence=False):
        if value is None or value == "" or value == []:
            return '<span class="muted">未记录</span>'
        if isinstance(value, list):
            return '<ul class="compact">' + "".join(f"<li>{self.rich(x, evidence=evidence)}</li>" for x in value) + "</ul>"
        if isinstance(value, dict):
            url = first(value, "url", "href", "path", "file", "screenshot", "ref")
            if url and isinstance(url, str):
                label = first(value, "label", "caption", "title", "name", default=url)
                rest = {k: v for k, v in value.items() if k not in ("url", "href", "path", "file", "screenshot", "ref", "label", "caption", "title", "name")}
                return self.link(url, str(label)) + (self.rich(rest) if rest else "")
            return '<dl class="pairs">' + "".join(f'<dt>{esc(LABELS.get(k, k))}</dt><dd>{self.rich(v, evidence=k == "evidence")}</dd>' for k, v in value.items()) + "</dl>"
        string = str(value)
        if string in self.refs or string.startswith(("https://", "http://", "#")):
            return self.link(string)
        if evidence and (re.search(r"\.(?:png|jpe?g|webp|gif|pdf|txt|json|html|md)(?:$|[?#])", string, re.I) or re.match(r"^[a-zA-Z]:[\\/]", string)):
            return self.link(string)
        return esc(string).replace("\n", "<br>")

    def field(self, label, value, evidence=False):
        if value in (None, "", []):
            return ""
        return f'<div class="field"><div class="field-label">{esc(label)}</div><div>{self.rich(value, evidence=evidence)}</div></div>'

    def flags(self, record):
        if not isinstance(record, dict):
            return []
        status_text = " ".join(text_value(record.get(k)) for k in ("status", "kind", "finding", "classification", "kolStatus", "verification", "reason", "note"))
        classification_text = " ".join(text_value(record.get(k)) for k in ("status", "classification", "excludeReason", "exclusion"))
        found = []
        old_brand_marked = re.search(r"旧品牌|上轮品牌|上轮已|重复品牌|excluded|prior.round", classification_text, re.I)
        old_brand_explicit = re.search(r"(?:排除|跳过)[：:\s]*(?:旧品牌|上轮品牌)|(?:旧品牌|上轮品牌).{0,10}(?:排除|不计入|跳过)", status_text, re.I)
        if old_brand_marked or old_brand_explicit:
            found.append("旧品牌排除")
        if re.search(r"非\s*A2O|不是\s*A2O|non[- ]?A2O|not A2O", status_text, re.I):
            found.append("同名或作品误连")
        identity_text = " ".join(text_value(record.get(k)) for k in ("kind", "status", "classification", "kolStatus", "verification"))
        # Revenue/ROI uncertainty is not uncertainty about who the creator is.
        identity_unconfirmed = re.search(r"未核|未独立核|待核|待.{0,8}核验|待验证|unverified|unconfirmed|身份不明", identity_text, re.I)
        identity_restricted = re.search(r"非已确认|不升级|不充当|不冒充|不计新KOL|IP选编|同人|饭号|新个人创作者|规模不足|非.{0,8}成熟KOL|品牌候选", identity_text, re.I)
        if identity_unconfirmed or identity_restricted:
            found.append("KOL 身份待核")
        if record.get("excludeFromRecentTrend") is True:
            found.append("历史参考")
        if re.search(r"跨平台|跳平台|cross.platform", status_text, re.I):
            found.append("跨平台接续")
        if re.search(r"空白|无结果|无可见|无有效|未找到|未检出|blank|no.result|empty", status_text, re.I):
            found.append("空白路径")
        return found

    def pills(self, items):
        return '<div class="pills">' + "".join(f'<span class="pill">{esc(x)}</span>' for x in items if x) + "</div>"

    def related_account(self, post):
        """Match only explicit names/aliases within the same platform."""
        author = post.get("author", "")
        author = first(author, "name", "title") if isinstance(author, dict) else str(author)
        author = author.strip().casefold()
        post_platform = platform_name(post.get("platform") or ("小红书" if "xiaohongshu.com" in post.get("url", "") else "")).casefold()
        for index, account in enumerate(self.records["accounts"], 1):
            if not isinstance(account, dict):
                continue
            account_platform = platform_name(account.get("platform", "")).casefold()
            if not post_platform or account_platform != post_platform:
                continue
            name = str(first(account, "author", "name", "title")).strip().casefold()
            aliases = {name, *(part.strip() for part in name.split(" / "))}
            aliases.update(str(x).strip().casefold() for x in array(account.get("aliases")))
            try:
                parsed = urlparse(account.get("url", ""))
                pieces = [x for x in parsed.path.split("/") if x]
                if "tiktok.com" in parsed.netloc and pieces and pieces[0].startswith("@"):
                    aliases.add(pieces[0][1:].casefold())
                elif "instagram.com" in parsed.netloc and len(pieces) == 1:
                    aliases.add(pieces[0].casefold())
            except (ValueError, TypeError):
                pass
            if author and author in aliases:
                return index, account
        return None

    def boundaries(self, kind, record):
        notes = []
        if record.get("excludeFromRecentTrend") is True or record.get("excludeRecent") is True:
            notes.append('<p><b>历史参考</b> 本条不纳入近期趋势判断；发布日期与首次发布是否核实，以本卡记录为准。</p>')
        for key in ("status", "limitation", "limitations", "caveat", "boundary", "commentStatus"):
            if record.get(key):
                notes.append(f'<div>{self.rich(record[key])}</div>')
        if kind == "posts":
            related = self.related_account(record)
            if related:
                index, account = related
                identity = first(account, "kind", "accountType", "classification", "kolStatus")
                if identity:
                    notes.append(f'<div><b>账号身份记录</b> {self.rich(identity)} · <a href="#accounts-{index}" data-record-link>查看账号依据</a></div>')
                if account.get("status") and account["status"] != record.get("status"):
                    notes.append(f'<div>{self.rich(account["status"])}</div>')
                if "KOL 身份待核" in self.flags(account):
                    notes.append('<p class="identity-caution">本轮不将此账号计为已确认 KOL 品牌。</p>')
            else:
                notes.append('<p class="identity-caution">本卡保留作品观察；尚无可匹配的同平台账号身份记录，KOL 品牌身份未确认。</p>')
        return '<aside class="case-boundary">' + "".join(notes) + '</aside>' if notes else ""

    def reader_group(self, record, kind="posts"):
        """Conservative presentation routing; never a KOL success classifier."""
        related = self.related_account(record) if kind == "posts" else None
        account = related[1] if related else record if kind == "accounts" else {}
        status = text_value(record.get("status"))
        account_status = text_value(account.get("status"))
        if record.get("excludeTarget") is True or account.get("excludeTarget") is True or account_status.startswith("排除"):
            return "stop", "已按用户的目标形象或品类要求排除此入口，保留原记录作旁证。"
        if account.get("readerUse") == "reference":
            return "supply", "仅保留审美、包装或供给参考，不作目标用户情绪发现主入口。"
        hop = text_value(record.get("nextHop"))
        account_hop = text_value(account.get("nextHop"))
        explicit_stop = r"停止|暂止|止步|分支止步|不再延伸|不延伸饭圈|不深挖|不保留.*主观察|而非深挖|回主标签拓宽"

        def stopped(value):
            # A conditional future action or a temporary load failure is not a completed stop.
            for sentence in re.split(r"[。；;\n]", value):
                if re.search(r"未.*则停止|若.*停止|如果.*停止", sentence) and not re.search(r"已(?:经)?停止|已(?:经)?止步", sentence):
                    continue
                positive = re.sub(r"(?:尚未|还未|暂不|不应|不要|不必|无需|不会|不再|不|未)停止", "", sentence)
                if re.search(explicit_stop, positive):
                    return True
            return False

        flags = self.flags(record)
        if any(x in flags for x in ("旧品牌排除", "同名或作品误连")) or status.startswith("排除") or "不计新KOL适配成功" in status:
            return "stop", "来源明确排除该路径。"
        if stopped(status) or stopped(account_status) or stopped(hop) or (account and stopped(account_hop)):
            return "stop", "本轮记录已将这条路径止步。"
        identity = " ".join(text_value(account.get(k)) for k in ("kind", "accountType", "status", "classification", "kolStatus", "verification"))
        source_role = re.search(r"供给层|模板|虚拟服装|动作资源|动捕|选编|同人|饭号|编舞师", identity, re.I)
        uncertain = re.search(r"候选|小体量|新个人|成熟度|未确认|未确定|非已确认|待核|未核|未独立核|归属未证实|未证实", identity, re.I)
        if source_role or uncertain:
            return "supply", "先保留身份、来源或制作供给线索。"
        scanned = account.get("scannedRecentNonPinned")
        repeated = len(scanned) if isinstance(scanned, list) else scanned if isinstance(scanned, (int, float)) else 0
        personal = re.search(r"个人|人格|创作者|博主|舞者|音乐|角色设计", identity)
        if account and personal and repeated >= 3:
            return "revisit", "主页已有多帖持续表达，可回访具体作品。"
        return "supply", "当前保留作品线索，身份或持续表达证据仍待补。"

    def case_card(self, item, index):
        if not isinstance(item, dict):
            item = {"title": str(item)}
        group, reason = self.reader_group(item)
        author = text_value(item.get("author")) or "作者未记录"
        title = first(item, "postTitle", "title", default=f"原帖 {index}")
        title_link = self.link(item["url"], title) if item.get("url") else esc(title)
        flags = self.flags(item)
        parts = [f'<article id="case-posts-{index}" class="case-card"><div class="record-top"><span class="eyebrow">{esc(platform_name(item.get("platform")))}</span><span class="reader-badge {group}">{esc(READER_GROUPS[group][0])}</span></div><h3>{esc(author)}</h3><h4>{title_link}</h4>']
        if flags:
            parts.append(self.pills(flags))
        parts.append(self.boundaries("posts", item))
        published = first(item, "publishedDisplay", "published", "dateText", "date")
        if published:
            parts.append(self.field("发布时间", published))
        counts = item.get("counts")
        if not counts:
            counts = {LABELS.get(key, key): ("未公开或未显示" if item[key] is None else item[key])
                      for key in ("likes", "saves", "views", "commentsCount") if key in item}
        parts.append(self.field("可见数据快照", counts))
        parts.append(self.field("形式", first(item, "format", "duration")))
        parts.append(self.field("本帖观察", item.get("finding")))
        parts.append(self.thumbnail(item))
        parts.append(self.field("标签", item.get("tags")))
        signal_text = " ".join(text_value(item.get(k)) for k in ("title", "finding", "commentSignals"))
        if re.search(r"口令|CTA|关键词.{0,15}(?:链接|领取)|留言.{0,15}(?:索|领取|链接)", signal_text, re.I):
            parts.append('<p class="signal-note">口令索链接的 CTA 评论与有内容的评价分开看；总评论量不等于自然情绪反馈。</p>')
        elif re.search(r"征集.{0,15}(?:照片|兔图|粉丝)|招募", signal_text):
            parts.append('<p class="signal-note">此处含作者征集或招募参与；不全部当作未经引导的自然反馈。</p>')
        raw_comments = first(item, "commentSignals", "comments", "commentEvidence", default=[])
        comments = raw_comments if isinstance(raw_comments, list) else []
        if comments:
            parts.append('<div class="field"><div class="field-label">评论观察摘要</div>' + self.rich(comments[:2]) + '</div>')
            if len(comments) > 2:
                parts.append(f'<details class="evidence-detail"><summary>其余评论摘录（{len(comments)-2}条）</summary>{self.rich(comments[2:])}</details>')
            parts.append('<p class="muted">评论身份与激励未说明时按未核处理。</p>')
        parts.append(self.field("下一接续", item.get("nextHop") or "本轮未记录新的接续。"))
        parts.append(f'<p class="route-reason">{esc(reason)}</p>')
        parts.append(f'<details class="evidence-detail"><summary>原帖证据与完整记录</summary>{self.field("证据", item.get("evidence"), evidence=True)}{self.field("观察时间", item.get("observedAt"))}<p><a href="#posts-{index}" data-record-link>查看完整记录</a></p></details></article>')
        return "".join(parts)

    def reader_preview(self, groups):
        pieces = ['<section class="reader-overview"><h2>按本轮用途看线索</h2><p class="muted">下面按原记录顺序举例，不是排名或成功 KOL 数量。</p><div class="reader-grid">']
        for key, (title, description) in READER_GROUPS.items():
            examples = []
            authors = set()
            for index, post in groups[key]:
                author = text_value(post.get("author")) or "作者未记录"
                if author in authors:
                    continue
                authors.add(author)
                examples.append(f'<li><a href="#case-posts-{index}">{esc(author)}</a><span>{esc(first(post, "postTitle", "title", default="原帖"))}</span></li>')
                if len(examples) == 3:
                    break
            pieces.append(f'<div class="reader-box {key}"><h3>{esc(title)}</h3><p>{esc(description)}</p>' + ('<ul>' + "".join(examples) + '</ul>' if examples else '<p class="muted">本轮尚无对应原帖。</p>') + '</div>')
        pieces.append('</div></section>')
        return "".join(pieces)

    def thumbnail(self, record):
        image = record.get("image")
        if not image:
            return ""
        caption = record.get("imageCaption", "")
        if isinstance(image, dict):
            caption = first(image, "caption", "description", default=caption)
            image = first(image, "path", "file", "url")
        if not isinstance(image, str) or not image:
            return ""
        link = self.link(image, "查看截图原文件")
        parsed = urlparse(image)
        if parsed.scheme and not re.match(r"^[a-zA-Z]:[\\/]", image):
            return f'<div class="field"><div class="field-label">截图来源</div>{link}<p class="muted">截图只证可见帧，非全片质量评估。</p></div>'
        path = Path(image)
        if not path.is_absolute():
            path = self.session_path.parent / path
        path = path.resolve()
        if not path.is_file() or path.suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp", ".gif"):
            return f'<div class="field">{link}</div>'
        try:
            src = quote(os.path.relpath(path, self.base).replace("\\", "/"), safe="/._-")
        except ValueError:
            return f'<div class="field">{link}</div>'
        alt = str(first(record, "imageAlt", default="本帖可见帧截图"))
        detail = f'<span>{self.rich(caption)}</span>' if caption else ""
        return f'<figure class="case-image"><img src="{esc(src)}" alt="{esc(alt)}" loading="lazy" decoding="async"><figcaption>{detail}<span>截图只证可见帧，非全片质量评估。</span>{link}</figcaption></figure>'

    def record(self, kind, item, index, compact=False):
        record_id = f"{kind}-{index}"
        if not isinstance(item, dict):
            item = {"text": item}
        title = first(item, "title", "name", "query", "label", "id", default=f"{LABELS[kind]} {index}")
        platform = text_value(item.get("platform"))
        flags = self.flags(item)
        if kind == "posts":
            related = self.related_account(item)
            if related and "KOL 身份待核" in self.flags(related[1]) and "KOL 身份待核" not in flags:
                flags.append("KOL 身份待核")
        search = " ".join((kind, text_value(item)))
        parts = [f'<article id="{record_id}" class="record searchable" data-search="{esc(search.lower())}">', f'<div class="record-top"><span class="eyebrow">{esc(platform or LABELS[kind])}</span><span class="record-id">{esc(first(item, "id", "recordId", default=record_id))}</span></div>', f'<h3>{esc(title)}</h3>']
        if flags:
            parts.append(self.pills(flags))
        if item.get("url"):
            parts.append(f'<p class="source-link">{self.link(item["url"], "打开账号" if kind == "accounts" else "打开原帖" if kind == "posts" else "打开来源")}</p>')
        parts.append(self.boundaries(kind, item))
        if kind == "accounts":
            group, _ = self.reader_group(item, "accounts")
            parts.append(self.pills([READER_GROUPS[group][0]]))
            keys = ("kind", "accountType", "status", "followers", "finding", "scannedRecentNonPinned", "whySelected", "nextHop", "evidence", "observedAt")
        elif kind == "posts":
            keys = ("author", "finding", "format", "trendClassification", "whySelected", "tags", "commentSignals", "comments", "nextHop", "comparisonRole", "publishedDisplay", "published", "date", "counts", "likes", "saves", "commentsCount", "evidence", "observedAt")
        elif kind == "comparisons":
            keys = ("account", "author", "trend", "trendPosts", "regular", "regularPosts", "outsideWindowPosts", "assessment", "finding", "limitation", "observedAt")
        elif kind == "chains":
            keys = ("entry", "from", "to", "via", "path", "steps", "postIds", "finding", "status", "why", "reason", "next", "nextHop", "postUrls", "evidence", "observedAt", "at")
        else:
            keys = ("query", "keyword", "platform", "action", "whySelected", "finding", "result", "outcome", "reason", "note", "nextHop", "evidence", "observedAt", "at")
        audit_parts = []
        for key in keys:
            rendered = self.field(LABELS.get(key, key), item.get(key), evidence=key == "evidence")
            if key in ("followers", "published", "counts", "evidence", "observedAt", "at"):
                audit_parts.append(rendered)
            elif key == "commentSignals" and item.get(key):
                parts.append(f'<details class="evidence-detail"><summary>评论摘录与身份边界</summary>{rendered}<p class="muted">身份与激励未说明时按未核处理。</p></details>')
            else:
                parts.append(rendered)
            if key == "finding" and kind == "posts":
                audit_parts.append(self.thumbnail(item))
        if any(audit_parts):
            parts.append('<details class="evidence-detail"><summary>时间、可见数据与证据</summary>' + "".join(audit_parts) + '</details>')
        # Full source preserves any later schema fields without promoting them to findings.
        parts.append(f'<details class="source-detail"><summary>查看完整记录</summary><pre>{esc(json.dumps(item, ensure_ascii=False, indent=2))}</pre></details></article>')
        return "".join(parts)

    def highlight(self, item, index):
        if not isinstance(item, dict):
            item = {"title": item}
        title = first(item, "title", "headline", "finding", default=f"本轮观察 {index}")
        body = first(item, "finding", "observation", "detail", "description", "text")
        parts = [f'<article class="highlight"><span class="eyebrow">观察 {index:02}</span><h2>{esc(title)}</h2>']
        if body and str(body) != str(title):
            parts.append(f'<p class="lead-small">{self.rich(body)}</p>')
        parts.append(self.field("直接证据", first(item, "evidence", "sources", "recordIds"), evidence=True))
        for label, keys in (("原帖入口", ("postUrls", "postUrl", "urls")), ("账号入口", ("accountUrls", "accountUrl"))):
            parts.append(self.field(label, first(item, *keys), evidence=True))
        implication = first(item, "implication", "meaning", "application")
        if implication:
            parts.append(f'<div class="inference"><b>项目推演</b>{self.rich(implication)}</div>')
        limit = first(item, "limitation", "limitations", "caveat", "boundary")
        if limit:
            parts.append(f'<div class="boundary"><b>解读边界</b>{self.rich(limit)}</div>')
        parts.append("</article>")
        return "".join(parts)

    def phase_context(self):
        note = self.summary.get("phaseNote")
        if note:
            return '<aside class="phase-context"><h2>观察阶段与覆盖边界</h2>' + self.rich(note) + self.field("阶段依据", self.summary.get("phaseEvidence"), evidence=True) + '<p class="muted">总观察时长不等于全程均匀广扫；各阶段实际覆盖以原帖记录为准。</p></aside>'
        steering = [x for x in array(self.session.get("steering")) if isinstance(x, dict)]
        correction = next((x for x in steering if re.search(r"NEON", text_value(x), re.I) and re.search(r"不要停留\s*NEON|NEON降为起点|纠偏|快速广面", text_value(x), re.I)), None)
        if not correction:
            return ""
        at = first(correction, "observedAt", "at")
        when = str(at)
        if at:
            try:
                when = datetime.fromisoformat(str(at).replace("Z", "+00:00")).astimezone(CHINA_TZ).strftime("%m-%d %H:%M（北京时间）")
            except ValueError:
                pass
        applied = first(correction, "applied", "instruction", "request")
        return '<aside class="phase-context"><h2>先分清两段观察</h2><div class="phase-grid"><div><b>前段 · NEON 起点与延伸</b><p>前段记录偏重 NEON，不能把它当作全程跨题材广扫。</p></div><div><b>纠偏后 · 快速跨账号、跨题材</b>' + (f'<p class="muted">纠偏记录：{esc(when)}</p>' if when else "") + f'<p>{self.rich(applied)}</p></div></div><p class="muted">此处按 session 的纠偏记录说明阶段；后段实际覆盖以原帖为准。总观察时长不等于全程广扫。</p></aside>'

    def trend_candidates(self):
        candidates = array(self.summary.get("trendCandidates"))
        if not candidates:
            return ""
        rules = [x.get("operationalRule") for x in array(self.session.get("steering")) if isinstance(x, dict) and x.get("operationalRule")]
        rule = self.rich(rules[-1]) if rules else "按同一标签、相近时间、相似内核及不同方向的独立主体交叉核对；数量口径和限制需逐条说明。"
        parts = ['<section class="trend-candidates"><h2>趋势候选判定</h2><p class="muted">' + rule + '</p><p class="candidate-caution">以下是摘要提供的候选判断。账号数、方向与独立性均需按原帖查证；原声视频总量、同一主体跨平台和统一活动参与不能直接充当独立 KOL 数。</p><div class="record-grid">']
        for index, candidate in enumerate(candidates, 1):
            if not isinstance(candidate, dict):
                candidate = {"tag": str(candidate)}
            tag = first(candidate, "tag", default=f"候选 {index}")
            status = first(candidate, "status", default="待核候选")
            parts.append(f'<article class="trend-card"><span class="eyebrow">候选 {index:02} · 摘要判断</span><h3>{esc(tag)}</h3><p class="trend-status">{self.rich(status)}</p>')
            parts.append(self.field("时间窗", candidate.get("window") or "待核"))
            independent = candidate.get("independentAccounts")
            parts.append(self.field("独立账号（摘要记录，需查证）", independent if independent not in (None, "", []) else "尚未提供可核对记录"))
            parts.append(self.field("内容方向", candidate.get("directions") or "待核"))
            parts.append(self.field("同一标签与相似内核的依据", candidate.get("evidence") or "尚未提供直接依据", evidence=True))
            parts.append(self.field("逐帖入口", candidate.get("postUrls") or "尚未列出原帖链接", evidence=True))
            limitation = candidate.get("limitation") or "主体独立性、共同内核和样本边界尚未写明；先保留候选，不视为已证趋势。"
            parts.append('<div class="boundary"><b>判定边界</b>' + self.rich(limitation) + '</div></article>')
        parts.append('</div></section>')
        return "".join(parts)

    def status_groups(self):
        groups = {name: [] for name in ("KOL 身份待核", "同名或作品误连", "旧品牌排除", "历史参考", "跨平台接续", "空白路径")}
        for kind in ("accounts", "posts", "chains", "queries", "blockers"):
            for i, item in enumerate(self.records[kind], 1):
                for flag in self.flags(item):
                    title = first(item, "title", "name", "query", "id", default=f"{LABELS[kind]} {i}")
                    groups[flag].append(f'<li><a href="#{kind}-{i}" data-record-link>{esc(title)}</a> <span class="muted">{esc(item.get("platform", ""))}</span></li>')
        return '<details class="evidence-detail"><summary>查看身份、同名与空白路径的完整分组</summary><div class="status-grid">' + "".join(f'<div class="status-box"><h3>{esc(name)}</h3>' + ('<ul class="compact">' + "".join(items) + "</ul>" if items else '<p class="muted">本轮来源尚无明确标记。</p>') + "</div>" for name, items in groups.items()) + "</div></details>"

    def comparisons(self):
        rows = self.records["comparisons"]
        if not rows:
            return ""
        def samples(items, empty):
            if not items:
                return f'<span class="muted">{esc(empty)}</span>'
            rendered = []
            for item in array(items):
                if isinstance(item, str):
                    item = {"post": item}
                if not isinstance(item, dict):
                    rendered.append(self.rich(item))
                    continue
                ref = item.get("post", "")
                post = next((p for p in self.records["posts"] if isinstance(p, dict) and p.get("id") == ref), {})
                label = first(post, "postTitle", "title", default=ref or "作品")
                snapshot = item.get("snapshot")
                if not snapshot and post:
                    snapshot = f'{post.get("likes", "未核")}赞 / {post.get("saves") if post.get("saves") is not None else "未显示"}藏；{first(post, "publishedDisplay", "published", default="日期未核")}；{post.get("format", "形式未核")}'
                rendered.append('<div class="compare-sample">' + self.link(ref, label) + '<br><span>' + self.rich(snapshot) + '</span></div>')
            return "".join(rendered)

        parts = ['<section class="subsection"><h2>同账号：跟进与常规内容的赞藏</h2><p class="muted">跟进按具体话题、模板或主题分别核验，候选单独注明；常规只是未见该具体跟进，不代表完全不受市场影响。均为原帖快照，缺项不填零。差距不直接作为因果增量或ROI。</p><div class="table-scroll"><table class="comparison-table"><thead><tr><th>账号 / 平台</th><th>具体跟进 / 候选</th><th>常规 / 其他对照</th><th>当前判断</th></tr></thead><tbody>']
        for row in rows:
            name = esc(first(row, "account", "author", default="待核"))
            platform = esc(platform_name(row.get("platform")))
            trend = samples(row.get("trend") or row.get("trendPosts"), "尚缺原帖")
            regular = samples(row.get("regular") or row.get("regularPosts"), "尚缺合适对照；不补成零")
            assessment = self.rich(row.get("assessment") or row.get("finding") or "样本待补")
            limitation = self.rich(row.get("limitation") or "")
            parts.append(f'<tr><td><b>{name}</b><br>{platform}</td><td data-label="具体跟进 / 候选">{trend}</td><td data-label="常规 / 其他对照">{regular}</td><td data-label="当前判断">{assessment}<details class="evidence-detail"><summary>可比性与缺项</summary>{limitation}</details></td></tr>')
        parts.append('</tbody></table></div></section>')
        if len(rows) > 5:
            return f'<details class="subsection comparison-disclosure"><summary>展开全部 {len(rows)} 组同账号赞藏对照与可比性说明</summary>' + "".join(parts) + '</details>'
        return "".join(parts)

    def build(self):
        summary = self.summary
        finished = bool(summary.get("finishedAt"))
        status = "本轮已结束" if finished else "持续观察"
        highlights = first(summary, "highlights", "keyFindings", "findings", "conclusions", default=[])
        highlights = array(highlights)
        home = "".join(self.highlight(x, i) for i, x in enumerate(highlights, 1))
        if not home:
            empty_title = "本轮重点尚未写入" if finished else "本轮仍在持续观察"
            home = f'<div class="empty"><h2>{empty_title}</h2><p>尚未写入本轮重点。账号、原帖与接续理由可在“案例与接续”中逐条查证；当前记录不构成品牌排名或增长速度判断。</p></div>'
        overview = first(summary, "overview", "intro", "thesis", "summary")
        next_steps = first(summary, "nextSteps", "nextHops", "followUps", default=[])
        limits = first(summary, "limitations", "caveats", "boundaries", default=[])
        cases = []
        grouped_posts = {key: [] for key in READER_GROUPS}
        for index, post in enumerate(self.records["posts"], 1):
            group, _ = self.reader_group(post)
            grouped_posts[group].append((index, post))
        for group, (group_title, description) in READER_GROUPS.items():
            cards = "".join(self.case_card(post, index) for index, post in grouped_posts[group])
            cases.append(f'<section class="subsection reader-section {group}" id="route-{group}"><h2>{esc(group_title)}</h2><p class="muted">{esc(description)}</p><div class="record-grid">' + (cards or '<p class="muted">尚无对应原帖。</p>') + '</div></section>')
        if self.records["chains"]:
            cases.append('<section class="subsection"><h2>已记录的接续路径</h2><div class="record-grid">' + "".join(self.record("chains", chain, index) for index, chain in enumerate(self.records["chains"], 1)) + '</div></section>')
        preview = self.reader_preview(grouped_posts)
        phase_html = self.phase_context()
        trends_html = self.trend_candidates()
        comparisons_html = self.comparisons()
        home = phase_html + home + comparisons_html + trends_html + preview if highlights else phase_html + comparisons_html + trends_html + preview + home
        archive = []
        for kind in COLLECTIONS:
            archive.append(f'<section class="subsection" id="archive-{kind}"><h2>{LABELS[kind]} <span class="count">{len(self.records[kind])}</span></h2><div class="record-grid">' + ("".join(self.record(kind, x, i) for i, x in enumerate(self.records[kind], 1)) or '<p class="muted">尚无记录。</p>') + "</div></section>")
        # Archive copies need distinct IDs; case links always point to the archive originals.
        cases_html = "".join(cases)
        cases_html = re.sub(r' id="((?:posts|chains)-\d+)"', r' id="case-\1"', cases_html)
        # Render these before the link audit so their local evidence is checked too.
        next_html = self.rich(next_steps, evidence=True) if next_steps else ""
        limits_html = self.rich(limits) if limits else ""
        source_links = [self.link(self.session_path, "session.json")]
        if self.summary_path.exists():
            source_links.append(self.link(self.summary_path, "summary.json"))
        source_links.append(self.link(Path(__file__).resolve(), "生成脚本"))
        for index, source in enumerate(self.sources):
            suffix = "session" if index == 0 else "summary"
            snapshot = self.output_path.with_name(f"{self.output_path.stem}-{suffix}-snapshot.json")
            if not self.publication:
                snapshot.write_bytes(self.source_bytes[source["path"]])
            source["snapshot"] = source["path"] if self.publication else str(snapshot)
        source_rows = "".join(f'<tr><td>{self.link(s["snapshot"], s["file"] + " 生成快照")}</td><td>{s["bytes"]}</td><td><code>{s["sha256"]}</code></td></tr>' for s in self.sources)
        counts = {key: len(self.records[key]) for key in COLLECTIONS}
        audit_html = f'<details class="subsection audit"><summary>来源快照与本地链接检查</summary><p>{" · ".join(source_links)}</p><p>全部事实来自本轮 session 与可选 summary。快照保存本次生成时实际读取的字节，供源文件后续更新后复核。读者分层仅按当前路径用途整理，不作为 KOL 认证。完整记录保留原始字段。</p><div class="table-scroll"><table><thead><tr><th>快照</th><th>字节</th><th>SHA-256</th></tr></thead><tbody>{source_rows}</tbody></table></div><p class="muted">记录数：{esc(" · ".join(f"{LABELS[k]} {v}" for k, v in counts.items()))}。本地链接检查只验证文件存在；不验证外部网址。</p>'
        missing = [x for x in self.local_links.values() if not x["exists"]]
        audit_html += '<p class="' + ('missing' if missing else 'muted') + '">' + (f'本地证据缺失 {len(missing)} 项：' + "、".join(esc(x["value"]) for x in missing) if missing else f'本地链接存在性检查通过（{len(self.local_links)} 项）。') + '</p></details>'
        title = first(summary, "title", default="跨账号接链，核验近期标签候选")
        intro = f'<p class="intro">{self.rich(overview)}</p>' if overview else '<p class="intro">沿实际作者、作品与标签快速接续不同题材；时间窗、主体独立性与共同内核逐帖核对。</p>'
        timing = ' · '.join(f'{label} {esc(china_time(self.session.get(key)))}' for label, key in (("开始", "startedAt"), ("计划至", "plannedEndAt")) if self.session.get(key))
        if finished:
            timing += (' · ' if timing else '') + '结束 ' + esc(china_time(summary["finishedAt"]))
        identity_note = '<p class="focus-note">本轮含身份待核候选；新手、选编与饭号均不因被收录或单帖高赞就确认为 KOL 品牌。</p>' if any("KOL 身份待核" in self.flags(x) for x in self.records["accounts"]) else ""
        parts = [f'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{esc(title)}</title><style>{CSS}</style></head><body><div class="page"><header><div class="brand">FIELD NOTES <span>创作者 / 标签候选观察</span></div><div class="hero"><span class="status {"done" if finished else "ongoing"}">{status}</span><h1>{esc(title)}</h1>{intro}<p class="timing">{timing}</p></div></header><nav class="tabs" aria-label="报告导航"><button class="active" data-tab="focus">本轮重点</button><button data-tab="cases">案例与接续</button><button data-tab="archive">全部记录</button></nav><main><section id="focus" class="tab-panel">{identity_note}<div class="highlights">{home}</div>']
        if next_steps:
            parts.append(f'<section class="subsection next"><h2>值得继续看的线索</h2>{next_html}</section>')
        if limits:
            parts.append(f'<aside class="limits"><h2>影响解读的限制</h2>{limits_html}</aside>')
        parts.append(f'</section><section id="cases" class="tab-panel"><div class="section-head"><h2>每条线索都能回到原帖</h2><p>按本轮记录顺序呈现，作品案例的收录不自动确认账号为 KOL 品牌。评论是可见信号；身份、激励与样本边界以记录为准。</p></div>{cases_html}<section class="subsection"><h2>需要分开理解的路径</h2><p class="muted">以下按来源中的明确标记归类。没有标记不代表已经核实。</p>{self.status_groups()}</section></section><section id="archive" class="tab-panel"><div class="section-head"><h2>全部本轮记录</h2><p>搜索账号、标签、评论、下一跳或受阻原因；每条记录可展开查看原始内容。</p><input id="search" type="search" aria-label="搜索全部记录" placeholder="搜索本轮记录"><span id="search-status" role="status"></span></div><div class="archive-nav">' + "".join(f'<a href="#archive-{k}">{LABELS[k]}</a>' for k in COLLECTIONS) + f'</div>{"".join(archive)}{audit_html}</section></main><footer>本轮观察记录 · 无品牌排名 · 可见数据以各自观察时间为准</footer></div><script>{JS}</script></body></html>')
        result = "".join(parts)
        self.output_path.write_text(result, encoding="utf-8")
        audit = {
            "builtAt": datetime.now(CHINA_TZ).isoformat(timespec="seconds"),
            "finished": finished, "finishedAt": summary.get("finishedAt"), "report": str(self.output_path),
            "sources": self.sources, "counts": counts,
            "readerRoutePostCounts": {key: len(values) for key, values in grouped_posts.items()},
            "readerGroupingRule": "按当前路径用途整理，不是确认KOL数、成功率或长期账号排名。",
            "localLinkChecks": list(self.local_links.values()), "missingLocalLinks": len(missing),
            "limits": ["只检查本地文件存在性；没有联网验证外部链接", "重点只来自本轮 summary；未填 finishedAt 时不展示完成状态"],
        }
        audit_path = self.output_path.with_name(self.output_path.stem + "-audit.json")
        audit_path.write_text(json.dumps(audit, ensure_ascii=False, indent=2), encoding="utf-8")
        return audit


CSS = r"""
.phase-context{margin:0 0 26px;padding:24px 27px;background:#edf0eb;border:1px solid #dce3df}.phase-context h2,.trend-candidates>h2{font-size:21px}.phase-grid{display:grid;grid-template-columns:1fr 1fr;gap:25px}.phase-grid b{font-size:14px}.phase-grid p{font-size:13px;line-height:1.75;margin:7px 0}.phase-context>.muted{margin:15px 0 0}.trend-candidates{margin:0 0 30px}.trend-card{padding:24px 27px;background:white;border:1px solid #dce3df}.trend-card h3{font-size:21px;margin:8px 0 10px}.trend-status{font-size:12px;color:#79693d;background:#f5f1e2;display:inline-block;padding:3px 9px;margin:0}.candidate-caution{font-size:12px;color:#756443;padding:11px 14px;background:#f5f1e2;margin:15px 0 21px}@media(max-width:700px){.phase-grid{grid-template-columns:1fr;gap:14px}.phase-context,.trend-card{padding:20px}}
.reader-overview{margin:0 0 30px}.reader-overview>h2{font-size:22px}.reader-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px}.reader-box{padding:21px;background:white;border:1px solid #dce3df;border-top:3px solid #8caaa1}.reader-box.revisit{border-top-color:#1c6b51}.reader-box.stop{border-top-color:#9c9789}.reader-box h3{font-size:17px;margin:0 0 9px}.reader-box p{font-size:12px;color:#697773;margin:0 0 16px}.reader-box ul{list-style:none;margin:0;padding:0}.reader-box li+li{margin-top:12px}.reader-box a{font-size:13px;font-weight:650}.reader-box li span{display:block;font-size:11px;line-height:1.6;color:#697773;margin-top:3px}.reader-section{scroll-margin-top:90px}.reader-section>h2{margin-bottom:6px}.reader-section>p{margin-top:0;margin-bottom:20px}.case-card{padding:23px 25px;background:#fff;border:1px solid #dce3df;min-width:0;scroll-margin-top:90px}.case-card h3{font-size:19px;margin:11px 0 5px}.case-card h4{font-size:15px;font-weight:600;line-height:1.65;margin:0 0 14px}.case-card .field{font-size:14px}.reader-badge{font-size:10px;padding:2px 6px;color:#526761;background:#eff4f0;white-space:nowrap}.reader-badge.supply{background:#edf0f2;color:#5d6c74}.reader-badge.stop{background:#f1efe9;color:#776d57}.route-reason{font-size:11px;color:#697773;margin:14px 0 0}.signal-note{font-size:12px;color:#755e32;border-left:2px solid #c7b889;padding-left:10px;margin:15px 0}.evidence-detail{border-top:1px solid #dce3df;margin-top:17px;padding-top:12px}.audit>summary{font-size:15px;font-weight:650;color:#52635c}@media(max-width:850px){.reader-grid{grid-template-columns:1fr}.reader-box{padding:20px}.reader-box ul{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.reader-box li+li{margin-top:0}}@media(max-width:600px){.reader-box ul{grid-template-columns:1fr}.case-card{padding:20px}}
.case-boundary{margin:15px 0 3px;padding:11px 14px;background:#f6f3e7;border-left:2px solid #c7b889;font-size:12px;color:#665c42}.case-boundary p{margin:0}.case-boundary div+p,.case-boundary div+div{margin-top:5px}.case-boundary b{font-weight:650}.case-boundary .identity-caution{margin-top:6px;color:#755e32}.focus-note{font-size:12px;color:#79693d;margin:0 0 22px;padding:10px 14px;border-left:2px solid #c7b889}.case-image{margin:19px 0 6px;width:260px;max-width:100%}.case-image img{display:block;max-width:100%;max-height:185px;width:auto;height:auto;border:1px solid #dce3df;background:#edf0eb;object-fit:contain}.case-image figcaption{font-size:11px;color:#697773;line-height:1.6;margin-top:7px}.case-image figcaption span{display:block;margin-bottom:3px}
:root{--ink:#172a28;--soft:#697773;--accent:#1c6b51;--wash:#edf4ef;--line:#dce3df;--paper:#fff;--bg:#f5f5f0}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:Inter,"Microsoft YaHei",system-ui,sans-serif;font-size:15px;line-height:1.75}.page{max-width:1200px;margin:auto;padding:0 40px}a{color:var(--accent);text-underline-offset:4px;overflow-wrap:anywhere}a:hover{color:#103f31}.brand{display:flex;justify-content:space-between;padding:24px 0;border-bottom:1px solid var(--line);font-size:12px;font-weight:750;letter-spacing:.1em}.brand span{font-weight:500;letter-spacing:.03em;color:var(--soft)}.hero{padding:46px 0 32px;max-width:920px}.status{display:inline-block;padding:3px 11px;border-radius:99px;font-size:12px;background:#e9eee9;color:var(--accent)}.ongoing:before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:#d1952c;margin-right:7px}h1{font-size:clamp(29px,4vw,44px);line-height:1.35;letter-spacing:-.025em;margin:16px 0}h2{font-size:23px;line-height:1.5;margin:0 0 13px}h3{font-size:18px;line-height:1.5;margin:8px 0 16px}.intro{font-size:17px;color:#52635c;max-width:800px;margin:0 0 20px}.timing{font-size:12px;color:var(--soft);margin:0;overflow-wrap:anywhere}.tabs{display:flex;gap:30px;border-bottom:1px solid #bfcfc4;position:sticky;top:0;background:var(--bg);z-index:3}.tabs button{background:none;color:var(--soft);font:inherit;font-weight:650;border:0;border-bottom:3px solid transparent;padding:17px 0 13px;cursor:pointer}.tabs button.active{color:var(--ink);border-bottom-color:var(--accent)}.tab-panel{padding:34px 0 10px}.js .tab-panel{display:none}.js .tab-panel.active{display:block}.highlights{display:grid;gap:23px}.highlight{padding:30px 34px;background:var(--paper);border:1px solid var(--line);border-left:4px solid var(--accent)}.highlight h2{font-size:25px;margin-top:9px}.eyebrow{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--soft);font-weight:750}.lead-small{font-size:17px}.field{padding-top:15px}.field-label{font-size:12px;color:var(--soft);font-weight:650;margin-bottom:4px}.inference,.boundary{margin-top:20px;padding:14px 17px;font-size:14px}.inference{background:var(--wash)}.boundary{border-left:2px solid #c7b889;background:#f8f6ed}.inference b,.boundary b{display:block;margin-bottom:4px;font-size:12px}.subsection{margin:0 0 38px}.subsection>h2{margin-bottom:18px}.record-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.record{background:var(--paper);border:1px solid var(--line);padding:23px 25px;min-width:0;scroll-margin-top:90px}.record-top{display:flex;justify-content:space-between;gap:10px}.record-id{font:11px ui-monospace,monospace;color:#89928e}.record h3{margin-bottom:12px}.source-link{margin:8px 0 5px;font-size:13px}.pills{display:flex;flex-wrap:wrap;gap:5px;margin:10px 0}.pill{font-size:11px;background:#f2f1e8;color:#756234;border-radius:3px;padding:2px 6px}.source-detail{border-top:1px solid var(--line);margin-top:20px;padding-top:12px}summary{cursor:pointer;font-size:12px;color:var(--soft)}pre{font:12px/1.6 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;background:#f5f7f5;padding:13px;max-height:420px;overflow:auto}.pairs{display:grid;grid-template-columns:minmax(65px,max-content) minmax(0,1fr);gap:4px 13px;margin:5px 0}.pairs dt{font-size:12px;color:var(--soft)}.pairs dd{margin:0;min-width:0}.compact{padding-left:21px;margin:5px 0}.compact li+li{margin-top:6px}.muted{color:var(--soft);font-size:13px}.empty{padding:38px;border:1px solid var(--line);background:white}.empty p{max-width:760px;color:var(--soft);margin-bottom:0}.section-head{max-width:850px;margin-bottom:28px}.section-head>p{color:var(--soft);margin:7px 0 20px}.status-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}.status-box{background:#eff1eb;padding:20px 23px}.status-box h3{font-size:15px;margin:0 0 10px}.status-box li{font-size:13px}.next,.limits{padding:26px 30px;background:var(--wash);margin-top:25px}.limits{background:#f2efdf}.next h2,.limits h2{font-size:18px}.archive-nav{display:flex;flex-wrap:wrap;gap:19px;margin:0 0 30px;font-size:13px}.count{font-size:13px;font-weight:400;color:var(--soft);padding-left:7px}input{width:min(100%,620px);background:white;border:1px solid #b6c9bf;padding:12px 15px;font:inherit;border-radius:0}#search-status{display:block;font-size:12px;color:var(--soft);margin-top:6px}footer{border-top:1px solid var(--line);padding:25px 0 36px;color:var(--soft);font-size:11px;letter-spacing:.04em}.audit{border-top:1px solid var(--line);padding-top:25px}.audit h2{font-size:18px}.audit p{font-size:13px;color:var(--soft)}.table-scroll{overflow:auto}table{border-collapse:collapse;width:100%;font-size:12px;text-align:left}td,th{border-bottom:1px solid var(--line);padding:10px}code{font-size:10px;overflow-wrap:anywhere}.missing{color:#a24c31!important;font-size:12px}[hidden]{display:none!important}:focus-visible{outline:3px solid #b4d2bb;outline-offset:4px}@media(max-width:760px){.page{padding:0 20px}.brand span{font-size:10px}.hero{padding-top:30px}.record-grid,.status-grid{grid-template-columns:1fr}.highlight{padding:23px 22px}.highlight h2{font-size:21px}.tabs{gap:25px}.tabs button{font-size:14px}.record{padding:20px}.tab-panel{padding-top:25px}}@media print{.tabs,#search,.archive-nav,#search-status{display:none}.js .tab-panel{display:block}.record-grid{display:block}.record,.highlight{break-inside:avoid;margin-bottom:15px}.page{max-width:none;padding:0}.hero{padding:20px 0}.tab-panel{padding:15px 0}a{color:inherit}details pre{max-height:none}}
"""

CSS += r"""
.comparison-table{table-layout:fixed;background:#fff}.comparison-table td,.comparison-table th{vertical-align:top}.comparison-table th:first-child{width:13%}.comparison-table th:last-child{width:30%}.compare-sample+.compare-sample{margin-top:14px}.compare-sample>span{color:#52635c}.comparison-table details{font-size:11px;margin-top:12px}.comparison-table td>b{font-size:14px}
@media(max-width:760px){.comparison-table,.comparison-table tbody,.comparison-table tr,.comparison-table td{display:block;width:100%}.comparison-table thead{display:none}.comparison-table tr{padding:14px 16px;margin-bottom:17px;border:1px solid #dce3df}.comparison-table td{padding:9px 0;border:0}.comparison-table td[data-label]:before{content:attr(data-label);display:block;color:#697773;font-size:11px;font-weight:650;margin-bottom:5px}.comparison-table td:first-child{border-bottom:1px solid #dce3df;margin-bottom:6px}.compare-sample+.compare-sample{margin-top:8px}}
"""

JS = r"""
document.documentElement.classList.add('js');
const tabs=[...document.querySelectorAll('[data-tab]')];
const panels=[...document.querySelectorAll('.tab-panel')];
function activate(id){tabs.forEach(b=>{const on=b.dataset.tab===id;b.classList.toggle('active',on);b.setAttribute('aria-selected',on?'true':'false')});panels.forEach(p=>p.classList.toggle('active',p.id===id))}
tabs.forEach(b=>b.addEventListener('click',()=>{activate(b.dataset.tab);history.replaceState(null,'','#'+b.dataset.tab)}));
function locate(){const id=decodeURIComponent(location.hash.slice(1));if(['focus','cases','archive'].includes(id)){activate(id);return}const target=document.getElementById(id);if(target){activate(target.closest('.tab-panel')?.id||'focus');requestAnimationFrame(()=>target.scrollIntoView({block:'start'}))}else activate('focus')}
document.querySelectorAll('[data-record-link]').forEach(a=>a.addEventListener('click',()=>activate('archive')));
window.addEventListener('hashchange',locate);locate();
const search=document.getElementById('search');
search.addEventListener('input',()=>{const q=search.value.trim().toLocaleLowerCase();let count=0;const records=[...document.querySelectorAll('#archive .searchable')];records.forEach(r=>{const show=!q||r.dataset.search.includes(q);r.hidden=!show;if(show)count++});document.getElementById('search-status').textContent=q?`显示 ${count} / ${records.length} 条记录`:''});
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--session", type=Path, default=HERE / "session.json")
    parser.add_argument("--summary", type=Path, default=HERE / "summary.json")
    parser.add_argument("--output", type=Path, default=HERE / "report.html")
    parser.add_argument("--publication", action="store_true", help="Use curated inputs directly; do not duplicate raw snapshots")
    parser.add_argument("--readme", type=Path, help="Generate a compact Markdown entry from the same inputs")
    args = parser.parse_args()
    report = Report(args.session, args.summary, args.output, publication=args.publication)
    audit = report.build()
    if args.readme:
        report.write_readme(args.readme)
    print(json.dumps({"report": audit["report"], "finished": audit["finished"], "counts": audit["counts"], "missingLocalLinks": audit["missingLocalLinks"]}, ensure_ascii=True))


if __name__ == "__main__":
    main()
