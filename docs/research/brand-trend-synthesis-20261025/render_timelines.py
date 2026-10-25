"""Render or check TIMELINES.md using only the adjacent audit JSON."""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
AUDIT = HERE / "repeated-observations-audit.json"
TZ = timezone(timedelta(hours=8))


def read(path: Path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def clock(value: str) -> str:
    return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(TZ).strftime("%m-%d %H:%M:%S")


def counters(record: dict) -> str:
    return "／".join("未读" if record["counts"][k] is None else str(record["counts"][k]) for k in ("likes", "saves", "comments"))


def complete(case: dict) -> list[dict]:
    return [o for o in case["observations"] if o["scope"] == "post detail" and all(o["counts"][k] is not None for k in ("likes", "saves", "comments"))]


def signed_delta(a: dict, b: dict) -> str:
    return "／".join(f"{b['counts'][k] - a['counts'][k]:+d}" for k in ("likes", "saves", "comments"))


def source_link(record: dict) -> str:
    return f"`{record['sourceFile']}` `{record['jsonPointer']}`"


def render() -> str:
    audit = read(AUDIT)
    cases = audit["cases"]
    observations = [o for case in cases for o in case["observations"]]
    repeated = [case for case in cases if len(complete(case)) >= 2]
    mixed = [case for case in cases if len(complete(case)) == 1 and any(o["scope"] == "profile card" for o in case["observations"])]
    all_full = sum(len(complete(case)) for case in cases)
    lines = [
        "# 同帖重复观测：已有的时间维度",
        "",
        f"审计已有文件中的 **{len(cases)} 个原帖、{len(observations)} 次记录读取**，其中 {all_full} 次包含完整详情赞藏评，{len(repeated)} 帖有重复完整详情读数。这是历史记录审计，**不是本次新增浏览 {len(observations)} 次**。主页卡片、未加载计数及重复未变读数均保留，汇总转录不增计。",
        "",
        "以下时间全部为 **2026 年北京时间（UTC+8）**；数字顺序为 **赞／藏／评**。净变化只是最早与最晚完整详情累计计数之差。",
        "",
        "## 同口径完整详情",
        "",
        "| 原帖 | 最早完整详情读取：时间；赞／藏／评 | 最晚完整详情读取：时间；赞／藏／评 | 净变化 | 可以说 | 不可以说 |",
        "|---|---|---|---|---|---|",
    ]
    meanings = {
        "6ad5adb1000000002f0336c6": ("跨轮仍有累计互动增长。", "据编辑日期判断最早跟进，或把当前标签回填首发。"),
        "6ad6ece00000000028026eb4": ("早期至后续读取累计数增加；也保留了同数回访。", "从稀疏采样精确定位起爆时刻，或将间隔不同的增量直接比快慢。"),
        "6ad6125e000000002f03366c": ("两次详情读取之间赞藏评均增加。", "把编辑日期当首发，或把增长归因于跟热点。"),
        "6ad89685000000003101f2d2": ("该帖确有小幅累计增加；后两次藏评不变。", "把含抽奖的互动当作纯自然认可，或仅据低值否定该趋势。"),
        "6ad1bfe6000000001b030e4f": ("实际保存的赞数下降，后两次详情数相同。", "据此认定内容衰退、撤赞原因或没有新增曝光。"),
    }
    for case in repeated:
        reads = complete(case)
        first, last = reads[0], reads[-1]
        yes, no = meanings[case["nativeId"]]
        lines.append(f"| [{case['brand']} · {case['work']}]({case['canonicalUrl']}) | {clock(first['observedAt'])}；{counters(first)} | {clock(last['observedAt'])}；{counters(last)} | {signed_delta(first,last)} | {yes} | {no} |")
    vip = next(c for c in cases if c["brand"] == "88VIP")
    vip_full = complete(vip)
    vip_card = next(o for o in vip["observations"] if o["scope"] == "profile card")
    unchanged = []
    for case in cases:
        reads = complete(case)
        for a, b in zip(reads, reads[1:]):
            if a["counts"] == b["counts"]:
                unchanged.append(f"{case['brand']}两次 {counters(a)}")
    lines += [
        "",
        f"88VIP 的中途主页另读到 {vip_card['counts']['likes']} 赞，形成 **{vip_full[0]['counts']['likes']}（详情）→{vip_card['counts']['likes']}（主页）→{vip_full[-1]['counts']['likes']}（详情）**。不抹平下降，也不判定是撤赞、缓存、平台校正还是记录误差。{'与'.join(unchanged)}，均是有时间记录的无变化回访。",
        "",
        "## 主页到详情：单列，不合并计量口径",
        "",
        "| 原帖 | 较早主页读取 | 后续完整详情读取 | 可说／不可说 |",
        "|---|---|---|---|",
    ]
    for case in mixed:
        first = min((o for o in case["observations"] if o["scope"] == "profile card"), key=lambda o:o["observedAt"])
        last = complete(case)[-1]
        lines.append(f"| [{case['brand']} · {case['work']}]({case['canonicalUrl']}) | {clock(first['observedAt'])}；{first['counts']['likes']}赞，藏评未读 | {clock(last['observedAt'])}；{counters(last)} | 有两次可核读数；但只有一次完整详情，不能补造早期藏评或并入上表净变化。 |")

    versions = sorted(
        (v for v in audit["tagVersionEvidence"] if v["nativeId"] == "6ad5adb1000000002f0336c6"),
        key=lambda v: v["observedAt"],
    )
    assert len(versions) >= 2, "Expected at least two saved JOY tag versions"
    before, after = versions[0], versions[-1]
    old_tags, new_tags = before["tags"], after["tags"]
    additions = [tag for tag in new_tags if tag not in old_tags]
    assert additions, "Expected a source-backed JOY tag addition"
    lines += [
        "",
        "## JOY：同一帖的实际标签也在变化",
        "",
        "| 读取时点 | 当时可核实的正文标签 | 原始证据 |",
        "|---|---|---|",
        f"| {clock(before['observedAt'])} | {'、'.join(old_tags)} | {source_link(before)}；`tags` 与 `raw` 相符 |",
        f"| {clock(after['observedAt'])} | 保留此前 {len(old_tags)} 个，另出现 **{'、'.join(additions)}**；共 {len(new_tags)} 个 | {source_link(after)}；`visibleAX` 正文标签区，紧接日期与评论总数之前 |",
        "",
        f"后一次页面显示“{after['dateDisplay']}”。可说的是：**两次读取之间，同帖可见标签集合发生变化**；不能确定新增标签的具体时刻，也不能断言全部变化均发生在所显示的编辑时刻。当前标签不应被回填到首次发布或较早观察记录。",
        "",
        "## 证据索引与边界",
        "",
        "[完整机器可读审计](repeated-observations-audit.json) 保留每次 UTC／北京时间、原始文件、JSON 指针、读取范围和缺失值，并在 `tagVersionEvidence` 中保存两次标签版本的必要字段及原文摘录。下列来源路径是溯源标识，统一对应 source-manifest。",
        "",
        "进入本目录执行 `python render_timelines.py` 可重建本文，执行 `python render_timelines.py --check` 可检查页面是否过时。[生成脚本](render_timelines.py)只读取同目录审计 JSON，不依赖原始观察文件或本机目录结构。",
        "",
        "| 原帖 | 最早完整详情来源 | 最晚完整详情来源 |",
        "|---|---|---|",
    ]
    for case in cases:
        reads = complete(case)
        lines.append(f"| {case['brand']} · {case['work']} | {source_link(reads[0])} | {source_link(reads[-1])} |")
    lines += [
        "",
        "现有数据已经支持少数同帖的跨日回访，不应概括为“完全没有时间序列”。它尚不是固定间隔、统一帖龄、覆盖全部品牌和趋势的面板；公开赞藏评不是曝光人数、自然流量或因果效果。本页不拟合预测，也不排名最快跟进品牌。",
        "",
    ]
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail if TIMELINES.md differs from the adjacent audit JSON.")
    args = parser.parse_args()
    target = HERE / "TIMELINES.md"
    expected = render()
    if args.check:
        if not target.exists() or target.read_text(encoding="utf-8") != expected:
            parser.exit(1, "TIMELINES.md is missing or stale. Run python render_timelines.py.\n")
        print("TIMELINES.md is current; source is the adjacent audit JSON only.")
    else:
        target.write_text(expected, encoding="utf-8")
        print(target)
