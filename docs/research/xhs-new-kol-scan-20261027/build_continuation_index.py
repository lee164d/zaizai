"""Build a static, local reading index from the existing scan ledger.

This script does not fetch websites or change the source ledger.
"""

from __future__ import annotations

import html
import json
import re
from pathlib import Path
from urllib.parse import quote, urlparse


BASE = Path(__file__).resolve().parent
LEDGER = BASE / "scan-ledger-20261027.json"
OUTPUT = BASE / "continuation-index.html"
KNOWN_IDS_OUTPUT = BASE / "known-source-content-ids.txt"


def source_like_gate(source: dict, rule: dict) -> dict:
    platform = source.get("platform")
    threshold = (rule.get("strict_minimum_exclusive") or {}).get(platform)
    raw = (source.get("counts_display") or {}).get("likes")
    non_content = {"profile", "search_results", "audio_node", "audio_link"}
    if source.get("source_kind") in non_content or threshold is None:
        return {"status": "not_content_source", "eligible": False, "raw_likes_display": raw}
    if raw is None:
        return {"status": "unverified_like_count", "eligible": False, "threshold_exclusive": threshold, "raw_likes_display": raw}
    tokens = re.findall(r"(\d[\d,]*(?:\.\d+)?)\s*([万亿KkMm]?)\s*(\+?)", str(raw))
    if not tokens:
        return {"status": "unverified_like_count", "eligible": False, "threshold_exclusive": threshold, "raw_likes_display": raw}
    values = [(float(number.replace(",", "")) * {"万": 10000, "亿": 100000000, "k": 1000, "m": 1000000}.get(unit.lower(), 1), bool(plus)) for number, unit, plus in tokens]
    passed = all(value > threshold or (value == threshold and plus) for value, plus in values)
    return {"status": "eligible" if passed else "at_or_below_threshold", "eligible": passed, "threshold_exclusive": threshold, "raw_likes_display": raw, "interpretation": "仅据已记录赞数显示筛选；不用播放量，多个页面赞数不作增速。"}


def apply_candidate_gate(data: dict) -> None:
    rule = data.get("engagement_candidate_gate")
    if not rule:
        return
    sources = data["sources"]
    for source in sources.values():
        source["current_like_gate"] = source_like_gate(source, rule)
    for cycle in data["cycles"]:
        qualifying = [sid for sid in cycle["source_ids"] if sources[sid]["current_like_gate"]["eligible"]]
        current_test = cycle["decision"].get("test") or {}
        selected = current_test.get("reference_source_id")
        selected_passes = sources.get(selected, {}).get("current_like_gate", {}).get("eligible") if selected else None
        user_rejected = current_test.get("user_approved") is False
        eligible = bool(qualifying) and selected_passes is not False and not user_rejected
        note = "参考赞数达门槛，但用户已否定本阶段包装。" if user_rejected and selected_passes else "该测试参考按新规不再候选，历史图与事实保留。" if selected_passes is False else "本组无已核达门槛内容来源，历史观察保留。" if not qualifying else "赞数硬门槛有合格来源；仍需内容适配与用户／市场判断。"
        historical_relay_group = cycle["cycle_id"] in CANDIDATES or cycle["decision"]["status"] in CANDIDATE_STATUSES
        if historical_relay_group and len(qualifying) < 2:
            eligible = False
            note = "本历史接续分组不足两个点赞达门槛的内容节点，不再列当前近期接续候选；历史来源保留。"
        if cycle.get("replication_status", {}).get("state") == "aborted_by_user":
            eligible = False
            note = "用户已终止本次复刻，不再续做；来源和失败历史保留，局部认可不等成片通过。"
        if cycle.get("celebrity_node_eligibility", {}).get("eligible") is False:
            eligible = False
            note = "依赖具体明星身份／粉丝事件的节点已按用户硬约束排除；仅留历史，不计有效标签或案例。"
        if cycle.get("regional_selection_eligibility", {}).get("eligible") is False:
            eligible = False
            regional = cycle["regional_selection_eligibility"]
            note = regional.get("note") or regional.get("basis") or "本次内容语境不合TT／INS日韩及中文区聚焦，停止扩展／适配，不推作者国籍。"
        cycle["current_candidate_gate"] = {"eligible": eligible, "scope": "仅点赞硬门槛与既有用户否决；日期、形式和审美仍独立筛选。", "qualifying_source_ids": qualifying, "selected_test_reference_source_id": selected, "selected_test_reference_passes_like_gate": selected_passes, "existing_test_user_rejected": user_rejected, "note": note}
        for test in cycle_frame_tests(cycle):
            gate = sources.get(test.get("reference_source_id"), {}).get("current_like_gate")
            if gate:
                test["reference_like_gate"] = dict(gate)
                test["eligible_for_future_tests_under_like_gate"] = gate["eligible"]
    rule["metadata_refreshed_through_cycle"] = data["cycles"][-1]["cycle_id"] if data["cycles"] else None


def like_gate_banner(data: dict) -> str:
    rule = data.get("engagement_candidate_gate") or {}
    if not rule:
        return ""
    thresholds = rule.get("strict_minimum_exclusive") or {}
    return (
        '<p class="boundary"><b>现行点赞硬门槛</b> '
        f'小红书严格 &gt;{thresholds.get("xiaohongshu", "未记")}；'
        f'INS严格 &gt;{thresholds.get("instagram", "未记")}；'
        f'TT严格 &gt;{thresholds.get("tiktok", "未记")}。'
        '等于、低于、无法核实均不进入直看收敛首帧测试；播放量不能替代。'
        'c150起降低门槛；此前各轮按当时旧规则执行的筛除保留。当前可用性元数据刷新不等重新浏览或测试，不改写历史。'
        '门槛合格不等用户或市场通过。</p>'
    )

# Reading groups reflect the existing recorded evidence, rather than a claim
# that any topic's growth rate has been measured.
CANDIDATES = {"c12", "c14", "c16"}
CANDIDATE_STATUSES = {"recent_adoption_candidate"}
REFERENCES = {"packaging_single_note", "expression_reference", "tested_needs_revision", "tested_unreviewed", "tested_user_approved_reference", "first_frame_user_approved_story_pending"}
STATUS = {
    "regional_context_stopped": "地区内容语境不合／止链",
    "cross_platform_same_work_revisit": "同作品跨平台复核／非独立案例",
    "excluded_celebrity_node_history": "明星身份节点排除／仅留失败历史",
    "tested_rejected_stopped": "用户否定适配／止链不修",
    "aborted_replication_user_ended": "用户中止复刻／成片未通过",
    "first_frame_user_approved_story_pending": "用户认可K01首帧／后续逻辑待定",
    "archived_single_note": "单篇／未成标签组",
    "hold": "暂存",
    "not_tested": "尚未测试",
    "tested_needs_revision": "已生成 · 待修",
    "excluded_pending_source": "来源待核",
    "packaging_single_note": "单篇包装参考",
    "expression_reference": "表达方式参考",
    "supply_side_node": "官方候选入口",
    "in_progress": "观察中",
    "broad_tag_stopped": "泛标签 · 止链",
    "product_promotion": "商品导流 · 跳过",
    "no_tag_stopped": "无具体标签 · 止链",
    "stopped_different_forms": "同词异形 · 止链",
    "chain_in_progress": "标签链接续中",
    "candidate_word_collection": "候选词入口",
    "tested_unreviewed": "已测试 · 用户未评",
    "generation_pending": "首帧生成中",
    "out_of_window_stopped": "超期 · 止链",
    "tested_user_approved_reference": "参考复刻 · 用户认可",
    "own_ip_series": "自有IP系列 · 分类保留",
    "old_audio_reused": "旧原声近期复用",
    "recent_recipe_relay_observed": "近期料理组合接续",
    "brand_sensor_screen": "品牌发现入口核对",
    "quick_scan_stopped": "快扫止链",
    "recent_adoption_candidate": "近期共同形式候选",
    "platform_activity_branch": "平台活动支线",
    "interaction_bait_suspected": "疑似互动诱导 · 未测试",
    "own_brand_activity": "自有品牌活动 · 止链",
    "stable_character_series": "稳定角色栏目 · 跟进未证",
    "stable_creator_module": "同造型换音频 · 主升未证",
    "old_template_repackaged": "旧模板近期角色包装",
    "tool_performance_reference": "工具表演参考 · 未选单点",
    "brand_personality_single": "单篇品牌人格表达",
    "aesthetic_and_own_series": "常设审美／作者自有系列",
    "brand_parallel_formats": "品牌人物梗／自有连载并行",
}

PLATFORM_DOMAINS = {
    "xiaohongshu": ("xiaohongshu.com", "rednote.com"),
    "instagram": ("instagram.com",),
    "tiktok": ("tiktok.com",),
}
PLATFORM_LABELS = {"xiaohongshu": "小红书", "instagram": "Instagram", "tiktok": "TikTok"}
PLATFORM_ALIASES = {
    "xhs": "xiaohongshu", "rednote": "xiaohongshu", "小红书": "xiaohongshu",
    "ins": "instagram", "ig": "instagram", "tt": "tiktok",
}


def esc(value: object | None) -> str:
    return html.escape("" if value is None else str(value), quote=True)


def cycle_frame_tests(cycle: dict) -> list[dict]:
    decision = cycle["decision"]
    tests = list(decision.get("previous_tests") or [])
    if decision.get("test"):
        tests.append(decision["test"])
    return tests


