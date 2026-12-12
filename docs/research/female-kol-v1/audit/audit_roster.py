#!/usr/bin/env python3
"""从在在女性 KOL V1 的固定主名录重建目标站 CSV。只读 Markdown，无需联网或第三方库。"""

import argparse
import csv
import hashlib
import io
import re
from collections import Counter
from pathlib import Path
from statistics import median
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
SOURCE = Path("docs/research/female-kol-v1/KOL_ROSTER.md")
SHA256 = "34fa09555d098bd3428a5119198966ed3a2360ca3ca29d8dc870d258b74a57bc"
COMMIT = "4ffe9e881ad2b3aebc77ec5d328f89bdd8a8163a"
ORIGIN = f"https://github.com/lee164d/zaizai/blob/{COMMIT}/{SOURCE.as_posix()}"
BATCH = "2026-12-04"
LINK = re.compile(r"\[([^\]]+)\]\((https?://[^)]+)\)")
AUTHOR = re.compile(r"\*\*(\d\d) · (.+?)\*\*\s*(.+?)。(小红书|Instagram)\s*([\d.]+)\s*万\s*粉。(.+)")
WHEN = re.compile(r"(\d+月\d+日|(?:\d+|两|三|六)天前?|昨晚|昨天\d+:\d+|\d+小时前?)")
CAROUSELS = {"19b", "20a", "20b"}

# 独立手工核读的“作品键 → 秒”对照。程序从原记录另行抽取，不从此表向 CSV 填值。
CHECK_SECONDS = {
    "01a": 11, "01b": 13, "02a": 9.3, "03a": 10, "03b": 11.3,
    "15a": 59.5, "15b": 11.2, "16a": 134.4, "16b": 130, "17a": 58.5,
    "17b": 15.5, "18a": 63.6, "18b": 80.3, "19a": 10.1, "25a": 64.5,
    "25b": 83.1, "26a": 74.3, "26b": 63.4, "27a": 14, "27b": 14.2,
    "28a": 35.9, "28b": 33.5, "29a": 106.9, "29b": 82.1, "30a": 27.2, "30b": 11,
}

