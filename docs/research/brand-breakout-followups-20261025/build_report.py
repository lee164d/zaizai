"""Render the evidence appendix from anonymized live-read records."""
import argparse
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def display(p, key):
    value = p.get(key)
    if value is None:
        return p.get(key + 'Display', '未显示／未核')
    return str(value)


def render(data):
    out = ['# 品牌跟进爆款：逐帖证据', '',
           '本页由cases.json生成。当前读数与日期原显示分别保存；编辑日、评论日不替代首发。品牌名为公开机构身份，普通评论者不留账号标识。', '',
           '当前正文为结构化摘录，依据本轮右侧浏览器的可见AX文本和截屏；未声称下载或留存完整原片、全评论或独立核验平台分发。', '']
    for case in data['cases']:
        p = case['post']
        out += [f"## {case['brand']} · {p['title']}", '',
                f"[{p['title']}]({p['url']}) · 原帖ID `{p['nativeId']}`", '',
                f"读取：`{p['observedAt']}`；{p.get('timePrecision','按保存的实际读取时点')}。日期展示：{p['dateDisplay']}。", '',
                f"**赞／藏／评：{display(p,'likes')}／{display(p,'saves')}／{display(p,'comments')}**。", '']
        if p.get('likesApproxForDescription'):
            out += ['赞数仅有平台圆整显示；不把约数当精确计数。', '']
        for key, label in [('format','形式'), ('durationSeconds','片长（秒）'), ('visualObserved','画面实读'), ('openingObserved','开场复看'), ('bodySummary','正文指向'), ('readingScope','读取范围')]:
            if p.get(key) is not None:
                out += [f"- {label}：{p[key]}"]
        out += ['', '已读反馈：', '']
        for text in p.get('audienceResponse', []) + p.get('audienceOtherResponses', []):
            out.append('- ' + text)
        for record in p.get('brandResponses', []) + p.get('commentResponses', []):
            identity = record.get('brand', record.get('accountIdentity','普通账号身份与人口未核'))
            likes = f"；该评论{record['likes']}赞" if record.get('likes') is not None else ''
            out.append(f"- {identity}：{record['text']}{likes}。")
            if record.get('replySummary'):
                out.append(f"  已显示回复：{record['replySummary']}（{record.get('replyLikes','未核')}赞）。")
        if p.get('replyReading'):
            out += ['- 二层读取：' + p['replyReading']]
        out += ['', '同号参照：', '', '| 原帖 | 日期原显示 | 赞／藏／评 | 内容性质与范围 |', '|---|---|---|---|']
        for other in case['comparators']:
            out.append(f"| [{other['title']}]({other['url']}) | {other['dateDisplay']} | {display(other,'likes')}／{display(other,'saves')}／{display(other,'comments')} | {other.get('classification','')}；{other.get('format','')} |")
        for other in case['comparators']:
            out += ['', f"**参照细节：{other['title']}**（读取`{other['observedAt']}`）"]
            for key in ['visualObserved','bodySummary','commentSummary','boundary']:
                if other.get(key): out.append('- ' + other[key])
        out += ['', '画面与反馈支持的解释：', '']
        out += ['- ' + text for text in case.get('whatWorkedObserved', [])]
        out += ['', '解释边界：' + case['causalStatus'], '']
        if case.get('profileContext'):
            context=case['profileContext']
            out += [f"主页旁证：粉丝显示{context.get('followersDisplay','未核')}；{context.get('boundary','')}。", '']
    out += ['## 读取总量', '',
            f"{len(data['cases'])}个品牌，{sum(1+len(c['comparators']) for c in data['cases'])}条不同原帖。本页不把卡片与详情转录重复计成新帖。", '',
            '主结论见[README.md](README.md)，完整字段见[cases.json](cases.json)。', '']
    return '\n'.join(out)


if __name__ == '__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--check',action='store_true')
    options=args.parse_args()
    result=render(json.loads((HERE/'cases.json').read_text(encoding='utf-8')))
    target=HERE/'EVIDENCE.md'
    if options.check:
        if not target.exists() or target.read_text(encoding='utf-8')!=result:
            raise SystemExit('EVIDENCE.md is not current')
        print('EVIDENCE.md matches cases.json')
    else:
        target.write_text(result,encoding='utf-8')
        print(target.name)
