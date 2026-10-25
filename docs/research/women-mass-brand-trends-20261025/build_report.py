#!/usr/bin/env python3
"""Build the Chinese report from local session.json or a delivered curated model.

Standard library only. --check renders and validates in memory without writing.
--from-curated rebuilds the anonymous snapshot without needing session.json.
The source session is never changed. No network requests are made.
"""
from __future__ import annotations

import argparse
import hashlib
import html
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse


ROOT = Path(__file__).resolve().parent
CN_TZ = timezone(timedelta(hours=8))
POOLS = {
    "main": "主池",
    "low_followers": "低粉补充",
    "boundary": "边界",
    "not_entered": "未入主页／未采集前十",
}
WINDOWS = {
    "inside": "记录判为窗内",
    "outside": "记录判为窗外",
    "edited_unknown": "仅编辑时间，首发未知",
    "conflict": "时间字段冲突，待核",
    "dated_unclassified": "日期可见，窗口未判",
    "unread": "日期未核",
}
DECISIONS = {
    "detail_read_calendar_giveaway": "节令／赠奖活动",
    "detail_read_phrase_adaptation": "正文借句，完整模板未证",
    "brand_owned_styling_series_not_verified_public_trend": "品牌造型系列，公共趋势未证",
    "verified_named_dance_adaptation": "已核具名舞蹈采用",
    "title_phrase_only_not_verified_public_template": "标题借词，公共模板未证",
    "outside_window_stop": "窗外，停止展开",
    "stop_outside_ten_days": "窗外，停止展开",
    "date_check_only_stop_old_account": "只核日期，旧帖退出当前池",
    "screen_only_same_series": "同一系列，仅前台",
    "screen_only_fit_unclear": "定位待核，仅前台",
    "screen_only_no_verified_specific_trend": "仅前台，具体趋势未核",
    "screen_only_asmr_format_recency_unknown": "常见ASMR形式，时效未核",
    "skip_own_marketing_with_trend_phrase": "商品营销兼标题借词，未展开",
    "verified_drama_copromotion_not_public_template": "剧集商业联动，独立趋势未证",
    "drama_commercial_collaboration": "剧集商业联动，独立趋势未证",
    "platform_organized_campaign": "平台统一活动，独立发现未证",
    "verified_calendar_challenge_with_giveaway": "节令投稿／赠奖活动，统一模板未证",
    "latest_post_outside_window": "最新非置顶帖已超窗，仅核日期",
    "skip_latest_verified_stale": "最新非置顶已超窗，此位置未展开",
    "screen_only_not_current": "仅保留前台位置，不作当前热点证据",
    "calendar_greeting_date_unverified": "节令祝福，日期未核",
    "title_phrase_only_own_sale": "促销标题借词，具体模板未核",
    "title_only_own_product_or_ambassador": "仅标题：自家产品／代言内容",
    "title_only_own_product_or_live_campaign": "仅标题：自家产品／直播企划",
    "screen_only_ambassador_campaign": "仅前台：代言人企划",
    "screen_only_ambassador_fandom_campaign": "仅前台：代言人／粉丝企划",
    "skip_own_product_lifestyle_campaign": "自家产品／生活方式企划，未展开",
    "skip_own_product_demo": "自家产品展示，未展开",
    "skip_owned_launch_collaboration_or_calendar": "自家上新／联名／节令内容，未展开",
    "skip_own_product_or_ip_launch": "自家产品／IP上新，未展开",
    "skip_own_product_ambassador_or_holiday": "自家产品／代言／节令内容，未展开",
    "skip_brand_announcement": "品牌公告，未展开",
    "skip_own_campaign": "自家系列／征集企划，未展开",
    "pending": "已存卡片，判断待补",
    "own_product_creative_not_verified_trend": "自家产品创意，公共趋势未证",
    "outside_window_activity_verification": "窗外社媒运营声明，仅核入口状态",
    "verified_ambassador_event_visual_adaptation": "代言事件造型适配；评论感知快跟，实际时差未核",
}
CONFIRMED_FORMS = {
    "verified_named_dance_adaptation",
    "verified_public_template_adaptation",
    "verified_public_form_adaptation",
}
TIER_REASONS = {
    "supplement_below_5w": "低于5万的已读补充账号",
    "supplement_below_5w_matrix_comparison": "同品牌低粉矩阵账号，用于职能比较；不另增品牌主体",
    "supplement_near_5w_display_boundary": "仅显示5万，严格门槛边界未核",
    "supplement_5w_display_boundary": "仅显示5万，严格门槛边界未核",
    "supplement_age_fit_uncertain": "年轻目标关联尚不充分，保留为边界观察",
    "supplement_mixed_audience": "综合／混合受众账号，不并入明确女性向主池",
    "supplement_audience_unverified": "女性目标关联未核，保留为边界观察",
    "supplement_audience_or_age_boundary": "女性或年轻目标关联存在边界，原记录单列补充",
    "supplement_audience_or_b2b_boundary": "女性目标或消费端定位存在边界，原记录单列补充",
    "excluded_inactive": "最新非置顶已核超窗；排除当前热点入口，仅保留日期核查和前台位置",
    "supplement_account_identity_unverified": "品牌主主体或授权关系未核，保留账号身份边界；不并入主池",
    "supplement_price_or_professional_boundary": "专业或较高价格定位与本轮大众产品范围存在边界；不并入主池",
}


def text(value, default=""):
    if value is None:
        return default
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False)
    return str(value)


def esc(value):
    return html.escape(text(value), quote=True)