def source_platform(source: dict) -> str | None:
    raw = str(source.get("platform") or "").lower()
    declared = PLATFORM_ALIASES.get(raw, raw if raw in PLATFORM_LABELS else None)
    inferred = None
    url = source.get("url")
    if url:
        parsed = urlparse(url)
        host = (parsed.hostname or "").lower()
        for platform, domains in PLATFORM_DOMAINS.items():
            if any(host == domain or host.endswith("." + domain) for domain in domains):
                inferred = platform
                break
        if parsed.scheme != "https" or inferred is None:
            raise ValueError(f"Unexpected source URL: {url}")
        if declared and inferred != declared:
            raise ValueError(f"Source platform disagrees with URL: {url}")
    return declared or inferred


def platform_label(source: dict) -> str:
    return PLATFORM_LABELS.get(source_platform(source), "平台待核")


def source_link(source: dict, short: bool = False) -> str:
    title = source.get("title") or "作品标题未记录"
    author = source.get("author")
    label = title if short else f"{author or '作者待核'} · {title}"
    url = source.get("url")
    platform = f'<span class="source-platform">{esc(platform_label(source))}</span> '
    if url:
        return platform + f'<a href="{esc(url)}" target="_blank" rel="noopener noreferrer">{esc(label)}<span aria-hidden="true"> ↗</span></a>'
    return platform + f'<span>{esc(label)}</span> <span class="badge neutral">链接待核</span>'


def render_retrospective_pages(data: dict) -> str:
    """Render explicitly requested local Markdown notes; no source facts change."""
    navigation = []

    def inline(raw: str) -> str:
        def text_part(value: str) -> str:
            value = html.escape(value)
            value = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", value)
            return re.sub(r"`([^`]+)`", r"<code>\1</code>", value)
        result, cursor = [], 0
        for match in re.finditer(r"\[([^\]]+)\]\(([^)]+)\)", raw):
            result.append(text_part(raw[cursor:match.start()]))
            parsed = urlparse(match.group(2))
            if parsed.scheme != "https":
                raise ValueError("Retrospective external links must use HTTPS")
            result.append(f'<a href="{esc(match.group(2))}" target="_blank" rel="noopener noreferrer">{esc(match.group(1))}</a>')
            cursor = match.end()
        result.append(text_part(raw[cursor:]))
        return "".join(result)

    for note in data.get("alignment_retrospectives") or []:
        markdown_path = (BASE / note["markdown_path"]).resolve()
        output_path = (BASE / note["html_path"]).resolve()
        if not markdown_path.is_relative_to(BASE) or not output_path.is_relative_to(BASE) or not markdown_path.is_file():
            raise ValueError("Missing or out-of-bounds retrospective")
        blocks, paragraph, list_open = [], [], False
        def flush_paragraph() -> None:
            if paragraph:
                blocks.append("<p>" + inline(" ".join(paragraph)) + "</p>")
                paragraph.clear()
        for line in markdown_path.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                flush_paragraph()
                if list_open:
                    blocks.append("</ul>")
                    list_open = False
            elif line.startswith("#"):
                flush_paragraph()
                if list_open:
                    blocks.append("</ul>")
                    list_open = False
                level = min(len(line) - len(line.lstrip("#")), 3)
                blocks.append(f'<h{level}>{inline(line[level:].strip())}</h{level}>')
            elif line.startswith("- "):
                flush_paragraph()
                if not list_open:
                    blocks.append("<ul>")
                    list_open = True
                blocks.append("<li>" + inline(line[2:]) + "</li>")
            else:
                if list_open:
                    blocks.append("</ul>")
                    list_open = False
                paragraph.append(line)
        flush_paragraph()
        if list_open:
            blocks.append("</ul>")
        page = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(note["title"]) + '</title><style>body{margin:0;background:#f5f7f6;color:#202a31;font:16px/1.85 "Segoe UI","Microsoft YaHei",sans-serif}main{max-width:940px;margin:30px auto;padding:30px 36px 42px;background:white;border:1px solid #dfe5e7;border-radius:12px}h1{font-size:30px;line-height:1.35;margin:10px 0 24px}h2{font-size:21px;margin-top:30px;color:#2d6653}p,li{overflow-wrap:anywhere}a{color:#2d6653}code{font-size:.9em;background:#eef2f0;padding:1px 4px;border-radius:3px}strong{font-weight:650}nav,footer{font-size:13px;color:#657078}footer{border-top:1px solid #dfe5e7;padding-top:18px;margin-top:30px}@media(max-width:600px){main{margin:0;padding:24px 18px;border:0;border-radius:0}h1{font-size:26px}}</style></head><body><main><nav><a href="continuation-index.html#c138">返回历史台账</a> · 个案复盘，非成功示例</nav>' + "".join(blocks) + '<footer>本页不嵌入失败截图作范例；原始生成与用户反馈仍按历史台账保留。</footer></main></body></html>'
        output_path.write_text(page, encoding="utf-8")
        md_url = quote(markdown_path.relative_to(BASE).as_posix(), safe="/")
        html_url = quote(output_path.relative_to(BASE).as_posix(), safe="/")
        remote = note.get("remote_verification") or {}
        remote_link = f' · <a href="{esc(remote["display_url"])}" target="_blank" rel="noopener noreferrer">私仓同文（已回读校验）</a>' if remote.get("content_exact_match") and remote.get("display_url") else ""
        navigation.append(f'<p class="boundary"><b>独立复盘</b> {esc(note["title"])}：<a href="{html_url}" target="_blank">可看页面</a> · <a href="{md_url}" target="_blank">Markdown</a>{remote_link}（已中止复刻，非成功成品）。</p>')
    return "".join(navigation)


