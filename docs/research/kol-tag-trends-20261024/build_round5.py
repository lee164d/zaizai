"""Curate local observation records; render the public JSON into a concise report.

--refresh uses local session.json. The published script needs only the curated JSON.
Raw accessibility trees, source screenshots and ordinary user identifiers stay local.
"""
import argparse
import datetime as dt
import hashlib
import json
from pathlib import Path
import re
import shutil
import sys

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'publication' if (ROOT / 'session.json').exists() else ROOT
DATA_NAME = 'round5-20261025.json'
REPORT_NAME = 'ROUND5_20261025.md'
AUDIT_NAME = 'HOTSPOT_SHU_SOURCE_AUDIT_20261025.md'
HYPOTHESIS_NAME = 'TREND_ADAPTATION_ASSESSMENT_20261025.md'


def dump(value):
    return json.dumps(value, ensure_ascii=False, indent=2) + '\n'


def clean(value):
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items()
                if k not in {'text', 'footer', 'sourceFrame', 'evidence', 'evidenceFile'}}
    if isinstance(value, list):
        return [clean(v) for v in value]
    return value


def refresh():
    raw = json.loads((ROOT / 'session.json').read_text(encoding='utf-8'))
    data = clean(raw)
    data['schemaVersion'] = 1
    data['preparedAt'] = dt.datetime.now(dt.timezone.utc).isoformat()
    data['authority'] = [
        {'path': 'AGENTS.md', 'sha': '76b1cf5fb9f478aad768a8567c7d4146076d9f20'},
        {'path': 'MARKET_RESEARCH.md', 'sha': '4f635adde56e52c3ffe76283860fc04c4dd059d8'},
    ]
    data['evidenceBoundary'] = [
        '有目的选样与默认排序评论，非全站随机样本；主页卡片、详情、音轨计数分开。',
        '只记录实际读取的画面片段，不把自动播放经过的时间当成完整观看或音轨核对。',
        '编辑时间不等于首次发表；超出或无法确认近10天的来源只作历史对照，不充作近期新发。',
        '品牌串评论、共同合作、自家IP宣传、其他行业跟进、普通回复、抽奖与服务投诉分开。',
        '赞藏/视频使用数不是独立观众、独立作者、自然流量、因果增量或商业ROI。',
        '评论者年龄性别未逐一核验；不把KPOP、游戏、品牌粉丝自动视为同一目标人群。',
        '原始AX、来源截图、普通评论者身份与无关投诉细节只保留在本地。仓库只留匿名选取短评。',
        '关键帧为表达原型，内部未通过体态可读性；不是市场验收、角色定稿或生成视频能力证明。',
        '本轮门槛校准是研究判断，未修改AGENTS、角色母本或市场验收标准。',
    ]
    for p in data['posts']:
        p['platform'] = p.get('platform', '小红书')
        p['displayDate'] = p.get('displayDate', p.get('dateDisplay', '未核'))
        p['canonicalUrl'] = ('https://www.xiaohongshu.com/explore/' + p['nativeId']
            if p['platform'] == '小红书' else p['url'].split('?')[0])
    assets = []
    for loop in data.get('designLoops', []):
        loop['sourceFrameStorage'] = '来源截图仅本地留存；通过原帖链接与referenceMoment复核。'
        for asset in loop.get('outputs', []):
            for key in ('file', 'prompt'):
                source = ROOT / asset[key]
                relative = asset[key].replace('keyframes/', 'keyframes/round5/', 1)
                dest = OUT / relative
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, dest)
                asset[key] = relative
                assets.append({'file': relative, 'bytes': dest.stat().st_size,
                    'sha256': hashlib.sha256(dest.read_bytes()).hexdigest()})
    data['assets'] = assets
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / DATA_NAME).write_text(dump(data), encoding='utf-8')
    return data


def cell(value):
    if value is None:
        return '—'
    if isinstance(value, list):
        value = '；'.join(str(v) for v in value)
    elif isinstance(value, dict):
        value = json.dumps(value, ensure_ascii=False)
    return str(value).replace('|', '／').replace('\n', ' ')


def link(p):
    return f"[{p['brand']}《{p['title']}》]({p['url']})"


def counts(p):
    c = p.get('countsDisplay', p.get('counts', {}))
    return ' / '.join(str(c.get(k, '未读')) for k in ['likes', 'saves', 'comments'])