def display(value):
    return text(value, "未核") if value is not None else "未核"


def safe_url(value):
    value = text(value).strip()
    parsed = urlparse(value)
    return value if parsed.scheme in {"https", "http"} and parsed.netloc else None


def link(url, label):
    url = safe_url(url)
    return (f'<a href="{esc(url)}" target="_blank" rel="noopener noreferrer">'
            f'{esc(label)}</a>') if url else esc(label)


def moment(value):
    try:
        dt = datetime.fromisoformat(text(value).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            return text(value) + "（时区未注明）"
        return dt.astimezone(CN_TZ).strftime("%Y-%m-%d %H:%M 北京时间")
    except (ValueError, TypeError):
        return display(value)


def read_source(path):
    # A producer may be between truncate and write. Retry only incomplete JSON.
    for attempt in range(3):
        raw = path.read_bytes()
        try:
            data = json.loads(raw.decode("utf-8-sig"))
            if not isinstance(data, dict):
                raise ValueError("JSON root must be an object")
            return data, hashlib.sha256(raw).hexdigest()
        except (json.JSONDecodeError, UnicodeDecodeError):
            if attempt == 2:
                raise
            time.sleep(0.1)
    raise AssertionError("unreachable")


def read_curated(path):
    model, digest = read_source(path)
    required = {"schemaVersion", "title", "generatedAt", "source", "privacy",
                "classificationRule", "statistics", "conclusions", "brandGroups",
                "posts", "chains", "warnings", "followUpModel"}
    missing = sorted(required - model.keys())
    if missing:
        raise ValueError("curated model missing fields: " + ", ".join(missing))
    if model["schemaVersion"] != 1:
        raise ValueError("unsupported curated schemaVersion: " + text(model["schemaVersion"]))
    for key in ("source", "statistics"):
        if not isinstance(model[key], dict):
            raise ValueError("curated model field must be an object: " + key)
    for key in ("conclusions", "brandGroups", "posts", "chains", "warnings", "followUpModel"):
        if not isinstance(model[key], list):
            raise ValueError("curated model field must be an array: " + key)
    # Do not reclassify, recompute statistics, change snapshot time, or read session.
    return model, digest


def followers_number(value):
    match = re.fullmatch(r"\s*([0-9]+(?:\.[0-9]+)?)\s*([万千kKmM]?)\s*", text(value))
    if not match:
        return None
    return float(match[1]) * {"万": 10000, "千": 1000, "k": 1000,
                             "m": 1000000}.get(match[2].lower(), 1)


def pool_for(account):
    if not account.get("positions"):
        return "not_entered", "未记录前十位置；搜索入口或主页资格核查单列，不计完整主页样本"
    status = text(account.get("status"))
    tier = text(account.get("sampleTier"))
    if tier == "excluded_inactive" or status == "inactive_latest_verified" or "inactive_old" in status:
        return "boundary", TIER_REASONS["excluded_inactive"]
    if "excluded" in status:
        return "boundary", "原记录排除定位或最新非置顶已超窗"
    if "below_5w" in tier:
        return "low_followers", TIER_REASONS.get(tier, "原记录标为低于5万补充")
    if tier and tier not in {"main", "main_pool", "primary"}:
        return "boundary", TIER_REASONS.get(tier, "原记录保留补充边界，不并入主池")
    fit = text(account.get("femaleFit"))
    if any(s in fit for s in ("女性专向不足", "未证明明显女性", "不完全重合")):
        return "boundary", "原记录明确保留女性／年轻定位边界"
    followers = followers_number(account.get("followersDisplay"))
    if followers is None:
        return "boundary", "粉丝显示值未核，不能归入原门槛主池"
    if followers < 50000:
        return "low_followers", "显示低于5万；有已读主页位置，独立补充"
    if followers == 50000:
        return "boundary", "仅显示5万，不能证明严格大于5万"
    if not fit or not account.get("identity"):
        return "boundary", "身份或目标关联缺记录"
    if any(p.get("decision") == "pending" for p in account.get("positions") or []):
        return "boundary", "前台判断尚待补，暂不并入主池；完成判断后重新分池"
    return "main", "原记录已快筛；显示高于5万，保留其定位说明"


def normalize_window(record):
    raw_date = text(record.get("dateDisplay") or record.get("date"))
    signals = [text(record.get(k)).lower() for k in ("window", "recency")]
    if "编辑" in raw_date or any("edited" in s for s in signals):
        return "edited_unknown"
    flags = set()
    for signal in signals:
        if signal.startswith(("outside", "out_of")):
            flags.add("outside")
        elif signal.startswith(("inside", "within")):
            flags.add("inside")
    if isinstance(record.get("withinTenDays"), bool):
        flags.add("inside" if record["withinTenDays"] else "outside")
    if len(flags) > 1:
        return "conflict"
    if flags:
        return flags.pop()
    return "dated_unclassified" if raw_date else "unread"


def anonymous_summary(value):
    # Aggregate prose only, never individual comment objects, IDs, or profiles.
    if not isinstance(value, str):
        return ""
    value = re.sub(r"https?://\S+", "[链接省略]", value)
    value = re.sub(r"@[\w\u3400-\u9fff.\-]+", "[提及对象省略]", value)
    return value


def public_counts(source):
    if not isinstance(source, dict):
        return None
    return {"likes": source.get("likes"),
            "saves": source.get("saves") if source.get("saves") is not None else source.get("collects"),
            "comments": source.get("comments")}


def comment_reads(post):
    raw = post.get("commentsRead")
    explicit = raw if isinstance(raw, dict) else {}
    evidence = post.get("commentEvidence")
    evidence = evidence if isinstance(evidence, dict) else {}
    return {
        "topLevel": explicit.get("topLevel", evidence.get("topLevelRead")),
        "topLevelIncludingAuthor": explicit.get("topLevelIncludingAuthor"),
        "topLevelContainers": explicit.get("topLevelContainers"),
        "author": explicit.get("author"),
        "replies": explicit.get("replies", evidence.get("visibleReplyRead")),
        "unexpandedReplies": evidence.get("unexpandedReplies"),
        "readCountUnspecifiedScope": raw if isinstance(raw, (int, float)) and not isinstance(raw, bool) else None,
        "imageOnlyUninterpreted": explicit.get("imageOnlyUninterpreted"),
        "scopeText": text(post.get("readingScope")),
    }


def comment_reads_text(read):
    labels = (
        ("topLevel", "已读顶级条目"),
        ("topLevelIncludingAuthor", "已读顶级条目（含作者）"),
        ("topLevelContainers", "已读顶级容器"),
        ("author", "其中作者条目"),
        ("replies", "已读回复"),
        ("unexpandedReplies", "未展开回复"),
        ("readCountUnspecifiedScope", "已读条目（层级未注明）"),
    )
    parts = [f"{label} {read[key]}" for key, label in labels if read.get(key) is not None]
    if read.get("imageOnlyUninterpreted"):
        parts.append("纯图片评论未解读")
    return " · ".join(parts) if parts else "已读数量未注明；不得由总评推算"


def decision_label(value):
    value = text(value)
    if value in DECISIONS:
        return DECISIONS[value]
    if value.startswith("skip_") and "marketing" in value:
        return "明显自家营销，未展开详情"
    return "按原记录判断（见摘要）" if value else "判断未记录"


def build_model(source, digest):
    warnings = []
    accounts_raw = source.get("brands") or []
    source_posts = source.get("posts") or []
    post_lookup = {p.get("id"): p for p in source_posts}
    slot_lookup = {(p.get("brandId"), p.get("position")): p for p in source_posts}
    accounts, posts = [], []
    for i, original in enumerate(accounts_raw, 1):
        pool, reason = pool_for(original)
        account = {k: original.get(k) for k in (
            "id", "brand", "account", "followersDisplay", "identity", "femaleFit",
            "status", "observedAt", "summary", "visualLimit", "sampleTier", "sameBrandAs", "priorMention")}
        account["id"] = account.get("id") or f"entry-{i}"
        account["brand"] = account.get("brand") or "主体未核"
        account.update(pool=pool, poolReason=reason,
                       profileUrl=safe_url(original.get("profileUrl")), positions=[])
        for pos in original.get("positions") or []:
            detail = post_lookup.get(pos.get("detailId")) or slot_lookup.get(
                (original.get("id"), pos.get("position")))
            card = {k: pos.get(k) for k in (
                "position", "title", "cardLikes", "pinned", "date", "tags",
                "decision", "detailId", "evidenceType")}
            card["href"] = safe_url(pos.get("href"))
            card["detailCounts"] = public_counts(pos.get("detailCounts"))
            card["windowStatus"] = normalize_window(detail or pos)
            if detail:
                card["detailId"] = detail.get("id")
                if card["date"] is None:
                    card["date"] = detail.get("dateDisplay")
                if card["tags"] is None:
                    card["tags"] = detail.get("tags")
                if card["detailCounts"] is None:
                    card["detailCounts"] = public_counts(detail.get("counts"))
            if not card["href"]:
                warnings.append(f'{account["id"]} 第{card["position"]}位缺有效链接')
            account["positions"].append(card)
        pending = sum(p.get("decision") == "pending" for p in account["positions"])
        if pending:
            warnings.append(f'{account["id"]} 有{pending}个位置判断待补；仅计已存位置，不视为判断完成')
        accounts.append(account)

    for original in source_posts:
        post = {k: original.get(k) for k in (
            "id", "brandId", "brand", "position", "observedAt", "title", "dateDisplay",
            "dateBasis", "decision", "evidenceType", "tags", "finding", "interpretation",
            "visualObservation", "readingScope", "promotionConfound", "boundary", "limits",
            "emotionHypothesis", "chainDecision")}
        post.update(url=safe_url(original.get("url")), counts=public_counts(original.get("counts")),
                    windowStatus=normalize_window(original), commentReadScope=comment_reads(original))
        post["dateBasis"] = post.get("dateBasis") or original.get("dateInterpretation")
        post["visualObservation"] = post.get("visualObservation") or original.get("visual")
        post["anonymousCommentSummary"] = anonymous_summary(
            original.get("commentsSummary") or original.get("commentSummary"))
        raw_comment_evidence = original.get("commentEvidence")
        comment_evidence = raw_comment_evidence if isinstance(raw_comment_evidence, dict) else {}
        post["commentBoundary"] = anonymous_summary(comment_evidence.get("boundary"))
        observations = raw_comment_evidence if isinstance(raw_comment_evidence, list) else comment_evidence.get("observations")
        post["anonymousCommentObservations"] = [anonymous_summary(item) for item in
            (observations if isinstance(observations, list) else []) if isinstance(item, str)]
        for key in ("commentsSummary", "commentSummary"):
            if original.get(key) is not None and not isinstance(original[key], str):
                warnings.append(f'{post["id"]} 的{key}非字符串，未透传')
        # No raw comments, commenter names, user URLs, screenshots or evidence text.
        posts.append(post)

    groups = {}
    ids_to_brands = {a["id"]: a["brand"] for a in accounts}
    for account in accounts:
        canonical = account.get("sameBrandAs") or account["brand"]
        canonical = ids_to_brands.get(canonical, canonical)
        key = re.sub(r"\s+", "", text(canonical)).casefold()
        group = groups.setdefault(key, {"brand": canonical, "accounts": []})
        group["accounts"].append(account)
    rank = {pool: i for i, pool in enumerate(POOLS)}
    groups = list(groups.values())
    for i, group in enumerate(groups, 1):
        group["id"] = f"brand-{i}"
        group["pool"] = min((a["pool"] for a in group["accounts"]), key=rank.get)

    all_cards = [p for a in accounts for p in a["positions"]]
    window_counts = {key: sum(p["windowStatus"] == key for p in all_cards) for key in WINDOWS}
    pool_counts = {pool: {
        "brandGroups": sum(g["pool"] == pool for g in groups),
        "accountRecords": sum(a["pool"] == pool for a in accounts),
        "cardPositions": sum(len(a["positions"]) for a in accounts if a["pool"] == pool),
    } for pool in POOLS}
    observed = sorted(text(x.get("observedAt")) for x in accounts + posts if x.get("observedAt"))
    skipped = sum((text(p.get("decision")).startswith("skip_") and
                   "marketing" in text(p.get("decision"))) or
                  p.get("decision") == "skip_own_campaign" for p in all_cards)
    confirmed = [p for p in posts if p["decision"] in CONFIRMED_FORMS and p["windowStatus"] == "inside"]
    if any(p["windowStatus"] == "conflict" for p in posts):
        warnings.append("存在时间字段冲突，已按待核处理")
    stats = {
        "brandGroups": len(groups), "entryRecords": len(accounts),
        "enteredAccounts": sum(bool(a["positions"]) for a in accounts),
        "cardPositions": len(all_cards), "detailOrDateRecords": len(posts),
        "marketingSkippedPositions": skipped, "pools": pool_counts,
        "positionWindowStatus": window_counts,
    }
    conclusions = []
    if skipped:
        frequency = "占主要部分" if skipped * 2 > len(all_cards) else "反复出现"
        conclusions.append(f"本轮冻结的前台位置中，自家商品营销{frequency}：{skipped}个位置被明确标为营销并略过详情，具体可见新品、功能种草、代言人／IP和销售活动。该计数包含补充与边界，未核细分类份额；它描述本轮所选入口，不代表平台总体，也不能换算为热点采用率。")
    if confirmed:
        labels = "；".join(f'{p["brand"]}《{p["title"]}》'
            + ("（#" + "、#".join(text(t) for t in p.get("tags") or [] if "翻跳" in text(t)) + "）"
               if any("翻跳" in text(t) for t in p.get("tags") or []) else "") for p in confirmed)
        conclusions.append("清楚的具名模板／公共形式采用个案：" + labels + "。实际标签与已读画面支持采用判断；单帖不能证明长期跟进快、持续领先或传播效果，未核音频等读取限制仍须保留。")
    else:
        conclusions.append("当前记录尚无同时具备明确公共形式判断与窗内标记的详情个案；不等于这些品牌从不跟进热点。")
    event_visual = [p for p in posts if p["decision"] == "verified_ambassador_event_visual_adaptation"]
    if event_visual:
        labels = "、".join(dict.fromkeys(text(p["brand"]) for p in event_visual))
        conclusions.append(f"边界补充中，{labels}展示了代言人具体事件向品牌吉祥物造型的适配；已读评论直接表达快跟感知。它不是跨独立品牌的公共模板证据，也不能据此实测跟进小时数、ROI或新增受众；代言资源与既有粉丝效应未分离。")
    ondine = next((g for g in groups if g["brand"] == "小奥汀" and len(g["accounts"]) > 1), None)
    if ondine and any(p["brand"] == "小奥汀" and p["decision"] == "verified_calendar_challenge_with_giveaway" for p in posts):
        main_account = next((a for a in ondine["accounts"] if a["pool"] == "main"), None)
        lower_account = next((a for a in ondine["accounts"] if a["pool"] == "low_followers"), None)
        if main_account and lower_account:
            conclusions.append(f'小奥汀两号在本次前十的内容侧重不同：{display(main_account["followersDisplay"])}粉账号连续眉笔／染眉膏种草，{display(lower_account["followersDisplay"])}粉品牌号另有万圣节有奖征集。品牌主体合并，账号职能分别看；这不证明长期分工，也不证明低粉号跟潮更快。')
    organized = [p for p in posts if p["decision"] == "platform_organized_campaign"]
    if organized:
        labels = "、".join(dict.fromkeys(text(p["brand"]) for p in organized))
        conclusions.append(f"{labels}的已读详情被记录为平台统一活动；共同标签或推广素材不能作为各品牌独立发现趋势的证据。")
    drama = [p for p in posts if p["decision"] in {
        "verified_drama_copromotion_not_public_template", "drama_commercial_collaboration"}]
    if drama:
        labels = "、".join(dict.fromkeys(text(p["brand"]) for p in drama))
        conclusions.append(f"{labels}的已读详情被记录为剧集商业联动；共同剧名标签不证明自主追逐公共模板或自然流量。")
    if any(p.get("promotionConfound") for p in posts):
        conclusions.append("赠奖、亲签或合作语境下，产品兴趣、求赠品和对具体表达的认同须分开；平台总评与有限已读反馈不能推导情绪价值或效果因果。")
    return {
        "schemaVersion": 1, "title": "年轻女性大众品牌｜本轮观察", "generatedAt": datetime.now(timezone.utc).isoformat(),
        "source": {"file": "session.json", "sha256": digest, "status": source.get("status"),
                   "startedAt": source.get("startedAt"), "finishedAt": source.get("finishedAt") or source.get("completedAt"),
                   "lastObservedAt": observed[-1] if observed else None,
                   "scope": source.get("scope") or {}},
        "privacy": "仅保留品牌／原帖资料、匿名评论概述和读取范围；不含逐条评论对象、评论者身份或原始快照。",
        "classificationRule": "账号分池优先原记录sampleTier；无位置为未入主页／未采集前十，旧帖／定位／5万显示边界单列。无位置不代表从未打开主页。品牌只出现一次，其各账号保留自身分池。",
        "statistics": stats, "conclusions": conclusions, "brandGroups": groups, "posts": posts,
        "followUpModel": [
            "先筛账号当前运营职能：比较同品牌各号的前台侧重，区分产品销售、代言／IP、品牌表达与用户活动；不以粉丝量单独决定入口。",
            "再排平台统一活动与商业合作：核实际标签、活动声明、共享素材和渠道关系，把协调传播与独立采用分开记录。",
            "最后做跨时点回访：用相同位置规则重复读取，核首发日期、首次采用时间及后续是否重复出现；证据足够后再讨论持续频率与跟进速度。",
        ],
        "chains": [{
            "fromBrand": chain.get("fromBrand"),
            "sourcePost": chain.get("sourcePost") or chain.get("fromPostId"),
            "tag": chain.get("tag") or chain.get("actualTag"),
            "url": safe_url(chain.get("url")),
            "openedAt": chain.get("openedAt") or chain.get("observedAt"),
            "screens": chain.get("screens"),
            "observations": chain.get("observations") or chain.get("result") or chain.get("results"),
            "interpretation": chain.get("interpretation"),
            "outcome": chain.get("outcome"),
        } for chain in source.get("chains") or []],
        "warnings": warnings,
    }


def counts_text(counts):
    if not counts:
        return "赞／藏／评未核"
    return f'赞 {display(counts.get("likes"))} · 藏 {display(counts.get("saves"))} · 总评 {display(counts.get("comments"))}'


def tags_text(tags):
    return "实际#未核" if tags is None else (" ".join("#" + text(t).lstrip("#") for t in tags) or "已读正文未见#")


def boundaries(model):
    stats = model["statistics"]
    windows = stats["positionWindowStatus"]
    return [
        f'展示的是各账号冻结的非置顶前台位置，未核日期{windows["unread"]}个；不称这些位置都是近10天作品。',
        "时间窗来自原记录判断；编辑时间不代替首发。相对日期保留原显示，未推算精确发布时间。",
        "主池、低粉补充、边界和未入主页／未采集前十分别报告。5万显示值不能证明严格大于5万；粉丝数不是大众品牌的定义。",
        "女性／年轻关联来自品类与公开表达，未测受众人口；艺人性别、可爱IP与柔和文案不能独立证明受众性别。",
        "卡片赞与详情赞藏评是不同读取位置的显示值；平台总评不等于已读评论数。未核值不填0。",
        "同品牌矩阵合并主体；同集团关系、营销合作、首屏出现与独立采用不是同一计数单位。",
    ]


def render_cards(account):
    rows = []
    for card in account["positions"]:
        detail = (f'<a href="#post-{esc(card["detailId"])}">已存详情</a>' if card.get("detailId") else "未展开")
        rows.append("<tr>" + "".join(f"<td>{cell}</td>" for cell in (
            esc(card["position"]), link(card["href"], card["title"] or "标题未记录"),
            esc(display(card["cardLikes"])), esc(display(card["date"])),
            esc(WINDOWS[card["windowStatus"]]), esc(decision_label(card["decision"])), detail)) + "</tr>")
    if not rows:
        return '<p class="muted">未记录主页位置；不得作为已完成10卡样本。</p>'
    return '<div class="tablewrap"><table><thead><tr><th>位置</th><th>作品</th><th>卡赞</th><th>日期原显</th><th>窗口</th><th>读取判断</th><th>详情</th></tr></thead><tbody>' + "".join(rows) + "</tbody></table></div>"


def render_html(model):
    stats, source = model["statistics"], model["source"]
    is_final = source["status"] in {"complete", "completed", "finished", "screening_complete"}
    status = "记录已结束" if is_final else "持续观察中的快照"
    windows = " · ".join(f'{label} {stats["positionWindowStatus"][key]}' for key, label in WINDOWS.items())
    intro = "".join(f"<li>{esc(item)}</li>" for item in model["conclusions"])
    boundary = "".join(f"<li>{esc(item)}</li>" for item in boundaries(model))
    follow_up = "".join(f"<li>{esc(item)}</li>" for item in model["followUpModel"])
    sections = []
    for pool, label in POOLS.items():
        groups_html = []
        for group in model["brandGroups"]:
            if group["pool"] != pool:
                continue
            accounts_html = []
            for account in group["accounts"]:
                info = "".join(f'<p><b>{esc(k)}：</b>{esc(v)}</p>' for k, v in (
                    ("观察摘要", account.get("summary")), ("目标关联", account.get("femaleFit")),
                    ("身份依据", account.get("identity")), ("分池理由", account.get("poolReason")),
                    ("旧记录去重说明", account.get("priorMention")),
                    ("画面边界", account.get("visualLimit"))) if v)
                accounts_html.append(f'<details class="account" id="account-{esc(account["id"])}"><summary>'
                    f'<strong>{esc(account.get("account") or account["brand"])}</strong>'
                    f'<span>{esc(display(account["followersDisplay"]))}粉 · {esc(POOLS[account["pool"]])} · '
                    f'{len(account["positions"])}个位置</span></summary><div class="accountbody">'
                    f'<p>{link(account["profileUrl"], "打开品牌主页")} · 观察于 {esc(moment(account.get("observedAt")))}</p>'
                    f'{info}{render_cards(account)}</div></details>')
            search = " ".join([text(group["brand"])] + [text(a.get("account")) for a in group["accounts"]])
            groups_html.append(f'<article class="brand" id="{esc(group["id"])}" data-search="{esc(search.lower())}">'
                               f'<h3>{esc(group["brand"])} <small>{len(group["accounts"])}条账号记录</small></h3>'
                               + "".join(accounts_html) + "</article>")
        metric = stats["pools"][pool]
        sections.append(f'<section class="pool" id="pool-{pool}"><h2>{label} '
                        f'<small>{metric["brandGroups"]}个品牌组归此层；{metric["accountRecords"]}条账号记录标此层</small></h2>'
                        + ("".join(groups_html) or '<p class="muted">当前无记录。</p>') + "</section>")
    detail_html = []
    for post in model["posts"]:
        read = post["commentReadScope"]
        reads = comment_reads_text(read)
        fields = [("日期", f'{display(post["dateDisplay"])}；{WINDOWS[post["windowStatus"]]}'),
                  ("日期依据／换算说明", post.get("dateBasis")),
                  ("原帖计数", counts_text(post["counts"])), ("实际标签", tags_text(post["tags"])),
                  ("读取判断", decision_label(post["decision"])), ("实际读取范围", post.get("readingScope")),
                  ("观察", post.get("finding") or post.get("interpretation")),
                  ("画面", post.get("visualObservation")), ("评论读取", reads),
                  ("匿名评论概述", post["anonymousCommentSummary"]), ("评论边界", post["commentBoundary"]),
                  ("匿名反馈片段，非独立人数", "；".join(post["anonymousCommentObservations"])),
                  ("赠奖／合作混杂", post.get("promotionConfound")),
                  ("解释假设，非结论", post.get("emotionHypothesis")), ("证据边界", post.get("boundary")),
                  ("其他限制", "；".join(map(text, post.get("limits") or [])))]
        body = "".join(f'<p><b>{esc(k)}：</b>{esc(v)}</p>' for k, v in fields if v)
        detail_html.append(f'<details class="post" id="post-{esc(post["id"])}"><summary>'
                           f'<strong>{esc(post["brand"])} · {esc(post["title"])}</strong>'
                           f'<span>{esc(WINDOWS[post["windowStatus"]])}</span></summary><div class="accountbody">'
                           f'<p>{link(post["url"], "打开原帖")} · {esc(moment(post["observedAt"]))}</p>{body}</div></details>')
    chain_html = "".join(f'<article class="chain"><h3>{esc(c.get("fromBrand"))} → {link(c.get("url"), "#" + text(c.get("tag")))}</h3>'
                         f'<p>{esc(c.get("observations"))}</p>'
                         + (f'<p><b>解释边界：</b>{esc(c["interpretation"])}</p>' if c.get("interpretation") else '')
                         + f'<p class="muted">实际前台页数：{esc(display(c.get("screens")))}</p></article>'
                         for c in model["chains"])
    warn = '<p class="warning">构建提醒：' + esc("；".join(model["warnings"])) + "</p>" if model["warnings"] else ""
    return f'''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(model['title'])}</title><style>
:root{{--ink:#183137;--muted:#607078;--accent:#006e68;--paper:#f3f6f4;--line:#d8e2de}}*{{box-sizing:border-box}}body{{margin:0;background:var(--paper);color:var(--ink);font:16px/1.7 system-ui,"Microsoft YaHei",sans-serif}}main{{max-width:1280px;margin:auto;padding:32px 28px 80px}}header{{padding:26px 0}}h1{{font-size:clamp(28px,4vw,44px);line-height:1.25;margin:12px 0}}h2{{font-size:23px;margin-top:36px}}h3{{font-size:19px;margin:0 0 12px}}small,.muted{{color:var(--muted);font-size:13px;font-weight:400}}a{{color:var(--accent);text-underline-offset:3px;overflow-wrap:anywhere}}.pill{{display:inline-block;padding:4px 12px;border-radius:99px;background:#d9ede7;color:#135c50;font-size:13px}}.stats{{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:18px 0}}.stat,.panel,.brand,.chain{{background:white;border:1px solid var(--line);border-radius:14px;padding:20px}}.stat strong{{font-size:30px;display:block}}.stat span{{font-size:13px;color:var(--muted)}}.panel{{margin:16px 0}}.panel ul{{margin:8px 0;padding-left:22px}}.toolbar{{position:sticky;top:0;background:#f3f6f4f2;padding:12px 0;z-index:2;display:flex;align-items:center;gap:18px;flex-wrap:wrap;border-bottom:1px solid var(--line)}}nav{{display:flex;gap:16px;flex-wrap:wrap}}input{{font:inherit;border:1px solid var(--line);background:white;border-radius:8px;padding:8px 12px;min-width:240px}}.brand{{margin:16px 0}}details{{border:1px solid var(--line);border-radius:9px;background:#fff;margin:9px 0;overflow:hidden}}summary{{cursor:pointer;padding:13px 16px;display:flex;justify-content:space-between;gap:12px;align-items:center}}summary::before{{content:'＋';color:var(--accent)}}details[open]>summary::before{{content:'−'}}summary strong{{flex:1}}summary span{{font-size:13px;color:var(--muted)}}.accountbody{{padding:0 18px 18px}}.accountbody p{{margin:8px 0}}.tablewrap{{overflow:auto;margin-top:18px}}table{{border-collapse:collapse;width:100%;min-width:790px;font-size:13px}}th,td{{padding:10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}}th{{background:#edf4f0;white-space:nowrap}}td:nth-child(2){{min-width:220px;max-width:390px}}.warning{{padding:12px;background:#fff0d0;border-radius:8px}}.post summary{{background:#fafffd}}footer{{margin-top:35px;font-size:13px;color:var(--muted)}}[hidden]{{display:none!important}}@media(max-width:700px){{main{{padding:16px 12px 50px}}.stats{{grid-template-columns:repeat(2,1fr)}}summary{{align-items:flex-start;flex-wrap:wrap}}summary span{{width:100%;margin-left:24px}}.brand,.panel{{padding:14px}}}}
</style></head><body><main><header><span class="pill">{status}</span><h1>{esc(model['title'])}</h1>
<p>沿新品牌入口看公开表达，区分商品营销、借词与具体公共形式。</p>
<p class="muted">开始：{esc(moment(source['startedAt']))} · 最新已存观察：{esc(moment(source['lastObservedAt']))}<br>生成：{esc(moment(model['generatedAt']))}；生成时间不等于观察截止。</p></header>
<section class="panel"><h2 style="margin-top:0">当前可以说什么</h2><ul>{intro}</ul></section>
<div class="stats"><div class="stat"><strong>{stats['brandGroups']}</strong><span>去重品牌主体／尝试入口</span></div><div class="stat"><strong>{stats['enteredAccounts']} / {stats['entryRecords']}</strong><span>有主页位置／全部账号记录</span></div><div class="stat"><strong>{stats['cardPositions']}</strong><span>前台位置，含补充与边界</span></div><div class="stat"><strong>{stats['detailOrDateRecords']}</strong><span>详情／核日期记录</span></div></div>
<section class="panel"><h2 style="margin-top:0">证据边界</h2><ul>{boundary}</ul><p class="muted">位置时间状态：{esc(windows)}</p></section>{warn}
<section class="panel"><h2 style="margin-top:0">下一步验证顺序</h2><ol>{follow_up}</ol><p class="muted">这是后续研究建议；本轮尚未进行跨时点回访。</p></section>
<div class="toolbar"><nav>{''.join(f'<a href="#pool-{key}">{value}</a>' for key, value in POOLS.items())}<a href="#details">详情</a></nav><label>筛选品牌 <input id="search" type="search" placeholder="输入品牌或账号名"></label></div>
<p class="muted">{esc(model['classificationRule'])} 展开账号查看其实际保存的位置；没有详情的卡片不补写日期、标签或评论。</p>
{''.join(sections)}<section id="details"><h2>详情与日期核查</h2>{''.join(detail_html) or '<p>尚无详情记录。</p>'}</section>
<section id="chains"><h2>实际走过的标签支线</h2>{chain_html or '<p class="muted">尚未保存标签支线。</p>'}</section>
<footer><a href="curated.json">匿名整理数据</a> · <a href="README.md">口径与复现</a><br>源文件SHA-256：{esc(source['sha256'])}<br>{esc(model['privacy'])}</footer></main>
<script>document.getElementById('search').addEventListener('input',e=>{{const q=e.target.value.trim().toLowerCase();document.querySelectorAll('.brand').forEach(el=>el.hidden=!el.dataset.search.includes(q));}});document.addEventListener('click',e=>{{const a=e.target.closest('a[href^="#post-"]');if(a){{const target=document.getElementById(a.getAttribute('href').slice(1));if(target)target.open=true;}}}});</script></body></html>'''


def render_readme(model):
    s, stats = model["source"], model["statistics"]
    lines = ["# 年轻女性大众品牌｜本轮观察", "", f"状态：`{s['status']}`。最新已存观察：{moment(s['lastObservedAt'])}。", "",
             "[打开报告](index.html) · [匿名整理数据](curated.json)", "", "## 当前发现", ""]
    lines += ["- " + item for item in model["conclusions"]]
    lines += ["", "## 下一步验证顺序", ""]
    lines += [f"{i}. {item}" for i, item in enumerate(model["followUpModel"], 1)]
    lines += ["", "以上为后续研究建议；本轮尚未进行跨时点回访。"]
    lines += ["", "## 读取范围", "", f"去重品牌主体／尝试入口 {stats['brandGroups']}；账号尝试记录 {stats['entryRecords']}；有主页位置 {stats['enteredAccounts']}；前台位置 {stats['cardPositions']}；详情／核日期记录 {stats['detailOrDateRecords']}。", "",
              "| 分池 | 品牌组归属数 | 该池账号记录 | 该池前台位置 |", "|---|---:|---:|---:|"]
    for pool, label in POOLS.items():
        count = stats["pools"][pool]
        lines.append(f"| {label} | {count['brandGroups']} | {count['accountRecords']} | {count['cardPositions']} |")
    lines += ["", model["classificationRule"], "", "## 证据边界", ""]
    lines += ["- " + item for item in boundaries(model)]
    lines += ["", "位置时间状态：" + "；".join(f"{WINDOWS[k]} {v}" for k, v in stats["positionWindowStatus"].items()) + "。", "",
              "## 数据与隐私", "", model["privacy"], "", "`counts.comments`仅为原帖显示总评；`commentReadScope`仅保留原记录明确的已读数字。文字阅读范围原样另列，不从总评或容器数推算已读人数。", "",
              "GitHub私有仓库的交付包仅包含报告HTML、本文档、匿名整理快照`curated.json`与生成器`build_report.py`。原始`session.json`、AX快照和原始评论身份只用于本地审计，不随交付包上传。", "",
              f"匿名快照保留的本地原始session SHA-256：`{s['sha256']}`。这是私有审计源的摘要，不是`curated.json`文件摘要。", "",
              "## 交付快照复现", "", "在下载的交付包目录内运行；仅需Python标准库，不需要原始session或网络。", "",
              "```text", "python build_report.py --from-curated curated.json --check",
              "python build_report.py --from-curated curated.json --output-dir rebuilt", "```", "",
              "该模式直接使用匿名模型生成HTML与README，并执行结构、链接、计数与隐私字段校验；不重新采集、判池、统计或再次脱敏。保留快照的生成时间、观察时间和研究状态，重新渲染不代表重新观察，也不会自动把进行中快照改为已结束。", "",
              "## 本地审计流程", "", "仅在持有未随交付包上传的原始session的本地目录使用：", "", "```text",
              "python build_report.py --check", "python build_report.py", "```", "",
              "默认读取生成器旁的`session.json`；可用`--input`指定其他原始文件，不能与`--from-curated`同时使用。`--check`仅在内存生成和校验，不写文件；普通构建输出`index.html`、`README.md`和`curated.json`，可用`--output-dir`指定目录。原始session不会被修改。", ""]
    if model["warnings"]:
        lines += ["## 构建提醒", ""] + ["- " + item for item in model["warnings"]] + [""]
    return "\n".join(lines)


class DocumentCheck(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids, self.duplicates, self.hrefs = set(), [], []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            if attrs["id"] in self.ids:
                self.duplicates.append(attrs["id"])
            self.ids.add(attrs["id"])
        if "href" in attrs:
            self.hrefs.append(attrs["href"])


def validate(model, document):
    parser = DocumentCheck()
    parser.feed(document)
    errors = ["duplicate HTML id: " + value for value in parser.duplicates]
    for href in parser.hrefs:
        if href.startswith("#") and href[1:] not in parser.ids:
            errors.append("unresolved anchor: " + href)
        elif not href.startswith("#") and href not in {"curated.json", "README.md"} and not safe_url(href):
            errors.append("invalid href: " + href)
    accounts = [a for group in model["brandGroups"] for a in group["accounts"]]
    ids = [a["id"] for a in accounts]
    if len(ids) != len(set(ids)):
        errors.append("duplicate account record IDs")
    post_ids = [p["id"] for p in model["posts"]]
    if len(post_ids) != len(set(post_ids)):
        errors.append("duplicate detail record IDs")
    if sum(len(a["positions"]) for a in accounts) != model["statistics"]["cardPositions"]:
        errors.append("card count mismatch")
    for post in model["posts"]:
        if post["brandId"] not in ids:
            errors.append("detail references missing account: " + text(post["id"]))
    # Whitelisted construction must not accidentally regain these source objects.
    serialized = json.dumps(model, ensure_ascii=False)
    for forbidden in ('"cardText":', '"commentEvidence":', '"commenter":', '"username":', '"rawText":', '"evidenceFile":'):
        if forbidden in serialized:
            errors.append("privacy field leaked: " + forbidden)
    json.loads(serialized)
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    inputs = parser.add_mutually_exclusive_group()
    inputs.add_argument("--input", type=Path, default=ROOT / "session.json", help="local raw session (default: beside this script)")
    inputs.add_argument("--from-curated", type=Path, help="render a delivered anonymous model; never read the raw session")
    parser.add_argument("--output-dir", type=Path, default=ROOT)
    parser.add_argument("--check", action="store_true", help="render and validate in memory, write nothing")
    args = parser.parse_args()
    try:
        if args.from_curated:
            model, input_digest = read_curated(args.from_curated)
            input_kind = "curated"
        else:
            source, input_digest = read_source(args.input)
            model = build_model(source, input_digest)
            input_kind = "session"
        document, readme = render_html(model), render_readme(model)
        errors = validate(model, document)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(json.dumps({"passed": False, "errors": [str(exc)]}, ensure_ascii=False))
        return 1
    if errors:
        print(json.dumps({"passed": False, "errors": errors}, ensure_ascii=False))
        return 1
    if not args.check:
        args.output_dir.mkdir(parents=True, exist_ok=True)
        for name, body in (("index.html", document), ("README.md", readme),
                           ("curated.json", json.dumps(model, ensure_ascii=False, indent=2) + "\n")):
            target = args.output_dir / name
            temporary = target.with_suffix(target.suffix + ".tmp")
            temporary.write_text(body, encoding="utf-8")
            temporary.replace(target)
    print(json.dumps({"passed": True, "mode": "check_only" if args.check else "written",
                      "inputKind": input_kind, "inputSha256": input_digest,
                      "sourceSha256": model["source"]["sha256"], "statistics": model["statistics"],
                      "warnings": model["warnings"], "outputDirectory": str(args.output_dir.resolve())}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