def source_details(cycle: dict, sources: dict) -> str:
    rows = []
    for sid in cycle["source_ids"]:
        source = dict(sources[sid])
        snapshots = [item for item in source.get("observation_snapshots", []) if item.get("cycle_id") == cycle["cycle_id"]]
        if snapshots:
            snapshot = snapshots[-1]
            for key in ("counts_display", "page_time_display", "followers_display", "posts_display", "account_likes_display", "account_likes_and_saves_display", "profile_counts_display"):
                if key in snapshot:
                    source[key] = snapshot[key]
        if source.get("source_kind") == "search_results" and source.get("visible_cards"):
            filters = source.get("ui_filters") or {}
            filter_text = " · ".join(str(value) for value in filters.values())
            card_rows = []
            for card in source["visible_cards"]:
                title = f' · {esc(card["title_label"])}' if card.get("title_label") else ""
                followup = card.get("later_deep_opened_cycle")
                later = f' · <a href="#{esc(followup)}">后续深开另记 {esc(followup)}</a>' if followup else ""
                card_rows.append(
                    f'<li>{esc(card.get("author"))}{title} · 卡赞 {esc(card.get("likes_display"))} · '
                    f'{esc(card.get("page_time_display"))} · <code>{esc(card.get("native_id"))}</code>{later}</li>'
                )
            rows.append(
                '<li class="source-row">'
                f'<div class="source-title">{source_link(source)}</div>'
                f'<p class="small">原生筛选：{esc(filter_text)}。卡片快照不等正文直看或趋势榜。</p>'
                '<details><summary>已记录结果卡（初筛时未逐条打开）</summary><ul class="small">'
                + "".join(card_rows)
                + f'</ul><p class="small">{esc(source.get("filter_verification_as_reported"))}</p></details></li>'
            )
            continue
        if source.get("source_kind") == "profile":
            profile_counts = source.get("profile_counts_display") or {}
            followers = source.get("followers_display") or profile_counts.get("followers")
            meta = "账号主页" + (f" · {followers}粉（页面）" if followers else "")
            posts = source.get("posts_display") or profile_counts.get("posts")
            if posts:
                meta += f" · {posts}帖（页面）"
            account_likes = source.get("account_likes_display") or profile_counts.get("total_likes")
            if account_likes:
                meta += f" · 账号赞 {account_likes}"
            combined = source.get("account_likes_and_saves_display")
            if combined:
                meta += f" · 获赞藏 {combined}"
            if source.get("verified_badge_display"):
                meta += f" · {source['verified_badge_display']}"
            if snapshots:
                meta += " · 本轮回访快照，原读数另存"
            rows.append(
                '<li class="source-row">'
                f'<div class="source-title">{source_link(source)}</div>'
                f'<div class="source-meta"><span>{esc(meta)}</span></div>'
                '</li>'
            )
            continue
        if source.get("source_kind") == "audio_node":
            reels = source.get("visible_reels_display") or source.get("reel_count_display")
            videos = source.get("video_count_display")
            meta = f"音频节点 · 累计 {videos} 个视频（非近期增量）" if videos is not None else f"音频节点 · 可见 {reels} 个 Reel" if reels is not None else "音频节点 · 规模未记"
            reel_views = source.get("visible_reel_views_display") or source.get("current_source_reel_views_display")
            if reel_views:
                meta += f" · 本条观看 {reel_views}（非赞）"
            if source.get("returned_card_detail_audio_mismatch"):
                meta += " · 卡详情音频不同，非已核精确簇"
            if source.get("music_core_title"):
                meta += f" · 同曲核心《{source['music_core_title']}》（音源版本分开计，非第二首）"
            rows.append(
                '<li class="source-row">'
                f'<div class="source-title">{source_link(source)}</div>'
                f'<div class="source-meta"><span>{esc(meta)}</span></div></li>'
            )
            continue
        date = source.get("page_time_display") or "时间待核"
        if source.get("caption_edit_time_display"):
            date = f"发布 {date} · caption编辑 {source['caption_edit_time_display']}"
        elif source.get("is_edited") and "编辑" not in date:
            date = "编辑于 " + date
        if snapshots:
            date += " · 本轮回访快照，原读数另存"
        if source.get("absolute_date_display"):
            date += f" · 绝对日期 {source['absolute_date_display']}"
        counts = source.get("counts_display") or {}
        availability = source.get("counts_availability") or {}
        counters = " · ".join(
            f'{name} {esc(counts.get(key)) if counts.get(key) is not None else "未公开" if availability.get(key) == "not_public" else "加载／不可用" if availability.get(key) == "loading_or_unavailable" else "未记"}'
            for key, name in [("likes", "赞"), ("saves", "藏"), ("comments", "评")]
        )
        duration_html = f'<span>片长 {esc(source["duration_display"])}</span>' if source.get("duration_display") else ""
        playback_html = '<span>本次播放未恢复</span>' if source.get("successful_playback") is False else ""
        search_counts = source.get("search_counts_display") or {}
        search_count_text = " · ".join(f'{name} {esc(search_counts[key])}' for key, name in [("likes", "赞"), ("saves", "藏"), ("comments", "评")] if search_counts.get(key) is not None)
        search_count_html = f'<p class="small">搜索卡快照：{search_count_text}；与详情分开，不作增速。</p>' if search_count_text else ""
        earliest = source.get("earliest_comment_time_recorded")
        chronology = f'<span>已有评论：{esc(earliest)}</span>' if earliest else ""
        views = source.get("views_display")
        views_html = f'<span>观看 {esc(views)}</span>' if views is not None else ""
        unclassified = source.get("unclassified_counter_display")
        unclassified_html = f'<span>未定指标 {esc(unclassified)}</span>' if unclassified else ""
        fb = source.get("facebook_comments_notice_display")
        fb_html = f'<span>Facebook评论提示 {esc(fb)}（不合并）</span>' if fb is not None else ""
        collaboration = (
            '<p class="boundary">同品牌地区账号合发：仅计 1 个品牌样本。</p>'
            if source.get("independent_brand_count") == 1 else ""
        )
        partial = '<span>仅搜索卡片，未核原帖</span>' if source.get("source_kind") == "search_card" else '<span>仅主页卡片，未核原帖详情</span>' if source.get("source_kind") == "profile_card" else '<span>仅结果页卡片，未开正文</span>' if source.get("source_kind") == "search_results" else ""
        if source.get("observation_scope") == "date_and_counters_only":
            partial = '<span>仅核日期／计数，未看完整内容</span>'
        elif source.get("observation_scope") == "date_caption_labels_only":
            partial = '<span>仅核日期／caption与标签，未验原始工程</span>'
        elif source.get("observation_scope") == "product_promotion_quick_screen":
            partial = '<span>仅商品推广快扫，未展开正文／评论</span>'
        ai_label_html = '<span>可见AI素材标记（工具未核）</span>' if source.get("ai_label_visible") is True or source.get("ai_material_label_visible") is True or source.get("AI_label_as_observed") is True else ""
        shares = source.get("shares_display") if source.get("shares_display") is not None else counts.get("shares")
        shares_html = f'<span>分享 {esc(shares)}</span>' if shares is not None else ""
        incentive = source.get("engagement_motivation_note")
        motivation = f'<p class="boundary"><b>互动提示</b> {esc(incentive)}</p>' if incentive else ""
        gate = source.get("current_like_gate") or {}
        gate_html = '<p class="boundary"><b>新规不再候选</b> 点赞未达严格门槛或未核实；历史事实保留。</p>' if gate.get("status") in {"at_or_below_threshold", "unverified_like_count"} else ""
        rows.append(
            '<li class="source-row">'
            f'<div class="source-title">{source_link(source)}</div>'
            f'<div class="source-meta"><span>{esc(date)}</span><span>{counters}</span>{duration_html}{playback_html}{views_html}{unclassified_html}{shares_html}{fb_html}{chronology}{partial}{ai_label_html}</div>'
            f'{search_count_html}{motivation}{collaboration}{gate_html}'
            '</li>'
        )
    boundary = cycle.get("evidence_boundaries") or []
    limits = "；".join(boundary)
    research_note = cycle.get("production_research_note") or {}
    research_html = ""
    if research_note:
        doc_links = []
        for doc in research_note.get("documents") or []:
            parsed = urlparse(doc.get("url") or "")
            if parsed.scheme != "https" or parsed.hostname not in {"higgsfield.ai", "www.higgsfield.ai"}:
                raise ValueError(f"Unexpected production-note URL: {doc.get('url')}")
            doc_links.append(f'<a href="{esc(doc["url"])}" target="_blank" rel="noopener noreferrer">{esc(doc.get("title") or "官方文档")} ↗</a>')
        research_html = (
            '<details class="source-details"><summary>制作研究旁注 · 未证明本例调用</summary>'
            f'<p class="small">{esc(research_note.get("community_claim"))}</p>'
            f'<p class="small">{esc(research_note.get("official_claims"))}</p>'
            f'<p class="small">{" · ".join(doc_links)}</p>'
            f'<p class="boundary">{esc(research_note.get("boundary"))}</p></details>'
        )
    science = cycle.get("scientific_context") or {}
    science_html = ""
    if science:
        papers = []
        for paper in science.get("papers") or []:
            parsed = urlparse(paper.get("url") or "")
            if parsed.scheme != "https" or parsed.hostname not in {"www.nature.com", "nature.com", "www.science.org", "science.org"}:
                raise ValueError(f"Unexpected scientific-context URL: {paper.get('url')}")
            papers.append(f'<li><a href="{esc(paper["url"])}" target="_blank" rel="noopener noreferrer">{esc(paper.get("label"))} ↗</a>：{esc(paper.get("read_scope_note"))}</li>')
        science_html = '<details class="source-details"><summary>本轮科学边界 · 非新增社媒案例</summary><ul class="small">' + "".join(papers) + '</ul><p class="boundary">' + esc(science.get("boundary")) + '</p></details>'
    return (
        f'<details class="source-details"><summary>来源明细 <span>{len(rows)} 条</span></summary>'
        f'<ul class="sources">{"".join(rows)}</ul>'
        + (f'<p class="boundary"><b>记录边界</b> {esc(limits)}</p>' if limits else "")
        + research_html
        + science_html
        + '</details>'
    )


def make_video_test(cycle: dict) -> tuple[str, Path | None]:
    video = cycle["video_test"]
    result = video.get("result") or {}
    config = video.get("config") or {}
    credits = video.get("credits") or {}
    title = video.get("title") or (cycle["decision"].get("test") or {}).get("title") or cycle["tag_or_topic"][0]
    states = {
        "not_submitted": "准备中 · 尚未提交", "submitted": "已提交", "queued": "排队中",
        "generating": "生成中", "completed": "已完成", "failed": "失败",
        "blocked_upload": "上传受阻 · 未提交", "not_attempted": "尚未尝试",
    }
    status = states.get(video.get("status"), "状态未记录")
    media, path = "", None
    if result.get("generated") and result.get("asset_path"):
        path = (BASE / result["asset_path"]).resolve()
        if not path.is_relative_to(BASE) or not path.is_file():
            raise ValueError(f"Missing or out-of-bounds video: {result['asset_path']}")
        src = quote(Path(result["asset_path"]).as_posix(), safe="/")
        media = f'<video controls preload="metadata" src="{src}"></video>'
    task = video.get("task_url")
    if task:
        parsed = urlparse(task)
        if parsed.scheme != "https" or parsed.hostname != "jimeng.jianying.com":
            raise ValueError(f"Unexpected task URL: {task}")
        task_html = f'<a href="{esc(task)}" target="_blank" rel="noopener noreferrer">即梦任务 ↗</a>'
    else:
        task_html = "任务链接：未公开" if video.get("task_url_visibility") == "not_public" else "任务链接：未记录"
    duration = config.get("duration_seconds")
    settings = " · ".join([
        str(config.get("model") or "模型未记"),
        f"{duration}秒" if duration is not None else "时长未记",
        str(config.get("resolution") or "分辨率未记"),
        str(config.get("aspect_ratio") or "画幅未记"),
    ])
    def credit_value(key: str) -> str:
        value = credits.get(key)
        if value is not None:
            return esc(value)
        if credits.get(key + "_visibility") == "not_public" or credits.get("availability") == "not_public":
            return "未公开"
        return "未记录"
    credit_text = " · ".join(
        f"{name} {credit_value(key)}"
        for key, name in [("before", "生成前"), ("after", "生成后"), ("spent", "消耗")]
    )
    quote_cost = credits.get("quoted_cost")
    quote_html = f'<p class="small">页面报价：{esc(quote_cost)} 积分（不等于实际扣分）</p>' if quote_cost is not None else ""
    fresh_at = credits.get("before_observed_at_approx")
    fresh_html = (
        f'<p class="small">提交前页面新查询：约 {esc(fresh_at)}（非生成后余额；约时记录）</p>'
        if fresh_at and credits.get("availability") == "fresh_pre_submission_balance_read_then_connection_closed" else ""
    )
    balance = credits.get("last_known_balance")
    balance_at = credits.get("last_known_balance_observed_at_approx") or "时间未记录"
    balance_html = (
        f'<p class="small">该循环截至约 {esc(balance_at)} 的最后已知余额：{esc(balance)}（该循环未复查）</p>'
        if balance is not None else ""
    )
    cover = video.get("cover_preparation") or {}
    cover_html = '<p class="small">双人封面：已调用、待实际输出</p>' if cover.get("status") == "generation_started_result_pending" else '<p class="small">双人封面：已实际生成</p>' if cover.get("generated") else ""
    prompt_html = ""
    if video.get("prompt_path"):
        prompt_path = (BASE / video["prompt_path"]).resolve()
        if not prompt_path.is_relative_to(BASE) or not prompt_path.is_file():
            raise ValueError(f"Missing or out-of-bounds video prompt: {video['prompt_path']}")
        prompt_src = quote(Path(video["prompt_path"]).as_posix(), safe="/")
        version = video.get("prompt_version") or ""
        prompt_html = f'<p class="small"><a href="{prompt_src}" target="_blank">SD2.5 精确动作草稿 {esc(version)} ↗</a>（不计实际提交）</p>'
        if video.get("prompt_revision_note"):
            prompt_html += f'<p class="boundary">{esc(video["prompt_revision_note"])}</p>'
    prior_prompts = []
    for prior in video.get("previous_prompts") or []:
        rel = prior.get("prompt_path")
        if not rel:
            continue
        prior_path = (BASE / rel).resolve()
        if not prior_path.is_relative_to(BASE) or not prior_path.is_file():
            raise ValueError(f"Missing or out-of-bounds previous video prompt: {rel}")
        prior_src = quote(Path(rel).as_posix(), safe="/")
        prior_prompts.append(f'<li><a href="{prior_src}" target="_blank">动作草稿 {esc(prior.get("prompt_version") or "旧版")} ↗</a></li>')
    if prior_prompts:
        prompt_html += f'<details class="source-details"><summary>此前草稿 · {len(prior_prompts)} 份</summary><ul class="small">{"".join(prior_prompts)}</ul></details>'
    return (
        '<article class="card video-card">'
        f'<div class="card-top"><span class="badge neutral">{esc(status)}</span>'
        f'<a href="#{esc(cycle["cycle_id"])}">来源与首帧 ↓</a></div>'
        f'<h3>{esc(title)}</h3>{media}'
        f'<p class="small">{esc(settings)}</p><p class="small">积分：{credit_text}</p>'
        f'{quote_html}{fresh_html}{balance_html}{cover_html}{prompt_html}'
        f'<p class="small">{task_html}</p>'
        f'<p class="boundary">{esc(video.get("evidence_note") or "结果与用户反馈待记录。")}</p>'
        '</article>', path,
    )