# 人工分析。前两或三项按作品链接顺序给出可试的表演，末项为作者层面的外推限制。
NOTES = {
    "01": ("让女主在同一机位露出第二种状态", "在靠近后留一拍，让观众看清两者的距离", "朋友相拥与熟粉解读都可能贡献笑点，猫不必求抱"),
    "02": ("女主与猫意外对视后各自停一下", "让一个细小选择显示在在记得她的习惯", "从她自己在意的小事进入情境", "朋友可开口说明饮食禁忌，猫需要现场可感知的线索，三帖时长不可互借"),
    "03": ("前后镜保留手势方向，变化落在眼神上", "用姿态转折替代解释台词", "妆造和音乐可独立带来新鲜感，无法证明照应感"),
    "04": ("从女主自己设法过完工作日拍起", "用冬季随身物件让不便可见", "观众记得职场梗或道具，也可能没记住关系"),
    "05": ("用一次迟疑交代她想靠近又顾及别人", "用同桌间的距离显示边界变化", "同辈排位焦虑不宜改成猫争宠"),
    "06": ("一个双方都熟悉的小动作可以交代默契", "让旧物触发她自己的偏好", "跟梗和怀旧依赖共同记忆，陌生人可能看不懂"),
    "07": ("道具先动，女主循动静看过去", "让视线落点揭示她是否发现变化", "方言或感情冲突可能承担笑点，须另检无声可读性"),
    "08": ("把听不懂时的停顿留给女主", "让她先以手势表达自己的选择", "粤语误会与固定搭档贡献未知，无法据此推断国内普遍需求"),
    "09": ("用灯光变化提示她注意到什么", "用一处色彩帮助辨认她喜欢的物件", "穿搭展示的回报可完全来自视觉变化"),
    "10": ("先让观众认出女主，再给表情反差", "保留轮廓和姿态，减少身份漂移", "已有认不出本人的反馈，不能用换脸制造惊喜"),
    "11": ("让另一位参与者的存在从画面运动中显露", "试一次独自完成动作的对照", "掌镜关系、外貌和变妆均可吸引注意，需拆开观察"),
    "12": ("用家人同步的小动作检验默契能否被读到", "让一个道具在末拍改变预期", "群体参与和奇装道具可能各自成立，尚缺猫的必要性"),
    "13": ("先给物件质感，再给她触碰后的反应", "用声音提示材质变化", "食欲与声音本身有吸引力，无法推定陪伴需求"),
    "14": ("用准备动作表达她先顾及别人", "让她选择一次省力的做法", "观众对早起和省力有分歧，避免把劳累当成体贴的门槛"),
    "15": ("把道具变化和女主发愣的反应放在一起", "用站位变化说明谁在配合谁", "朋友扮执事涉及服从关系，在在只做力所能及的一步"),
    "16": ("只借停顿后重复动作的节奏", "试用手势配合女主反应", "长段表演依赖发音与文化语境，不能据此估算无对白短片效果"),
    "17": ("让日常空间中的角色分工短暂互换", "留出认真准备与意外结果的间隔", "首帖含联合赞助，亲子关系和儿童表现另有吸引力"),
    "18": ("让两者在同一件事中各完成一小步", "她终于坐下的那一下可以成为结尾", "房屋尺度吸引大量评论，家庭劳动与初职生活背景不同"),
    "19": ("旁观者屏息可作在场反应对照", "只取姿态与场景的对应关系", "观赛依赖亲属关系，另一帖有熟悉角色加成且为轮播"),
    "20": ("用等待时的表情交代她想做的事", "借末张同框光线与距离", "两帖只支持静态构图和近作供给，手势时序来自另一平台"),
    "21": ("在熟悉的家庭任务里留一次意外反应", "给第一口后的真实表情留时间", "口语和文化识别可能贡献记忆点"),
    "22": ("观察两个角色怎样轮流接住动作", "让女主短暂入戏后回到日常状态", "均属共创，戏剧腔和搭档贡献无法单独分开"),
    "23": ("让家常配菜显露她的口味", "借第一口意外时的细小反应", "可口和待客感都可能成为观看原因，与猫是否补位无直接联系"),
    "24": ("把和好藏在一起做早饭的动作里", "用桌边位置呈现谁给谁留地方", "多人共餐自带家庭语境，双人同框仍需交代前因"),
    "25": ("同一动作配两种回应，测试她愿不愿意接力", "通过克制的身体反应表现口是心非", "家庭成员能理解挑战规则，持续要求猫配合会改变角色边界"),
    "26": ("用材料质感或现场声音提示变化", "先让她缩肩，让观众自己理解冷", "口头节奏和品牌合作均需分开看，英语表演不能代表韩国本地偏好"),
    "27": ("用两者站位和视线说明各自看见了什么", "同一件道具试两种不同反应", "作者在墨西哥生活，西语语境不能直接外推韩国或中国受众"),
    "28": ("同一动物保持体型与五官，变化落在外部", "保留等待时的眼神和自然姿势", "美容师对狗操作，动物是被照顾者，与猫主动补位的方向相反"),
    "29": ("让女主的佯装在一瞬间露馅", "用停步与站姿先交代角色意图", "长段角色表演依赖人物设定，第二帖带商业标识"),
    "30": ("用外物改变观众读法，保留动物原本的脸", "保留完整身体和支点，仅以一次小动作传意", "狗的动作被读成闹脾气，无法证明猫的因果作用或真实意图"),
}


def require(ok, note):
    if not ok:
        raise ValueError(note)


def source_file():
    for base in (Path.cwd(), *ROOT.parents):
        if (base / SOURCE).is_file():
            return base / SOURCE
    raise FileNotFoundError("请用 --source 指定 V1 的 KOL_ROSTER.md")


def post_id(url):
    parsed = urlsplit(url)
    match = re.fullmatch(r"/(explore|reel|p)/([a-zA-Z0-9_-]+)/?", parsed.path)
    require(match and parsed.scheme == "https", f"作品地址异常 {url}")
    host = "www.xiaohongshu.com" if match[1] == "explore" else "www.instagram.com"
    require(parsed.hostname == host, f"域名与作品路径不符 {url}")
    return host, match[2]  # 同一 IG 短码的 /reel/ 与 /p/ 合并，短码区分大小写。


