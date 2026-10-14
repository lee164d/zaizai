from pathlib import Path
import argparse
import json
import re

ROOT = Path(__file__).resolve().parent


def read(name):
    return json.loads((ROOT / name).read_text(encoding='utf-8'))


def txt(value):
    if value is None:
        return '未核 / 未显示'
    if isinstance(value, list):
        return '；'.join(txt(x) for x in value)
    if isinstance(value, dict):
        labels = {'likes': '点赞', 'likes_search': '搜索点赞', 'likes_detail': '详情点赞', 'saves': '收藏', 'comments': '评论', 'at': '时间', 'action': '检查', 'result': '结果'}
        return '；'.join(labels.get(k, str(k)) + '：' + txt(x) for k, x in value.items())
    return str(value)


def cell(value):
    return txt(value).replace('|', '\\|').replace('\n', '<br>')


def render():
    sess, log = read('session.json'), read('query-log.json')
    files = sorted(ROOT.glob('round-*.json'))
    posts = [json.loads(p.read_text(encoding='utf-8')) for p in files]
    ids = [p['sequence'] for p in posts]
    assert ids == list(range(1, len(ids) + 1)), 'Post sequences must be unique and contiguous'
    note_ids = [re.search(r'/(?:explore|search_result)/([0-9a-f]{24})', p['url']).group(1) for p in posts]
    assert len(note_ids) == len(set(note_ids)), 'Duplicate note ID'
    for q in log['queries']:
        assert q['status'] != 'in_progress'
        for n in q.get('source_records', q.get('post_sequences', [])):
            assert n in ids
    for p in posts:
        assert 1 <= p['query_sequence'] <= len(log['queries'])
        for key in ['url', 'observed_at', 'visual_scope', 'comment_scope', 'convergence', 'limitations']:
            assert key in p
    lines = [
        '# 第四轮小红书关键词宽阅 · 2026-10-14', '',
        '从多个日常表达进入，再按实际结果调整；每一步保留为什么搜、读到什么、能否收敛和下一步。此页由 JSON 生成，不单独维护事实。', '',
        '[市场研究方法](../../../MARKET_RESEARCH.md) · [上一轮](../xhs-browse-2026-10-14/README.md) · [查询原始记录](query-log.json) · [本轮范围](session.json)', '',
        '## 实际范围与限制', '',
        f"关键词 {len(log['queries'])} 个；原帖结构化记录 {len(posts)} 个。封面/标题扫描、局部画面、正文和评论分别记范围，不将结果卡片数计成完整读片数。", '',
        txt(sess.get('timing_statement', '观察尚未结束。')), '',
        '本轮受关键词选择、个人账号排序及默认评论排序影响；未核账号粉丝与受众人口，不称素人突然爆量，不判断初主升。帖子新旧并存。视频只按实际采样范围记录，未听取声音。', '',
        '## 搜索循环', '',
        '| 序号 / 词 | 搜前理由 | 实际读取与发现 | 收敛或不能收敛 | 下一步理由 |',
        '| --- | --- | --- | --- | --- |',
    ]
    for q in log['queries']:
        kw = q['keyword']
        if q.get('search_url'):
            kw = '[' + kw + '](' + q['search_url'] + ')'
        refs = q.get('source_records', q.get('post_sequences', []))
        findings = txt(q.get('scope', q.get('result_scope', '范围见记录'))) + '；' + txt(q.get('findings', ''))
        if refs:
            findings += '；原帖：' + ', '.join('[%03d](#post-%03d)' % (n, n) for n in refs)
        lines.append('| ' + str(q['sequence']) + ' ' + kw + ' | ' + cell(q['reason_before_search']) + ' | ' + cell(findings) + ' | ' + cell(q['convergence']) + ' | ' + cell(q.get('next_reason', '本轮结束')) + ' |')
    if log.get('followups'):
        lines += ['', '### 已取得结果的补读', '']
        for f in log['followups']:
            refs = ', '.join('[%03d](#post-%03d)' % (n, n) for n in f.get('post_sequences', []))
            lines += ['- 查询 %02d 的补读：%s；结果：%s%s' % (f['source_query'], f['reason_before_open'], f['outcome'], '；原帖：'+refs if refs else ''), '']
    failed = [(q['sequence'], a) for q in log['queries'] for a in q.get('failed_detail_attempts', [])]
    if failed:
        lines += ['', '### 失败详情访问', '']
        for qid, attempt in failed:
            lines += ['- 查询 %02d：[%s](%s)；%s' % (qid, attempt['title'], attempt['url'], attempt['reason'])]
    if log.get('access_checks'):
        lines += ['', '### 入口与访问异常', '']
        for a in log['access_checks']:
            lines += ['- ' + txt(a)]
    if (ROOT / 'synthesis.json').exists():
        syn = read('synthesis.json')
        lines += ['', '## 本轮候选与未成立关系', '', txt(syn.get('statement', '')), '', '| 候选 | 来源 | 证据与限制 | 下一核查 |', '| --- | --- | --- | --- |']
        for c in syn.get('candidates', []):
            assert all(n in ids for n in c['sources'])
            refs = ', '.join('[%03d](#post-%03d)' % (n, n) for n in c['sources'])
            lines += ['| ' + cell(c['name']) + ' | ' + refs + ' | ' + cell(c['evidence_boundary']) + ' | ' + cell(c['next_check']) + ' |']
        lines += ['', '### 搜寻本身的修正', '']
        lines += ['- ' + x for x in syn.get('method_findings', [])]
    lines += ['', '## 原帖记录', '']
    for p in posts:
        lines += [
            '<a id="post-%03d"></a>' % p['sequence'], '',
            '### %03d · %s · %s' % (p['sequence'], p['author'], p['title']), '',
            '[原帖](' + p['url'] + ') · [JSON](round-%03d.json)' % p['sequence'], '',
            '- 观察：' + p['observed_at'] + '；发布时间展示：' + p.get('published_display', '未核'),
            '- 原站显示：' + txt(p.get('metrics', {})),
            '- 画面/正文范围：' + p['visual_scope'],
            '- 评论范围：' + p['comment_scope'], '',
            '**已读评论证据（摘录或释义，不代表总体）**', '',
        ]
        for c in p.get('comments_observed', []):
            body = c.get('paraphrase', c.get('text', ''))
            prefix = '释义：' if 'paraphrase' in c else '短摘录：'
            lines += ['- ' + prefix + body + '；显示赞：' + txt(c.get('likes')) + ('；位置：' + txt(c['position']) if 'position' in c else '')]
        lines += [
            '', '**解释**：' + p.get('interpretation', '见记录'),
            '', '**收敛状态**：' + p['convergence'],
            '', '**限制**：' + txt(p['limitations']),
            '', '**互动动作**：' + p.get('actions', '未执行'), '',
        ]
        if p['sequence'] == 5:
            lines += ['![点赞成功、收藏失败的原站反馈](proof-005-liked-save-failed.png)', '']
    lines += [
        '## 复用与校验', '',
        '下一轮追加独立目录或时点，不覆盖本轮计数。复访保留原帖 ID、完整链接、日期展示和读取范围；链接失效只记录访问状态。', '',
        '修改 JSON 后运行：', '', '```sh', 'python build_index.py', 'python build_index.py --check', '```', '',
        '不上传原始整页 AX、搜索个性化杂项或未读取评论；本目录属于私库观察记录，不是公开发布数据包。',
    ]
    return '\n'.join(lines) + '\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    content = render()
    target = ROOT / 'README.md'
    if args.check:
        assert target.read_text(encoding='utf-8') == content, 'README not synchronized'
        print('OK: JSON references, unique note IDs and generated index match')
    else:
        target.write_text(content, encoding='utf-8')
        print('Generated README.md')