def emotion_text(cycle: dict) -> str:
    emotion = cycle.get("comment_emotion_point")
    if not emotion:
        return "未记录到可归纳的评论击中点。"
    if isinstance(emotion, dict):
        observed = emotion.get("observed")
        inferred = emotion.get("interpretation", emotion.get("hypothesis"))
        if not observed and not inferred:
            return "未记录到可归纳的评论击中点。"
        result = esc(observed) if observed else ""
        if inferred:
            result += f'<span class="interpretation">解读：{esc(inferred)}</span>'
        return result
    if isinstance(emotion, list):
        return "；".join(esc(item.get("text", "")) for item in emotion if isinstance(item, dict))
    return esc(emotion)


def make_card(cycle: dict, sources: dict, bucket: str) -> str:
    topics = cycle.get("tag_or_topic") or ["标签待核"]
    primary = topics[0]
    other = " · ".join(topics[1:])
    decision = cycle["decision"]
    test = decision.get("test")
    generated = bool(test and test.get("generated"))
    production = f'已生成 · {test.get("display_state", "待修")}' if generated else "未生成首帧"
    if generated and test.get("display_state") == "已测试":
        production = "已生成 · 用户未评价" if test.get("user_approved") is None else "已生成 · 已测试"
    label = "近期接续候选" if bucket == "candidate" else STATUS.get(decision["status"], "暂存")
    if generated and bucket == "reference":
        label = "参考复刻 · 用户认可" if test.get("stage") == "reference_recreation" and test.get("user_approved") else "已完成首帧测试"
        if test.get("stage") == "character_scene_adaptation":
            label = "角色＋场景适配 · 用户未评"
        elif test.get("stage") == "packaging_adaptation_attempt":
            label = "吊牌适配尝试 · 用户未评"
        if test.get("assistant_local_test_passed") is False:
            label = "局部试验未通过 · 助手判断"
        if test.get("user_approved") is False:
            label = "用户明确否定吊牌感" if (test.get("user_feedback") or {}).get("packaging_approval") is False else "用户未通过本阶段"
        elif test.get("user_approved") is True and test.get("approval_scope") == "fixed_K01_first_frame_only":
            label = "用户认可K01首帧／非成片通过"
    refs = [sources[sid] for sid in cycle["source_ids"]]
    search_text = " ".join(
        [str(t) for t in topics]
        + [str(s.get("author") or "") + " " + str(s.get("title") or "") for s in refs]
        + [platform_label(s) for s in refs]
    )
    comparison = cycle.get("comparison_summary") or {}
    comparison_rows = "".join(
        f'<div><dt>{esc(label)}</dt><dd>{esc(comparison[key])}</dd></div>'
        for key, label in [("shared", "共同保留"), ("changed", "各自改写"), ("audience_response", "观众回应")]
        if comparison.get(key)
    )
    comparison_html = f'<dl class="comparison">{comparison_rows}</dl>' if comparison_rows else ""
    followup = cycle.get("followup_cycle_id")
    followup_html = (
        f'<p class="small"><a href="#{esc(followup)}">后续补充核对</a>：{esc(cycle.get("followup_note"))}</p>'
        if followup else ""
    )
    gate_note = (cycle.get("current_candidate_gate") or {}).get("note")
    gate_html = f'<p class="boundary"><b>当前硬筛</b> {esc(gate_note)}</p>' if gate_note else ""
    historical_rule = cycle.get("selection_rule_at_observation") or {}
    historical_thresholds = historical_rule.get("strict_minimum_exclusive") or {}
    if historical_thresholds:
        gate_html += (
            '<p class="small"><b>本轮当时执行门槛</b> '
            f'小红书／INS &gt;{esc(historical_thresholds.get("instagram"))}；'
            f'TT &gt;{esc(historical_thresholds.get("tiktok"))}。'
            f'{esc(historical_rule.get("boundary"))}</p>'
        )
    design = cycle.get("latest_design_candidate") or {}
    design_label = "当前设计方向（已同意测试，成品未通过）" if design.get("user_approved_for_test_direction") else "当前设计候选（未通过）"
    design_html = f'<p class="small"><b>{design_label}</b> {esc(design.get("summary"))} {esc(design.get("status_note"))}</p>' if design else ""
    if bucket == "archive":
        chain_label = cycle.get("chain_label")
        display_title = f"{chain_label} · {primary}" if chain_label else primary
        chain = cycle.get("entry_chain") if chain_label else None
        public_nodes = (
            f'<p class="small"><b>公开节点</b> {esc(" → ".join(chain))}</p>'
            if chain else ""
        )
        return (
            f'<details class="archive-card searchable" id="{esc(cycle["cycle_id"])}" data-search="{esc(search_text)}">'
            f'<summary><span class="archive-topic">{esc(display_title)}</span>'
            f'<span class="badge neutral">{esc(label)}</span></summary>'
            f'{public_nodes}'
            f'<p class="archive-reason">{esc(decision["reason"])}</p>'
            f'{followup_html}{gate_html}{design_html}'
            f'<p class="small">{esc(cycle.get("specific_common_form") or "共同形式未确认。")}</p>'
            f'<p class="small"><b>评论线索</b> {emotion_text(cycle)}</p>'
            f'{comparison_html}'
            f'{source_details(cycle, sources)}</details>'
        )
    form = cycle.get("specific_common_form") or "共同形式尚未确认。"
    support = cycle.get("recent_different_author_evidence")
    if isinstance(support, dict):
        support = support.get("note") or "近期参与情况待核。"
    support = support or "近期参与情况待核。"
    quick_links = "".join(f'<li>{source_link(s, short=True)}</li>' for s in refs[:3])
    return (
        f'<article class="card searchable" id="{esc(cycle["cycle_id"])}" data-search="{esc(search_text)}">'
        f'<div class="card-top"><span class="badge {bucket}">{esc(label)}</span>'
        f'<span class="production">{esc(production)}</span></div>'
        f'<h3>{esc(primary)}</h3>'
        + (f'<p class="other-tags">{esc(other)}</p>' if other else "")
        + f'<dl><div><dt>具体形式</dt><dd>{esc(form)}</dd></div>'
        f'<div><dt>评论击中点</dt><dd>{emotion_text(cycle)}</dd></div></dl>'
        f'{comparison_html}'
        f'<p class="support">{esc(support)}</p>'
        f'<ul class="quick-links">{quick_links}</ul>'
        f'<p class="decision"><b>当前处理</b> {esc(decision["reason"])}</p>'
        f'{followup_html}{gate_html}{design_html}'
        f'{source_details(cycle, sources)}</article>'
    )