def metrics(code, text):
    text = re.sub(r"\s+", "", text.split("[本人主页]")[0])
    if code == "01":
        text = text.split("12月4日核到两条独立非置顶短视频。")[1]  # 核验日
    if code == "20":
        text = text.split("机构主页和本人一致署名核到Instagram。")[1]  # 排除 TikTok 入口
    parts = WHEN.split(text)
    for date, block in zip(parts[1::2], parts[2::2]):
        first = block.split("。", 1)[0]  # 不取后面的评论赞或再次提到的时长
        likes = re.search(r"[\d,.]+万?\+?赞", first)
        seconds = re.findall(r"(\d+(?:\.\d+)?)秒", first)
        require(likes and len(seconds) <= 1, f"{code} 作品时间或点赞待核")
        yield date, likes[0], seconds[0] if seconds else ""


def classify(seconds, carousel):
    if not seconds:
        flag = "不适用" if carousel else "待核"
        return flag, flag
    require(not carousel, "轮播不填写整条视频秒数")
    value = float(seconds)
    return ("是" if 5 <= value <= 9 else "否", "是" if value < 15 else "否")


def extract(source):
    text = source.read_text(encoding="utf-8")
    require(hashlib.sha256(text.encode()).hexdigest() == SHA256, "主名录与固定版不同，请先核对来源")
    lines = list(enumerate(text.splitlines(), 1))
    paths = {m[1]: (i, m[2], m[3]) for i, line in lines
             if (m := re.match(r"\| (\d\d) \| \[[^\]]+\]\(([^)]+)\) \| (.+)", line))}
    require(paths.keys() == NOTES.keys(), "逐人发现路径与主创表不符")
    market = ""
    for i, line in lines:
        if line.startswith("## 逐人发现"):
            break
        if line.startswith("## "):
            market = line[3:]
        m = AUTHOR.match(line)
        if not m:
            continue
        code, name, lane, site, fans, body = m.groups()
        path_no, profile, discovery = paths[code]
        links = LINK.findall(body)
        require(links[0] == ("本人主页", profile), f"{code} 本人主页两处不一致")
        host = "www.xiaohongshu.com" if site == "小红书" else "www.instagram.com"
        require(urlsplit(profile).hostname == host, f"{code} 主页站点不符")
        handle = urlsplit(profile).path.strip("/").split("/")[-1]
        works = [(title, url) for title, url in links[1:] if title != "发现来源"]
        data = list(metrics(code, body))
        require(len(works) == len(data) == len(NOTES[code]) - 1, f"{code} 作品与观察记录未能逐一匹配")
        for j, ((title, url), (date, likes, seconds)) in enumerate(zip(works, data)):
            key = code + "abc"[j]
            require(post_id(url)[0] == host, f"{key} 跨站混入")
            carousel = key in CAROUSELS
            if carousel:
                require("轮播" in body, f"{key} 缺轮播依据")
                medium = "轮播"
            elif seconds:
                medium = "视频（标秒）"
            elif "两个独立视频" in discovery:
                medium = "视频（发现路径明示）"
            elif "/reel/" in url:
                medium = "Reel（链接）"
            else:
                medium = "未细分"
            prototype, short = classify(seconds, carousel)
            yield {
                "作品键": key, "编号": code, "国家（名录分组）": market, "主创": name, "赛道": lane,
                "目标站": site, "主页标识": handle, "本人主页": profile, "粉丝显示": fans + "万",
                "作品短名": title, "作品链接": url, "发布显示": date, "点赞显示": likes,
                "媒介依据": medium, "本条时长明示": "是" if seconds else "否", "时长秒": seconds,
                "5–9秒（含端点）": prototype, "严格短于15秒": short,
                "时间缺口": "仅月日" if "月" in date else "仅相对时间",
                "名录定档": BATCH, "观察批次": "沿用复核" if code in {"11", "12"} else "当轮新增",
                "可试动作（逐帖判断）": NOTES[code][j], "迁移限制（逐人判断）": NOTES[code][-1],
                "原始记录": f"{ORIGIN}#L{i}", "发现路径": f"{ORIGIN}#L{path_no}",
            }