def date_zh(value):
    if not value:
        return '进行中'
    parsed = dt.datetime.fromisoformat(value.replace('Z', '+00:00'))
    return parsed.astimezone(dt.timezone(dt.timedelta(hours=8))).strftime('%Y-%m-%d %H:%M:%S 北京时间')


def status_zh(value):
    if not isinstance(value, str):
        return value
    labels = {
        'brand_pair_not_public_trend_converged': '品牌联合活动，未核独立公共接力',
        'specific_desire_identity_confounded_no_specific_public_tag': '情绪有指向，人物身份混杂，未核具体公共玩法',
        'emerging_candidate_mainstream_brand_coverage_unverified': '近期传播候选；大众品牌覆盖仍待补核',
        'form_converged_weak_emotion_evidence_prototype_only': '形式可辨；情绪证据弱，仅做表达原型',
        'prototype_created_internal_anatomy_readability_not_passed': '已出原型；内部体态可读性未通过',
        'brand_campaign_not_public_trend_evidence': '自家营销活动，未核公共趋势采用',
        'emotional_reference_not_mainstream_follow_trend': '情绪参考，尚不是已核主流跟进模板',
        'old_template_current_resurgence_not_verified': '旧模板，本轮再上升未核',
        'broad_ip_and_emotional_mismatch_not_converged': '泛IP且情绪方向不合，未收敛',
        'recent_creator_adoption_brand_coverage_pending': '近期创作者参与，品牌覆盖待核',
        'cross_category_common_template_supported_not_new_discovery': '跨品类同模板已有依据，作为对照而非新发现',
        'one_brand_same_series_visual_reference_only': '单品牌同系列，只作视觉参考',
    }
    return labels.get(value, value)