def make_test(cycle: dict, sources: dict, test: dict | None = None) -> tuple[str, Path]:
    test = test or cycle["decision"]["test"]
    rel = test["asset_path"]
    image_path = (BASE / rel).resolve()
    if not image_path.is_relative_to(BASE) or not image_path.is_file():
        raise ValueError(f"Missing or out-of-bounds keyframe: {rel}")
    approval = test.get("user_approved")
    approval_label = "用户已认可" if approval is True else "用户未评价" if approval is None else "用户未通过"
    if approval is True and test.get("approval_scope") == "fixed_K01_first_frame_only":
        approval_label = "用户认可K01首帧（仅此）"
    if approval is True and test.get("stage") == "reference_recreation":
        approval_label = "用户认可参考复刻"
    src = quote(Path(rel).as_posix(), safe="/")
    assessment = test.get("self_assessment") or cycle["decision"]["reason"]
    title = test.get("title") or "在在与榴莲 v1"
    state = test.get("display_state", "待修")
    note = test.get("comparison_note") or "本图是基于可见场景的创意适配，原记录未称其为原视频动作复刻。"
    reference = sources.get(test.get("reference_source_id"))
    reference_link = (
        f'<a href="{esc(reference["url"])}" target="_blank" rel="noopener noreferrer">{esc(platform_label(reference))}参考原帖 ↗</a>'
        if reference and reference.get("url") else ""
    )
    prompt_link = ""
    if test.get("prompt_path"):
        prompt_path = (BASE / test["prompt_path"]).resolve()
        if not prompt_path.is_relative_to(BASE) or not prompt_path.is_file():
            raise ValueError(f"Missing or out-of-bounds prompt: {test['prompt_path']}")
        prompt_src = quote(Path(test["prompt_path"]).as_posix(), safe="/")
        prompt_link = f'<a href="{prompt_src}" target="_blank">精确 prompt ↗</a>'
    elif test.get("generation_prompt_status") == "root_to_save":
        prompt_link = '<span class="small">精确生图 prompt 待补存</span>'
    roles = test.get("prompt_asset_roles") or []
    material_label = {"storyboard_triptych": "无字三帧动作样张", "comparison_sheet": "静帧对照样张"}.get(test.get("asset_kind"), "首帧测试")
    stage_html = (
        '<p class="small"><b>阶段：K01首帧已由用户认可并固定</b> · 后续四帧与七秒结果另记，非全视频或市场通过。</p>'
        if test.get("stage") == "fixed_K01_user_approved" else
        '<p class="small"><b>局部试验：助手未通过</b> · 不等同用户评价或整体制作能力结论。</p>'
        if test.get("assistant_local_test_passed") is False else
        '<p class="small"><b>阶段：参考复刻</b> · 独立吊牌升级尚未进行。</p>'
        if test.get("stage") == "reference_recreation" and not test.get("packaging_upgrade_completed") else
        '<p class="small"><b>阶段：角色＋场景适配</b> · 未宣布独立吊牌达标。</p>'
        if test.get("stage") == "character_scene_adaptation" else
        '<p class="small"><b>阶段：吊牌适配尝试</b> · 已出图，尚未判定达标。</p>'
        if test.get("stage") == "packaging_adaptation_attempt" else
        '<p class="small"><b>阶段：参考构建</b> · 新增人物／场景细节属于设计，非原帖事实。</p>'
        if test.get("stage") == "reference_adaptation" else
        '<p class="small"><b>阶段：女主表情参考复刻</b> · 本版不含猫，后续适配单独记。</p>'
        if test.get("stage") == "human_reference_recreation" else
        '<p class="small"><b>阶段：纯视觉参考</b> · 本版没有人物或猫，角色适配另记。</p>'
        if test.get("stage") == "source_visual_recreation" else ""
    )
    feedback = test.get("user_feedback") or {}
    if test.get("asset_kind") == "storyboard_triptych":
        stage_html = '<p class="small"><b>一张三格动作样张</b> · 按1张生成图计，不是三张独立首帧或成片。</p>' + stage_html
    elif test.get("asset_kind") == "comparison_sheet":
        stage_html = '<p class="small"><b>一张多格静帧对照</b> · 按1张生成图计，不是多次独立输出或动态验证。</p>' + stage_html
    feedback_html = f'<p class="small">用户反馈：{esc(feedback.get("verbatim"))}（仅此阶段，非市场验证）</p>' if feedback.get("verbatim") else f'<p class="small">用户反馈要点：{esc(feedback.get("reported_summary"))}（root转述，非补造逐字引语）</p>' if feedback.get("reported_summary") else ""
    reference_gate = test.get("reference_like_gate") or {}
    if reference_gate.get("eligible") is False:
        feedback_html += '<p class="boundary"><b>按新规不再候选</b> 参考赞数低于／等于门槛或未核实；本图仅保留历史测试。</p>'
    closure = test.get("iteration_closure") or cycle.get("iteration_closure") or {}
    closure_html = ""
    if closure:
        closure_text = str(closure.get("scope") or "参考 → 首帧 → prompt 已齐备；视频未提交。") if closure.get("complete") else str(closure.get("pending") or "闭环仍有待补项。")
        closure_html = f'<p class="boundary"><b>理解检验闭环</b> {esc(closure_text)}</p>'
    role_details = (
        '<details class="source-details"><summary>参考素材角色</summary><ul class="small">'
        + "".join(f'<li>{esc(r.get("slot"))}：{esc(r.get("role"))}</li>' for r in roles)
        + '</ul></details>'
    ) if roles else ""
    audit = test.get("independent_cover_pattern_audit") or {}
    audit_html = (
        '<details class="source-details"><summary>独立审图观点（非用户判定）</summary><ul class="small">'
        + "".join(f'<li>{esc(item)}</li>' for item in audit.get("observations_as_reviewed", []))
        + f'</ul><p class="small">{esc(audit.get("local_next_attempt_suggestion"))}（局部建议，不新增硬框架）</p></details>'
    ) if audit else ""
    return (
        '<article class="test-card">'
        f'<a class="test-image-link" href="{src}" target="_blank"><img src="{src}" alt="{esc(title)}{material_label}" loading="eager"></a>'
        f'<div class="test-copy"><div class="card-top"><span class="badge generated">实际生成 · {esc(cycle["tag_or_topic"][0])}</span>'
        f'<span class="production">{esc(approval_label)}</span></div>'
        f'<h3>{esc(title)}</h3>'
        f'<p class="small">{esc(cycle.get("chain_label") or "此前续记")}</p>'
        f'<p class="test-state">{esc(state)}</p>'
        f'{stage_html}{feedback_html}{closure_html}'
        f'<p>{esc(assessment)}</p>'
        f'<p class="small">{esc(note)}</p>'
        f'<div class="test-links"><a href="{src}" target="_blank">打开原图 ↗</a>'
        f'{reference_link}{prompt_link}<a href="#{esc(cycle["cycle_id"])}">查看该轮记录与来源 ↓</a></div>'
        f'{role_details}{audit_html}'
        '</div></article>',
        image_path,
    )


