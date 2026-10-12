"""Render the first browse's evidence index. JSON is the fact authority."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'docs/research/xhs-first-browse-2026-10-12'

def display(value):
    if value is None or value == '' or value == []:
        return '未记录'
    if isinstance(value, str):
        return value
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))

def pick(rows, keys):
    for row in reversed(rows):
        for key in keys:
            if row.get(key) is not None:
                return row[key]
    return None

def cell(value, limit=200):
    text = display(value).replace('|', '｜').replace('\n', ' ')
    return text if len(text) <= limit else text[:limit] + '…（详见JSON）'

def render(data):
    records = data['records']
    assert len({r['record_id'] for r in records}) == len(records)
    assert len(records) == data['counting']['unique_records']
    assert sum(len(r['snapshots']) for r in records) == data['counting']['raw_observation_rows']
    for record in records:
        for url in record['observed_urls'] + record['profile_urls']:
            parsed = urlparse(url)
            assert parsed.scheme == 'https' and parsed.hostname == 'www.xiaohongshu.com', url
        if record['post_id']:
            assert record['post_id'] in record['canonical_url']
            assert all(record['post_id'] in u for u in record['observed_urls'])
    c = data['counting']
    lines = [
        '# 小红书第一次前台浏览｜工作风格与情绪表达记录', '',
        '观察日：2026-10-12。由个性化首页顺屏、用户指向、有限主页核对和评论展开形成；是工作风格校准记录，不是平台排行榜。', '',
        f"共 **{c['raw_observation_rows']} 条观察快照、{c['unique_records']} 项去重记录**；其中 {c['known_post_ids']} 项有帖子ID，{c['identity_unknown_records']} 项缺原生ID。", '',
        '[研究方法](../../../MARKET_RESEARCH.md) · [完整事实与链接（JSON）](observations.json) · [上班尴尬：从评论到分镜](work-awkward-storyboard.md)', '',
        '本页由 `tools/generate_xhs_first_browse.py` 生成。只改JSON中的案例事实后重建；运行 `python tools/generate_xhs_first_browse.py --check` 检查一致性。', '',
        '## 阅读范围与边界', '',
    ]
    lines.extend('- ' + boundary for boundary in data['boundaries'])
    lines += ['', '## 观察表', '',
        '“原链接”保存实际观察到的完整访问参数；“标准链接”仅由已核ID构造，未重新验活。早期缺失链接或逐条时间如实保留，不补造。表内长字段仅作摘记，JSON保存各次原记录与上下文。', '',
        '| 编号／帖子 | 作者／已记录主页 | 页面计数或核对说明 | 已看内容与范围 | 评论反馈摘记 | 解释与边界 | 动作 |',
        '| --- | --- | --- | --- | --- | --- | --- |']
    for i, record in enumerate(records, 1):
        rows = [s['data'] for s in record['snapshots']]
        url = record['observed_urls'][0] if record['observed_urls'] else record['canonical_url']
        label = '原链接' if record['observed_urls'] else '标准链接·未复核'
        title = cell(record['title'], 80)
        title = f'{i:02d} {title} ' + (f'[{label}]({url})' if url else '（链接缺失）')
        author = cell(record['author'], 60)
        if record['profile_urls']:
            author = f'[{author}]({record["profile_urls"][0]})'
        metrics = pick(rows, ['counts_before_action', 'counts_display', 'metricsBeforeAction', 'metricsBefore', 'metrics', 'countsObserved', 'verified'])
        if metrics is None:
            metric_fields = {k: rows[-1][k] for k in ['likes', 'likesDetail', 'likesProfile', 'collections', 'collectionsBefore', 'saves', 'comments', 'followers']
                             if k in rows[-1] and isinstance(rows[-1][k], (str, int, float))}
            metrics = metric_fields or None
        viewed = pick(rows, ['observations', 'observation', 'observed', 'visualObservation', 'finding', 'reason'])
        coverage = pick(rows, ['reading_depth', 'coverage', 'commentCountBoundary', 'evidenceBoundary'])
        if coverage:
            viewed = display(viewed) + '；范围：' + display(coverage)
        comments = pick(rows, ['comment_evidence', 'commentThreads', 'commentEvidence', 'language'])
        if comments is None:
            comments = next((r['comments'] for r in reversed(rows) if isinstance(r.get('comments'), list)), None)
        interpretation = pick(rows, ['hypotheses', 'hypothesis', 'interpretation', 'reason', 'workflowInference'])
        boundary = pick(rows, ['counterevidence', 'boundary', 'limits', 'audience_boundary', 'evidenceBoundary'])
        if boundary:
            interpretation = display(interpretation) + '；边界：' + display(boundary)
        action = pick(rows, ['action', 'decision'])
        lines.append('| ' + ' | '.join([title, author, cell(metrics), cell(viewed), cell(comments), cell(interpretation), cell(action, 100)]) + ' |')
    lines += ['', '## 少女插画溯源', '',
        data['style_source_trace']['result'], '',
        '| 已核查链接 | 观察 | 结论层级 |', '| --- | --- | --- |']
    for item in data['style_source_trace']['findings']:
        lines.append(f"| [来源]({item['url']}) | {cell(item['observation'], 400)} | {item['status']} |")
    lines += ['', 'Google Lens的相似图片、导购文案与风格史来源，都不能证明这张图片由谁最先创作。', '',
        '## 后续复访', '',
        '按原链接回访并追加快照，不覆盖旧计数。优先补缺失链接、具体评论语境、同作者对照和同源关系；是否扩大研究由当次问题决定。本记录不自动创建监控任务。', '']
    return '\n'.join(lines)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    data = json.loads((BASE / 'observations.json').read_text(encoding='utf-8'))
    content = render(data)
    target = BASE / 'README.md'
    if args.check:
        assert target.read_text(encoding='utf-8') == content, 'Index differs from JSON; regenerate.'
        assert (BASE / 'work-awkward-storyboard.md').exists(), 'Missing storyboard link target.'
        print('OK: counts, IDs, URL structure, local link target and generated index agree.')
    else:
        target.write_text(content, encoding='utf-8')
        print(f'Generated {len(data["records"])} record rows.')