def render(data):
    pmap = {p['id']: p for p in data['posts']}
    answer = data.get('assessment', {})
    lines = ['# 主流跟进怎样发现：品牌标签链与站内信息源', '',
        '观察起点：' + date_zh(data['startedAt']) + '；结束：' + date_zh(data.get('completedAt')) + '。', '',
        f"{len(data['posts'])}条详情记录（含源头对照，非全为新发现）· {len(data['chains'])}条分支 · {len(data.get('designLoops', []))}次表达原型。", '',
        f'[结构化记录]({DATA_NAME}) · [生成器](build_round5.py) · [上一轮](ROUND4_20261024.md)', '',
        '## 先看判断', '']
    if data.get('hypothesisAssessment'):
        lines += [f'[最新讨论：品牌是否只有跟热点才能高赞藏]({HYPOTHESIS_NAME})', '']
    lines += [f'- {s}' for s in answer.get('conclusions', ['进行中，暂不形成最终判断。'])]
    if data.get('sourceNodes'):
        lines += ['', '## 新增入口：小红书内的趋势清单账号', '',
            '先从同期清单扩大候选池，再回到原品牌作品核验。整理者自称“热门”不等于已核主流趋势；信息源账号不计入品牌采用数。', '',
            '|账号或工具|本轮实际读到什么|去留与限制|', '|---|---|---|']
        for node in data['sourceNodes']:
            lines.append(f"|[{node['title']}]({node['url']})|{cell(node.get('actual', []))}|{cell(node.get('decision'))}；{cell(node.get('fit'))}|")
        lines += ['', f'[热点薯专项研究]({AUDIT_NAME})', '', '本轮可执行的发现顺序：**近期多玩法清单 → 具体作品／动作／句式 → 原品牌实帖 → 同期其他品牌 → 评论与目标情绪价值 → 再决定适配。**', '']
    lines += ['', '## 本轮已核证据对照', '',
        '|比较项|NEON|KDA／卡莎神之八秒|', '|---|---|---|']
    for row in answer.get('comparison', []):
        lines.append('|'+cell(row['dimension'])+'|'+cell(row['neon'])+'|'+cell(row['kda'])+'|')
    lines += ['', '这些是本轮可见证据的完整度对照，不是两首歌的全平台市场份额或胜率排名。', '',
        '### 能直接复核的来源', '', '|来源|页面日期|赞 / 藏 / 评|支持什么、不能支持什么|', '|---|---|---|---|']
    for pid in answer.get('sourcePosts', []):
        p = pmap[pid]
        lines.append(f"|{link(p)}|{cell(p['displayDate'])}|{counts(p)}|{cell(p.get('role', p.get('decision', '')))}|")
    lines += ['', '### NEON同一音轨的观察点', '', '|音轨|本轮显示|前次与变化|口径|', '|---|---|---|---|']
    for s in data.get('methodSources', []):
        if 'currentCount' not in s:
            continue
        prior = s.get('prior')
        if not prior:
            continue
        change = f"{date_zh(prior['observedAt'])}：{prior['count']}；净显示增加{s['change']}" if prior else '单点；未判断速度'
        lines.append(f"|[{s['id']}]({s['url']})|{s['currentDisplay']}（{date_zh(s['observedAt'])}）|{change}|{cell(s.get('limits', []))}|")
    for s in data.get('methodSources', []):
        if 'currentCount' in s and not s.get('prior'):
            lines += ['', f"另查到 [{s['id']}]({s['url']}) 显示{s['currentDisplay']}。{cell(s.get('limits', []))}。该单一原声分支与NEON官方歌曲口径不同，不排列为歌曲总热度对比。"]
    lines += ['', '## 本轮判断如何被修正', '']
    for correction in data.get('corrections', []):
        lines += ['- ' + correction.get('correction', cell(correction)) + ' ' + correction.get('consequence', '')]
    for correction in data.get('revisits', []):
        lines += ['- ' + correction.get('topic', '') + '：' + correction.get('before', '') + ' → ' + correction.get('after', '') + '。' + correction.get('meaning', '')]
    lines += ['', '## 同账号的描述性对照', '']
    for c in data.get('comparisons', []):
        lines += ['- **' + c['brand'] + '**：' + c.get('comparison', c.get('finding', '')), '  ' + c.get('interpretation', ''),
            '  限制：' + c.get('notCausal', c.get('limits', ''))]
    lines += ['', '## 其他分支：没有凑成新主流趋势', '', '|分支|状态与观察|决定|', '|---|---|---|']
    for ch in data['chains']:
        lines.append('|'+cell(ch.get('tag', ch['id']))+'|'+cell(status_zh(ch.get('reassessment', ch.get('finding', ch.get('status')))))+'|'+cell(status_zh(ch.get('designDecision', ch.get('status'))))+'|')
    lines += ['', '<details>', '<summary>展开：搜了什么、为什么、发现与去留</summary>', '', '|记录|入口／搜索|理由|发现与去留|', '|---|---|---|---|']
    for q in data['queries']:
        lines.append('|'+cell(q['id'])+'|'+cell(q.get('query'))+'|'+cell(q.get('why', q.get('reason')))+'|'+cell(q.get('found', q.get('finding', '')))+' '+cell(q.get('decision', q.get('converged', '')))+'|')
    lines += ['', '</details>', '', '<details>', '<summary>展开：作品、信息源清单与评论索引</summary>', '', '下表短评是经过选取的匿名证据，不是全评论统计。信息源清单与品牌接力作品按accountRole分开，详情总条数不等于品牌采用数。', '',
        '|编号|来源|页面日期|赞 / 藏 / 评|实际短评与边界|', '|---|---|---|---|---|']
    for p in data['posts']:
        note = cell(p.get('ordinaryComments', [])) + '；' + cell(p.get('role', p.get('decision', p.get('observation', ''))))
        lines.append(f"|{p['id']}|{link(p)}|{cell(p['displayDate'])}|{counts(p)}|{note}|")
    lines += ['', '</details>', '', '## 原型记录：保留失败，不计入达标', '']
    for loop in data.get('designLoops', []):
        lines += ['### ' + loop['id'] + ' · ' + loop['tag'], '',
            '来源：'+'；'.join(link(pmap[i]) for i in loop['sourcePosts']), '',
            cell(loop.get('assessment', '')), '', '状态：'+status_zh(loop['status']), '',
            '该测试在用户提高入口门槛前完成；体态失败与市场趋势证据不足是两个独立问题。']
        for asset in loop['outputs']:
            lines += ['', f"[测试图]({asset['file']}) · [原始提示词]({asset['prompt']})"]
    lines += ['', '## 相关资料如何使用', '']
    for s in data.get('methodSources', []):
        if 'currentCount' in s:
            continue
        lines += [f"- [{s.get('title', s['id'])}]({s['url']})：{s['type']}。{cell(s.get('findings', []))}。{s.get('application', '')}"]
    lines += ['', '## 证据边界', '']
    lines += ['- '+s for s in data['evidenceBoundary']]
    lines += ['', '实际时段含浏览、一次图像原型、回访核验、记录整理与归档，不等于同等时长的连续视频观看。', '']
    return '\n'.join(lines)