TEMPLATE = r'''<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>本轮标签链循环观察</title>
<style>
:root{--ink:#202a31;--muted:#657078;--line:#dfe5e7;--bg:#f5f7f6;--white:#fff;--green:#2d6653;--blue:#385f83;--amber:#936519}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:24px}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif}a{color:var(--blue);text-decoration:none}a:hover{text-decoration:underline}button,input{font:inherit}button,summary{cursor:pointer}main{max-width:1160px;margin:auto;padding:46px 28px 64px}.eyebrow{font-size:12px;letter-spacing:.1em;color:var(--muted);margin:0 0 8px}h1{font-size:31px;letter-spacing:-.03em;margin:0 0 10px;font-weight:700}h2{font-size:22px;line-height:1.35;margin:0}h3{font-size:20px;line-height:1.45;margin:14px 0 8px}.intro{max-width:850px;margin:0;color:var(--muted)}.facts{display:flex;gap:8px;flex-wrap:wrap;margin:20px 0 18px}.fact{background:#eaf0ed;border-radius:6px;padding:4px 10px;color:#40584d;font-size:13px}.nav{display:flex;gap:21px;flex-wrap:wrap;margin:26px 0 24px;padding-bottom:15px;border-bottom:1px solid var(--line)}.nav a{color:var(--ink);font-size:14px}.nav span{margin-left:5px;color:var(--muted);font-size:12px}.toolbar{display:flex;align-items:center;gap:14px;justify-content:space-between;margin-bottom:32px}.toolbar input{width:min(100%,450px);border:1px solid #cbd5d6;border-radius:8px;background:var(--white);padding:10px 13px;color:var(--ink)}.toolbar button{border:0;background:transparent;color:var(--blue);font-size:13px;padding:6px 0;white-space:nowrap}.section{margin-top:44px}.section-head{display:flex;gap:12px;align-items:baseline;margin-bottom:8px}.section-head .count{font-size:13px;color:var(--muted)}.section-note{margin:0 0 20px;color:var(--muted);font-size:14px}.test-card{display:grid;grid-template-columns:1.18fr 1fr;overflow:hidden;border:1px solid var(--line);border-radius:12px;background:var(--white)}.test-image-link{background:#e6e9e6;display:block}.test-image-link img{display:block;width:100%;height:100%;min-height:300px;max-height:430px;object-fit:contain}.test-copy{padding:28px}.test-state{display:inline-block;margin:0 0 5px;font-size:13px;color:var(--amber);font-weight:700}.test-copy p{margin:10px 0}.test-links{display:flex;flex-wrap:wrap;gap:18px;margin-top:22px;font-size:13px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:17px}.card{padding:23px 24px;background:var(--white);border:1px solid var(--line);border-radius:11px;min-width:0}.card-top{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}.badge{display:inline-flex;align-items:center;border-radius:4px;font-size:12px;line-height:1.5;padding:3px 7px;font-weight:600}.badge.candidate{color:var(--green);background:#e6f0eb}.badge.reference{color:var(--blue);background:#e9eff5}.badge.generated{color:var(--amber);background:#f7eedf}.badge.neutral{color:var(--muted);background:#edf0f1}.production{font-size:12px;color:var(--muted)}.other-tags{font-size:12px;color:var(--muted);margin:0 0 16px}dl{margin:18px 0 0}dl>div{margin-top:13px}dt{font-size:12px;font-weight:600;color:var(--muted);margin-bottom:3px}dd{margin:0}.interpretation{display:block;color:var(--muted);font-size:13px;margin-top:4px}.support{font-size:12px;color:var(--muted);margin:17px 0 10px}.quick-links{padding:0;list-style:none;margin:0}.quick-links li{font-size:13px;margin:6px 0}.decision{font-size:13px;margin:18px 0 0;padding-top:14px;border-top:1px solid #edf0f1;color:#4b5b63}.decision b{font-weight:600}.source-details{border-top:1px solid #edf0f1;margin-top:17px;padding-top:12px}.source-details summary{font-size:13px;color:var(--blue)}.source-details summary span{color:var(--muted);margin-left:6px}.sources{list-style:none;padding:0;margin:15px 0}.source-row{border-top:1px solid #edf0f1;padding:12px 0}.source-row:first-child{border-top:0}.source-title{font-size:13px;overflow-wrap:anywhere}.source-meta{display:flex;flex-wrap:wrap;gap:3px 12px;font-size:11px;color:var(--muted);margin-top:4px}.boundary{font-size:12px;color:var(--muted);margin:10px 0 0}.boundary b{font-weight:600}.small{font-size:13px;color:var(--muted)}.archive-list{border:1px solid var(--line);border-radius:10px;background:var(--white);overflow:hidden}.archive-card{padding:14px 20px;border-top:1px solid var(--line)}.archive-card:first-child{border-top:0}.archive-card>summary{display:flex;align-items:center;gap:12px;justify-content:space-between;list-style:none}.archive-card>summary::-webkit-details-marker{display:none}.archive-topic:before{content:"＋";color:#859297;margin-right:10px;font-size:13px}.archive-card[open] .archive-topic:before{content:"−"}.archive-topic{font-weight:600;font-size:14px}.archive-reason{font-size:14px;margin:14px 0 6px}.archive-card .small{margin:8px 0}.archive-card .source-details{margin-top:12px}.empty{display:none;color:var(--muted);font-size:14px;padding:15px 0}.searchable[hidden]{display:none!important}footer{border-top:1px solid var(--line);margin-top:46px;padding-top:18px;color:var(--muted);font-size:12px}.accessibility-label{position:absolute;left:-10000px}@media(max-width:760px){main{padding:30px 18px 48px}h1{font-size:27px}.grid{grid-template-columns:1fr}.test-card{grid-template-columns:1fr}.test-image-link img{max-height:450px;min-height:220px}.test-copy{padding:22px}.toolbar{align-items:stretch;gap:10px}.toolbar input{width:100%;min-width:0}.nav{gap:14px}.archive-card{padding:14px}.card{padding:21px}.section{margin-top:35px}}@media print{body{background:white}main{max-width:none;padding:0}.toolbar,.nav{display:none}.grid{grid-template-columns:1fr}.card,.test-card{break-inside:avoid}.source-details{display:block}.section{margin-top:22px}}
.frame-history{margin-top:26px}.frame-history>summary{font-weight:600;color:var(--muted);margin-bottom:18px}.frame-group-label{font-size:16px;margin:0 0 15px}.running-principle{margin-top:18px;padding:12px 15px;border-left:3px solid var(--green);background:#edf3ef;font-size:13px}.running-principle p{margin:4px 0 0}.comparison{padding-top:5px;border-top:1px solid var(--line)}.comparison dt{color:var(--green)}.test-card+.test-card{margin-top:20px}
.test-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px}.test-grid .test-card{display:flex;flex-direction:column}.test-grid .test-card+.test-card{margin-top:0}.test-grid .test-image-link img{height:240px;min-height:0;max-height:none;object-fit:contain}.test-grid .test-copy{padding:16px}.test-grid .test-copy h3{font-size:16px}.test-grid .test-copy p{font-size:13px;line-height:1.55}.test-grid .test-links{font-size:12px;gap:8px 14px;margin-top:16px}.test-grid .badge{font-size:11px}.test-grid .production{font-size:11px}.video-card video{display:block;width:100%;max-height:480px;margin-top:14px;background:#111}.source-platform{display:inline-block;color:#596a72;background:#f0f3f4;border-radius:3px;font-size:10px;padding:1px 5px;vertical-align:1px;margin-right:3px}@media(max-width:1050px){.test-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:500px){.test-grid{grid-template-columns:1fr}.test-grid .test-image-link img{height:300px}}
</style>
</head>
<body><main>
<header><p class="eyebrow">更新于 __UPDATED_DATE__</p><h1>标签链循环观察</h1>
<p class="intro">__INTRO__</p>
__DRIVER__
__LIKE_GATE__
__CELEBRITY_GATE__
__REGIONAL_FOCUS__
__PUBLICATION_PREFLIGHT__
__ALIGNMENT_REVIEW__
__SEGMENT_SUMMARY__
__MARKET_LESSONS__
<p class="small" id="active-window"><b>本追加段 · __CURRENT_SEGMENT_STATE__</b></p>
<p class="small">__ACTIVE_WINDOW_LABEL__</p>
<div class="facts"><span class="fact">本段 __CURRENT_CYCLE_COUNT__ 组记录</span><span class="fact">本段 __CURRENT_SOURCE_COUNT__ 个去重来源（台账首次 __CURRENT_FIRST_SOURCE_COUNT__ / 回访 __CURRENT_REVISIT_SOURCE_COUNT__）</span><span class="fact">本段 __CURRENT_FRAME_COUNT__ 张实际图</span><span class="fact">本段 __CURRENT_VIDEO_PROMPT_COUNT__ 份7秒稿</span></div>
<p class="small">本段平台来源：__CURRENT_PLATFORM_COUNTS__。来源含主页、音频与卡片；其中 __CURRENT_MISSING_URL_COUNT__ 个来源URL待核。图数含参考／修复，不是通过数。</p>
__CURRENT_NODE_EXCLUSIONS__
__SAME_WORK_BOUNDARY__
<details class="small"><summary>全部历史累计统计（与本段分开）</summary><div class="facts"><span class="fact">累计 __CYCLE_COUNT__ 组记录</span><span class="fact">累计 __SOURCE_COUNT__ 个去重来源</span><span class="fact">累计 __TEST_COUNT__ 张实际图（含参考／修复／分镜）</span></div><p>平台累计来源：__PLATFORM_COUNTS__。累计 __MISSING_URL_COUNT__ 个来源URL待核；未用猜测地址补齐。</p></details>
<details class="small"><summary>分段计时与实际平台切换</summary><p>__SESSION_NOTE__</p></details>
<p class="small">下方分类导航覆盖累计台账；本追加段首帧单列。</p>
<nav class="nav" aria-label="累计台账索引"><a href="#frames">实际图 <span>__TEST_COUNT__</span></a><a href="#videos">视频短测 <span>__VIDEO_RESULT_COUNT__ 结果 / __VIDEO_COUNT__ 记录</span></a><a href="#candidates">近期接续候选 <span>__CANDIDATE_COUNT__</span></a><a href="#references">单篇包装与表达参考 <span>__REFERENCE_COUNT__</span></a><a href="#archive">暂存与跳过 <span>__ARCHIVE_COUNT__</span></a></nav>
<div class="toolbar"><label class="accessibility-label" for="query">筛选标签、作者或作品</label><input id="query" type="search" placeholder="筛选标签、作者或作品" autocomplete="off"><button id="expand" type="button">展开全部来源</button></div></header>
<section class="section" id="frames"><div class="section-head"><h2>实际生成图与动作样张</h2><span class="count">__TEST_COUNT__ 张</span></div><p class="section-note">只计实际输出的图；一张三格分镜仍计1张，不等已选首帧或成片。可点击原图放大，生成状态与用户反馈分别记录。</p><div class="frame-groups">__TESTS__</div></section>
<section class="section" id="videos"><div class="section-head"><h2>视频短测记录</h2><span class="count">__VIDEO_RESULT_COUNT__ 个实际结果</span></div><p class="section-note">__VIDEO_WORKFLOW_NOTE__</p><div class="grid">__VIDEOS__</div></section>
<section class="section filter-section" id="candidates"><div class="section-head"><h2>近期接续候选</h2><span class="count">__CANDIDATE_COUNT__ 组</span></div><p class="section-note">已有不同近期作品的相似形式线索；主升与增速仍待回访。这一阅读分组不改写原台账的历史决定。</p><div class="grid">__CANDIDATES__</div><p class="empty">没有匹配项。</p></section>
<section class="section filter-section" id="references"><div class="section-head"><h2>单篇包装与表达参考</h2><span class="count">__REFERENCE_COUNT__ 组</span></div><p class="section-note">保留一眼关系或表达方式，尚未建立同形式的近期接续组。</p><div class="grid">__REFERENCES__</div><p class="empty">没有匹配项。</p></section>
<section class="section filter-section" id="archive"><div class="section-head"><h2>暂存与跳过</h2><span class="count">__ARCHIVE_COUNT__ 组</span></div><p class="section-note">点开看一句原因及公开来源；暂存并不等于否定其情绪价值。</p><div class="archive-list">__ARCHIVE__</div><p class="empty">没有匹配项。</p></section>
<footer>据既有作品台账生成，来源平台逐条标注。赞藏评为观察时页面快照；“编辑于”不代表首发。同词不同表达不计共同玩法，泛标签止链。未记录的链接显示待核，未把求图、搬运或官方活动发布当作独立跟拍热度。</footer>
</main><script>
const query=document.querySelector('#query');
query.addEventListener('input',()=>{const q=query.value.trim().toLocaleLowerCase();document.querySelectorAll('.searchable').forEach(el=>{el.hidden=q&&!el.dataset.search.toLocaleLowerCase().includes(q)});document.querySelectorAll('.filter-section').forEach(section=>{const any=[...section.querySelectorAll('.searchable')].some(el=>!el.hidden);section.querySelector('.empty').style.display=any?'none':'block'})});
document.querySelector('#expand').addEventListener('click',event=>{const opening=event.target.dataset.open!=='true';document.querySelectorAll('.source-details').forEach(el=>el.open=opening);event.target.dataset.open=String(opening);event.target.textContent=opening?'折叠全部来源':'展开全部来源'});
</script></body></html>'''