def validate(rows):
    by_key = {r["作品键"]: r for r in rows}
    counts = Counter(r["编号"] for r in rows)
    require(counts == {k: 3 if k == "02" else 2 for k in NOTES}, "创作者或作品计数错误")
    require(len({r["本人主页"] for r in rows}) == 30, "主页重复")
    require(post_id("https://www.instagram.com/p/Abc/") == post_id("https://www.instagram.com/reel/Abc/?s=1"),
            "同一作品不同路径未合并")
    require(Counter(r["时间缺口"] for r in rows) == {"仅月日": 4, "仅相对时间": 57}, "发布日期不完整性核对失败")
    ids = {post_id(r["作品链接"]) for r in rows}
    require(len(ids) == len(by_key) == len(rows) == 61, "目标站作品重复或遗漏")
    require(("www.instagram.com", "DgHt1V4IVzk") not in ids, "日记补证混入")
    require(Counter(r["目标站"] for r in rows) == {"小红书": 21, "Instagram": 40}, "目标站分母异常")
    require(Counter(r["观察批次"] for r in rows) == {"当轮新增": 57, "沿用复核": 4}, "批次分母异常")
    known = {k: float(r["时长秒"]) for k, r in by_key.items() if r["时长秒"]}
    require(known == CHECK_SECONDS, "提取秒数与独立手工核读不一致")
    require({k for k, r in by_key.items() if r["媒介依据"] == "轮播"} == CAROUSELS, "轮播分类异常")
    require(by_key["11a"]["点赞显示"] == "1.3万赞" and by_key["20a"]["点赞显示"] == "1.8万赞", "评论赞或站外赞混入")
    require(Counter(r["5–9秒（含端点）"] for r in rows) == {"否": 26, "待核": 32, "不适用": 3}, "时长状态异常")
    require([classify(x, False) for x in ("5", "9", "9.3", "15")] ==
            [("是", "是"), ("是", "是"), ("否", "是"), ("否", "否")], "边界分类错误")
    short = [k for k, s in known.items() if s < 15]
    require(short == "01a 01b 02a 03a 03b 15b 19a 27a 27b 30b".split(), "短片清单异常")
    print(f"{len(counts)} 位主创，{len(ids)} 条目标帖。时长明示 {len(known)} 条，涉及 {len({k[:2] for k in known})} 人。")
    for market in ("中国", "日本", "韩国"):
        batch = [r for r in rows if r["国家（名录分组）"] == market]
        print(market, len(batch), "条", "明示", sum(bool(r["时长秒"]) for r in batch),
              "待核", sum(r["严格短于15秒"] == "待核" for r in batch),
              "轮播", sum(r["媒介依据"] == "轮播" for r in batch))
    print("严格短于 15 秒", *short)
    print("最短", min(known.values()), "中位", median(known.values()), "超过 30 秒", sum(s > 30 for s in known.values()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="固定版 KOL_ROSTER.md")
    parser.add_argument("--out", type=Path, default=ROOT / "KOL_EVIDENCE.csv")
    parser.add_argument("--check", action="store_true", help="只读核对现有 CSV")
    args = parser.parse_args()
    source = args.source or source_file()
    require(args.out.resolve() != source.resolve(), "输出不可覆盖主名录")
    rows = list(extract(source))
    validate(rows)
    output = io.StringIO(newline="")
    writer = csv.DictWriter(output, fieldnames=list(rows[0]), lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    encoded = output.getvalue().encode("utf-8-sig")
    if args.check:
        require(args.out.read_bytes().replace(b"\r\n", b"\n") == encoded, "CSV 与重建结果不同")
        print("已核对全部字段及 UTF-8 BOM。")
    else:
        args.out.write_bytes(encoded)


if __name__ == "__main__":
    main()