def render_audit(data):
    study = data.get('hotspotStudy')
    if not study:
        return None
    identity = study['identity']
    lines = ['# 热点薯：是否适合作为趋势发现节点', '',
        '**判断：' + study['verdict'] + '**', '',
        f"核验时间：{date_zh(study['observedAt'])}。[主页]({study['profileUrl']}) · [本轮完整记录]({REPORT_NAME}) · [证据JSON]({DATA_NAME})", '',
        '## 读到了什么', '',
        f"官方身份已核：搜索卡标为官方，主页有可见蓝色认证。页面显示{identity['followersDisplay']}粉丝、{identity['likesAndSavesDisplay']}获赞与收藏。", '']
    lines += ['- ' + s for s in study['scope']]
    lines += ['', '## 五条详情能支持的判断', '',
        '历史样本只用于辨认账号功能，不属于近10天新趋势候选。赞／藏／评为本轮累计显示，不能跨发布时间直接排名效果。', '',
        '|来源与日期|实际提供什么|对我们的用途与边界|赞／藏／评|', '|---|---|---|---|']
    for e in study['sourceDetails']:
        c = e['counts']
        lines.append(f"|[{e['title']}]({e['url']})<br>{e['dateDisplay']}|**{e['kind']}**：{e['fact']}|{e['meaning']}<br>{e['recent']}|{c['likes']}／{c['saves']}／{c['comments']}|")
    lines += ['', '## 怎样理解它这个节点', '']
    lines += ['- ' + s for s in study['findings']]
    lines += ['', '评论边界：' + study['commentsBoundary'], '', '## 放进我们的发现流程', '']
    lines += [f'{i}. {s}' for i, s in enumerate(study['workflow'], 1)]
    related = '、'.join(f"[{n['title']}]({n['url']})" for n in data.get('sourceNodes', []) if n['id'] in {'n03', 'n04', 'n05'})
    lines += ['', '**去留：' + study['decision'] + '**', '',
        '本轮补查的站内信息源：' + related + '。它们是清单线索源，未证明是全面、实时或量化排名。', '',
        '<details>', '<summary>展开：主页标题快扫样本</summary>', '',
        '以下只读了标题；除上表五篇外，没有声称逐篇阅读正文和评论。', '']
    lines += ['- ' + s for s in study.get('profileTitleSample', [])]
    lines += ['', '</details>', '', '## 本次不能推出什么', '']
    lines += ['- ' + s for s in study['limits']]
    lines += ['', '未更改AGENTS、角色母本或市场验收标准。', '']
    return '\n'.join(lines)


def render_hypothesis(data):
    study = data.get('hypothesisAssessment')
    if not study:
        return None
    pmap = {p['id']: p for p in data['posts']}
    smap = {s['id']: s for s in data.get('methodSources', [])}
    lines = ['# 品牌是不是只有跟热点，才能获得高赞藏', '',
        '**' + study['verdict'] + '**', '',
        f"研究时间：{date_zh(study['observedAt'])}。[本轮完整记录]({REPORT_NAME}) · [热点薯专项]({AUDIT_NAME}) · [证据JSON]({DATA_NAME})", '',
        '## 哪些判断成立，哪些还不能确定', '',
        '|命题|本轮判断|依据|', '|---|---|---|']
    for claim in study['claims']:
        refs = '；'.join(link(pmap[pid]) for pid in claim.get('postIds', []))
        lines.append('|'+cell(claim['claim'])+'|'+cell(claim['judgment'])+'|'+cell(claim['support'])+' '+refs+'|')
    lines += ['', '## 同账号数据说明了什么', '',
        '以下不是已匹配的“跟／不跟”因果实验。尤其不能因为没写窄标签，就把某篇作品断为完全不跟趋势。', '',
        '|账号|实际赞藏|可以看出的区别|限制|', '|---|---|---|---|']
    for row in study['withinBrand']:
        refs = '；'.join(link(pmap[pid]) for pid in row['postIds'])
        lines.append('|'+row['brand']+'|'+row['fact']+' '+refs+'|'+row['meaning']+'|'+row['limits']+'|')
    lines += ['', '## 新增研究支持到哪里', '']
    for sid in study['researchIds']:
        s = smap[sid]
        lines += [f"- [{s['title']}]({s['url']})：{cell(s['findings'])}。{s['application']}"]
    lines += ['', '2026年论文的核心比较仍在同一趋势内部；这不是“必须跟热点”或“随便加差异就爆”的证明。历史研究只解释可能机制，当前市场状况以本轮实际作品为准。', '',
        '## 此前为什么找得慢', '']
    lines += [f'{i}. {s}' for i, s in enumerate(study['searchCorrections'], 1)]
    lines += ['', '## 本次归因修正', '']
    lines += ['- '+s for s in study['corrections']]
    lines += ['', '**接下来的简化跑法：' + study['practical'] + '**', '', '## 当前证据仍缺什么', '']
    lines += ['- '+s for s in study['limits']]
    lines += ['', '没有修改AGENTS、角色母本或市场验收标准。', '']
    return '\n'.join(lines)