def publication_status_html(data: dict) -> str:
    audit = data.get("publication_readonly_preflight") or {}
    if not audit:
        return ""
    repair = audit.get("post_audit_repair") or {}
    if repair.get("result") == "passed":
        summary = "GH保存准备：本地快照通过，最终需重跑，整轮未上传"
        body = ("<p>" + esc(repair.get("performed_by")) + " 已修复并运行 <code>build_continuation_package.py</code>；"
                + esc(repair.get("verified_at_utc")) + " 快照 " + esc(repair.get("snapshot_cycles")) + " 轮／"
                + esc(repair.get("snapshot_sources")) + " 源，" + esc(repair.get("package_files")) + " 文件／"
                + esc(repair.get("hashed_files")) + " 哈希／" + esc(repair.get("local_links_verified")) + " 本地链接／"
                + esc(repair.get("local_anchors_verified")) + " 锚点校验通过。此前依赖与白名单缺口已修复。</p>"
                + "<p>台账继续更新，该包仅代表当时快照；最终冻结需重跑并复核。尚未上传。记录助手本批只维护台账和索引，未运行打包或读取包目录。</p>")
    else:
        summary = "GH只读预检：当前本地非Git checkout，整轮尚未发布"
        body = "<p>打包依赖和白名单须核实，最终冻结后再独立验证；本地检查不等远程发布。</p>"
    body += "<p>当前本地非Git checkout。历史流程见 <code>work/zaizai-x-model/drafts/deployment-plan.md</code>：白名单、哈希、最新远端基线及提交后精确验证；此前c138单文档实存不等本轮整包已发布。</p>"
    return '<details class="boundary"><summary>' + summary + '</summary>' + body + '</details>'


def main() -> None:
    data = json.loads(LEDGER.read_text(encoding="utf-8"))
    apply_candidate_gate(data)
    retrospective_navigation = render_retrospective_pages(data)
    sources = data["sources"]
    cycles = data["cycles"]
    known_content_ids = set()
    for source in sources.values():
        parsed = urlparse(source.get("url") or "")
        host = (parsed.hostname or "").lower()
        pattern = None
        if host.endswith("xiaohongshu.com"):
            pattern = r"/(?:explore|discovery/item)/([a-fA-F0-9]{24})(?:/|$)"
        elif host.endswith("instagram.com"):
            pattern = r"/(?:p|reel|reels)/(?!audio(?:/|$))([A-Za-z0-9_-]+)(?:/|$)"
        elif host.endswith("tiktok.com"):
            pattern = r"/@[^/]+/video/(\d+)(?:/|$)"
        elif host.endswith(("x.com", "twitter.com")):
            pattern = r"/status/(\d+)(?:/|$)"
        match = re.search(pattern, parsed.path) if pattern else None
        if match:
            known_content_ids.add(match.group(1))
        elif not source.get("url") and source.get("source_kind") in {None, "post", "search_card", "profile_card"}:
            observed_id = str(source.get("platform_note_id") or "")
            id_pattern = {"xiaohongshu": r"[a-fA-F0-9]{24}", "tiktok": r"\d+", "instagram": r"[A-Za-z0-9_-]+"}.get(source.get("platform"))
            if id_pattern and re.fullmatch(id_pattern, observed_id):
                known_content_ids.add(observed_id)
    KNOWN_IDS_OUTPUT.write_text("".join(f"{sid}\n" for sid in sorted(known_content_ids)), encoding="utf-8")
    platform_counts: dict[str, int] = {}
    for source in sources.values():
        label = platform_label(source)
        platform_counts[label] = platform_counts.get(label, 0) + 1
    candidates, references, archive = [], [], []
    test_html, image_paths = [], []
    current_test_html, earlier_test_html = [], []
    segments = data.get("continuation_time_segments") or []
    active_segment = segments[-1] if segments else {}
    segment_lookup = {s["segment_id"]: s for s in segments}
    active_id = active_segment.get("segment_id")
    active_cycles = [c for c in cycles if active_id and c.get("session_segment_id") == active_id]
    active_sources = {sid for c in active_cycles for sid in c["source_ids"]}
    first_source_cycle = {}
    for index, cycle in enumerate(cycles):
        for sid in cycle["source_ids"]:
            first_source_cycle.setdefault(sid, index)
    active_first_index = min((i for i, c in enumerate(cycles) if active_id and c.get("session_segment_id") == active_id), default=len(cycles))
    active_first_sources = sum(first_source_cycle[sid] >= active_first_index for sid in active_sources)
    active_platform_counts = {}
    for sid in sorted(active_sources):
        label = platform_label(sources[sid])
        active_platform_counts[label] = active_platform_counts.get(label, 0) + 1
    active_video_prompts = {
        c["video_test"]["prompt_path"] for c in active_cycles
        if (c.get("video_test") or {}).get("prompt_path")
        and (BASE / c["video_test"]["prompt_path"]).is_file()
    }
    active_missing_urls = sum(not sources[sid].get("url") for sid in active_sources)
    video_html, video_paths = [], []
    for cycle in cycles:
        if (cycle["cycle_id"] in CANDIDATES or cycle["decision"]["status"] in CANDIDATE_STATUSES) and (cycle.get("current_candidate_gate") or {}).get("eligible", True):
            candidates.append(make_card(cycle, sources, "candidate"))
        elif cycle["decision"]["status"] in REFERENCES:
            references.append(make_card(cycle, sources, "reference"))
        else:
            archive.append(make_card(cycle, sources, "archive"))
        for test in cycle_frame_tests(cycle):
            segment = segment_lookup.get(cycle.get("session_segment_id")) or {}
            display_confirmed = not segment.get("display_required_before_new_image_count") or test.get("displayed_to_user") is True
            if test.get("generated") and test.get("asset_path") and test.get("count_as_actual_frame", True) and display_confirmed:
                rendered, path = make_test(cycle, sources, test)
                test_html.append(rendered)
                if active_segment and cycle.get("session_segment_id") == active_segment.get("segment_id"):
                    current_test_html.append(rendered)
                else:
                    earlier_test_html.append(rendered)
                image_paths.append(str(path))
        if cycle.get("video_test"):
            rendered_video, video_path = make_video_test(cycle)
            video_html.append(rendered_video)
            if video_path:
                video_paths.append(str(video_path))
    workflow = data.get("video_test_workflow") or {}
    workflow_note = (
        "后续流程：女主＋在在封面 → 即梦 Seedance 2.5 短测；仅用现有积分，不充值。授权与准备不计实际提交或视频结果。"
        if workflow else "视频任务按实际提交与输出单独记录。"
    )
    if current_test_html:
        frames_html = f'<h3 class="frame-group-label">新继续段 · {len(current_test_html)} 张实际图</h3><div class="test-grid">' + "".join(reversed(current_test_html)) + "</div>"
        if earlier_test_html:
            frames_html += f'<details class="frame-history"><summary>此前续记 · {len(earlier_test_html)} 张实际图</summary><div class="test-grid">' + "".join(reversed(earlier_test_html)) + "</div></details>"
    else:
        if active_segment and earlier_test_html:
            frames_html = '<p class="small">本追加段尚无已实际显示的新图入账；下方为此前保存成果。</p>'
            frames_html += f'<details class="frame-history"><summary>此前保存 · {len(earlier_test_html)} 张实际图（含失败／修复版本，不是最佳范例）</summary><div class="test-grid">' + "".join(reversed(earlier_test_html)) + "</div></details>"
        else:
            frames_html = '<div class="test-grid">' + "".join(reversed(test_html)) + "</div>" if test_html else '<p class="small">尚无已记录的生成首帧。</p>'
    session_note = (
        f"{'此前检索窗口' if active_segment.get('scope_changed_by_user') else '本追加段计划'} {active_segment.get('requested_hours', '未记')} 小时：{active_segment.get('start_approx_utc', '起点未记')} → {active_segment.get('target_end_approx_utc', '终点未记')}（UTC）。计划不等于已完成的连续浏览时长。"
        if active_segment else ""
    )
    if active_segment.get("scope_changed_by_user"):
        session_note += " 用户已转向当前c138设计验证，跨平台快览与半小时轮换停止；上述终点只保留历史窗口，不虚报整段浏览。"
    for interval in active_segment.get("unrecorded_intervals") or []:
        if interval.get("count_as_observed_platform_time") is False:
            session_note += f" {interval.get('from_utc')} → {interval.get('to_utc')} 无连续记录，不计平台浏览小时。"
    actual_segments = active_segment.get("actual_platform_segments") or []
    for actual in actual_segments:
        if actual.get("platform") == "instagram" and actual.get("last_observed_approx_utc"):
            session_note += f" INS 已记录区间：{actual.get('start_approx_utc')} → 约 {actual.get('last_observed_approx_utc')}。"
    if actual_segments:
        latest = actual_segments[-1]
        label = PLATFORM_LABELS.get(latest.get("platform"), "平台待核")
        session_note += f" {label} 实际于约 {latest.get('start_approx_utc')} 接续；只计真实记录，不补其它时段。" if latest.get("start_approx_utc") else f" root已回报转入{label}，实际切换时钟未提供；导航／搜索不冒充视频或评论样本。"
    rotation = active_segment.get("rotation_update") or {}
    if rotation.get("state") == "root_reported_hourly_switch":
        rotation_label = PLATFORM_LABELS.get(rotation.get("to_platform"), "下一平台")
        session_note += f" 根任务现按小时接回{rotation_label}，本次确切起点未记录，不补造分钟。"
    if active_segment.get("planned_switches"):
        plan = active_segment["planned_switches"]
        session_note += (" 原轮换计划（当前已停止继续执行）：" if active_segment.get("scope_changed_by_user") else " 轮换计划：") + " → ".join(f"{p.get('at_utc')} {PLATFORM_LABELS.get(p.get('platform'), '平台待核')}" for p in plan) + "；实际执行另记。"
    for deviation in active_segment.get("actual_switch_deviations") or []:
        session_note += f" 实际约 {deviation.get('actual_start_approx_utc')} 切换，原计划 {deviation.get('planned_at_utc')}；{deviation.get('reason')}。"
    pending_delay = active_segment.get("pending_switch_delay") or {}
    if pending_delay:
        session_note += f" 原计划 {pending_delay.get('planned_at_utc')} 切换因 {pending_delay.get('reason')} 延后，实际切换未确认；任务终点不续时。"
    for earlier_segment in segments[:-1]:
        interruption = earlier_segment.get("interruption") or {}
        if interruption:
            session_note += (
                f" 此前 {earlier_segment.get('requested_hours', '未记')}h 段约 {interruption.get('at_approx_utc')} 被打断，"
                f"最后直接观察约 {earlier_segment.get('last_direct_observation_approx_utc', '未记')}，未声称完整连续完成。"
            )
        for interval in earlier_segment.get("unrecorded_intervals") or []:
            if interval.get("count_as_observed_platform_time") is False:
                session_note += f" 此前 {interval.get('from_utc')} → {interval.get('to_utc')} 无连续记录，仍不补计。"
        if earlier_segment.get("latest_clock_read_utc"):
            session_note += f" 此前仅于 {earlier_segment['latest_clock_read_utc']} 保存成果，未声称九小时连续完成。"
    driver_stages = (data.get("underlying_search_driver") or {}).get("current_loop_stages")
    loop_text = " → ".join(driver_stages) if driver_stages else "参考 → 实际首帧 → 可执行prompt"
    packaging_steering = (data.get("underlying_search_driver") or {}).get("packaging_steering") or {}
    packaging_note = "；".join(packaging_steering.get("directives") or [])
    run_feedback = (data.get("underlying_search_driver") or {}).get("current_run_feedback") or {}
    run_feedback_note = run_feedback.get("user_verbatim_as_relayed")
    post_loop_instruction = (data.get("underlying_search_driver") or {}).get("post_loop_instruction") or "一轮检验后继续广浅横向比较"
    market_notes = active_segment.get("market_followup_notes") or []
    market_notes_html = ""
    if market_notes:
        rows = []
        for note in market_notes:
            refs = " / ".join(f'<a href="#{esc(cid)}">{esc(cid)}记录</a>' for cid in note.get("cycle_ids", []))
            rows.append(f'<li>{esc(note.get("text"))} <span class="small">{refs}</span></li>')
        market_notes_html = f'<details class="small"><summary>本段 {len(market_notes)} 条具体市场观察（有例证与反例）</summary><ol>' + "".join(rows) + '</ol><p>' + esc(active_segment.get("market_notes_scope")) + '</p></details>'
    replacements = {
        "__CELEBRITY_GATE__": '<p class="boundary"><b>明星节点硬筛</b> 排除依赖具体明星身份／粉丝事件的节点；同明星媒体／粉丝搬运不算自然扩散。可独立迁移到普通KOL／品牌的KPOP歌曲、编舞或动作挑战保留，仍须实际非明星参与样本，不默认所有KPOP成立。</p>' if data.get("celebrity_node_exclusion") else "",
        "__REGIONAL_FOCUS__": '<p class="boundary"><b>TT／INS地区聚焦</b> 专注日韩与国内／中文区分部。地区依据账号自述、语言、内容和可见评论语境，不按长相或单条语言评论推国籍；证据不足标未核。KPOP模板保留，优先本区域实际参与者。美式来源高赞不当国内偏好，结构获认可不等审美或吊牌通过。</p>' if data.get("regional_content_focus") else "",
        "__PUBLICATION_PREFLIGHT__": publication_status_html(data),
        "__CURRENT_NODE_EXCLUSIONS__": f'<p class="boundary">本段 {sum(c.get("celebrity_node_eligibility", {}).get("eligible") is False for c in active_cycles)} 条明星身份节点仅保留历史，不计有效标签／案例；台账记录数不是有效趋势数。</p>' if any(c.get("celebrity_node_eligibility", {}).get("eligible") is False for c in active_cycles) else "",
        "__SAME_WORK_BOUNDARY__": f'<p class="boundary">本段 {sum(c.get("case_relation") == "same_work_cross_platform_validation_only" for c in active_cycles)} 条同作品跨平台编号记录仅复核链接，不计独立案例或新增测试；来源页面数不等独立作品参与数。</p>' if any(c.get("case_relation") == "same_work_cross_platform_validation_only" for c in active_cycles) else "",
        "__ACTIVE_WINDOW_LABEL__": esc(f"独立当前窗口：{active_segment.get('start_utc', active_segment.get('start_approx_utc', '未记'))} → {active_segment.get('target_end_utc', active_segment.get('target_end_approx_utc', '未记'))}（UTC）。本段只按session_segment_id计入；上一轮和设计插入留在历史，不并入本窗口。") + (" 心跳衔接 " + esc((active_segment.get("heartbeat_handoff") or {}).get("automation_id")) + " 每20分钟；固定截止须删除，不重置8小时。" if active_segment.get("heartbeat_handoff") else "") if active_segment else "",
        "__ALIGNMENT_REVIEW__": retrospective_navigation,
        "__INTRO__": esc("当前聚焦c138设计验证：" + next((c["decision"]["reason"] for c in cycles if c["cycle_id"] == "c138"), "当前项目仍在用户迭代中。")) if active_segment.get("scope_changed_by_user") else "沿具体标签快速收敛，合适就完成一次首帧测试，再接下一个。先看实际图，再看候选与参考；当前记录不宣称已证明全平台主升。",
        "__LIKE_GATE__": like_gate_banner(data),
        "__CURRENT_SEGMENT_STATE__": "当前c138设计验证中（检索轮换已停止）" if active_segment.get("scope_changed_by_user") else "已收束" if active_segment.get("completion_claimed") else "进行中",
        "__CURRENT_CYCLE_COUNT__": str(len(active_cycles)),
        "__CURRENT_SOURCE_COUNT__": str(len(active_sources)),
        "__CURRENT_FIRST_SOURCE_COUNT__": str(active_first_sources),
        "__CURRENT_REVISIT_SOURCE_COUNT__": str(len(active_sources) - active_first_sources),
        "__CURRENT_FRAME_COUNT__": str(len(current_test_html)),
        "__CURRENT_VIDEO_PROMPT_COUNT__": str(len(active_video_prompts)),
        "__CURRENT_MISSING_URL_COUNT__": str(active_missing_urls),
        "__CURRENT_PLATFORM_COUNTS__": " · ".join(f"{esc(label)} {count}" for label, count in active_platform_counts.items()),
        "__MISSING_URL_COUNT__": str(sum(not source.get("url") for source in sources.values())),
        "__MARKET_LESSONS__": market_notes_html,
        "__SEGMENT_SUMMARY__": (
            '<div class="small"><b>本段已见三类关系</b><ul>'
            + "".join(f'<li>{esc(item)}</li>' for item in active_segment.get("short_comparison_summary", []))
            + '</ul><p>' + esc(active_segment.get("short_summary_boundary")) + '</p></div>'
            if active_segment.get("short_comparison_summary") else ""
        ),
        "__DRIVER__": (
            '<div class="running-principle"><b>运行原则</b><p>'
            + esc((data.get("underlying_search_driver") or {}).get("objective"))
            + ' 每轮简记：共同保留什么 → 各自改写什么 → 观众回应什么。当前工作：' + esc(loop_text) + '；阶段分别记，' + esc(post_loop_instruction) + '。</p></div>'
            + (f'<p class="small"><b>本轮包装加强</b> {esc(packaging_note)}。</p>' if packaging_note else "")
            + (f'<p class="small"><b>当前真人用户反馈</b> {esc(run_feedback_note)}（本轮目标修正，不作普遍市场定律。）</p>' if run_feedback_note else "")
            if data.get("underlying_search_driver") else ""
        ),
        "__UPDATED_DATE__": esc(data.get("compiled_date", "日期未记录").replace("-", ".")),
        "__SESSION_NOTE__": esc(session_note),
        "__PLATFORM_COUNTS__": " · ".join(f"{esc(label)} {count}" for label, count in platform_counts.items()),
        "__CYCLE_COUNT__": str(len(cycles)),
        "__SOURCE_COUNT__": str(len(sources)),
        "__TEST_COUNT__": str(len(test_html)),
        "__VIDEO_COUNT__": str(len(video_html)),
        "__VIDEO_RESULT_COUNT__": str(len(video_paths)),
        "__VIDEO_WORKFLOW_NOTE__": esc(workflow_note),
        "__VIDEOS__": "".join(reversed(video_html)) or '<p class="small">尚无已记录的视频任务。</p>',
        "__CANDIDATE_COUNT__": str(len(candidates)),
        "__REFERENCE_COUNT__": str(len(references)),
        "__ARCHIVE_COUNT__": str(len(archive)),
        "__TESTS__": frames_html,
        "__CANDIDATES__": "".join(candidates),
        "__REFERENCES__": "".join(references),
        "__ARCHIVE__": "".join(archive),
    }
    output = TEMPLATE
    for key, value in replacements.items():
        output = output.replace(key, value)
    if re.search(r"__[A-Z_]+__", output):
        raise ValueError("Unexpanded template token")
    OUTPUT.write_text(output, encoding="utf-8")
    print(json.dumps({"output": str(OUTPUT), "cycles": len(cycles), "sources": len(sources), "generated_frames": len(test_html), "platform_sources_cumulative": platform_counts, "current_segment_cycles": len(active_cycles), "current_segment_sources": len(active_sources), "current_segment_first_sources": active_first_sources, "current_segment_revisit_sources": len(active_sources) - active_first_sources, "current_segment_missing_urls": active_missing_urls, "current_segment_platform_sources": active_platform_counts, "current_segment_frames": len(current_test_html), "current_segment_video_prompts": len(active_video_prompts), "video_records": len(video_html), "video_results": len(video_paths), "candidate_groups": len(candidates), "reference_groups": len(references), "archive_groups": len(archive), "verified_local_images": len(image_paths)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