def verify(data):
    ids = [p['id'] for p in data['posts']]
    native = [(p['platform'], p['nativeId']) for p in data['posts']]
    assert len(ids) == len(set(ids)), 'duplicate local post id'
    assert len(native) == len(set(native)), 'duplicate native post id'
    for p in data['posts']:
        assert p['nativeId'] in p['url'], p['id'] + ' source URL mismatch'
        assert p['observedAt'], p['id'] + ' missing observation time'
        assert set(p['counts']) == {'likes', 'saves', 'comments'}, p['id'] + ' unexpected count fields'
        for n in p['counts'].values():
            assert isinstance(n, (int, float)) and n >= 0, p['id'] + ' invalid count'
        assert 'text' not in p and 'footer' not in p, 'raw AX leaked'
    for loop in data.get('designLoops', []):
        assert set(loop['sourcePosts']) <= set(ids), 'missing prototype source'
    for pid in data.get('assessment', {}).get('sourcePosts', []):
        assert pid in ids, 'missing assessment source'
    for node in data.get('sourceNodes', []):
        assert set(node.get('sourcePosts', [])) <= set(ids), 'missing source node evidence'
        assert node['url'].startswith('https://'), 'invalid source node link'
    for evidence in data.get('hotspotStudy', {}).get('sourceDetails', []):
        assert evidence['url'].startswith('https://www.xiaohongshu.com/'), 'invalid audit source'
    for claim in data.get('hypothesisAssessment', {}).get('claims', []):
        assert set(claim.get('postIds', [])) <= set(ids), 'missing hypothesis source'
    for row in data.get('hypothesisAssessment', {}).get('withinBrand', []):
        assert set(row.get('postIds', [])) <= set(ids), 'missing comparison source'
    assert set(data.get('hypothesisAssessment', {}).get('researchIds', [])) <= {s['id'] for s in data.get('methodSources', [])}, 'missing research source'
    for asset in data.get('assets', []):
        path = OUT / asset['file']
        assert path.is_file(), 'missing asset: '+str(path)
        assert hashlib.sha256(path.read_bytes()).hexdigest() == asset['sha256'], 'asset hash mismatch'
    return {'uniquePostIds': len(ids), 'uniqueNativeIds': len(native),
        'assetsVerified': len(data.get('assets', [])), 'noRawAX': True,
        'checkedAt': dt.datetime.now(dt.timezone.utc).isoformat(),
        'linkValidation': 'native ID/URL matching and observed source; not future availability guarantee'}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--refresh', action='store_true')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    data = refresh() if args.refresh else json.loads((OUT / DATA_NAME).read_text(encoding='utf-8'))
    expected = render(data)
    review = verify(data)
    report = OUT / REPORT_NAME
    audit = render_audit(data)
    hypothesis = render_hypothesis(data)
    if args.check:
        assert report.read_text(encoding='utf-8') == expected, 'report differs from curated data'
        if audit:
            assert (OUT / AUDIT_NAME).read_text(encoding='utf-8') == audit, 'audit differs from curated data'
        if hypothesis:
            assert (OUT / HYPOTHESIS_NAME).read_text(encoding='utf-8') == hypothesis, 'hypothesis differs from curated data'
    else:
        report.write_text(expected, encoding='utf-8')
        if audit:
            (OUT / AUDIT_NAME).write_text(audit, encoding='utf-8')
        if hypothesis:
            (OUT / HYPOTHESIS_NAME).write_text(hypothesis, encoding='utf-8')
        if ROOT != OUT:
            shutil.copyfile(Path(__file__), OUT / 'build_round5.py')
    (OUT / 'round5-review.json').write_text(dump(review), encoding='utf-8')
    print(dump(review).strip())


if __name__ == '__main__':
    main()
