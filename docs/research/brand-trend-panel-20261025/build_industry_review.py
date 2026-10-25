"""Render the interpretive review from curated source and existing-panel facts.

No browsing or network access. The panel observations remain a separate input.
"""
from pathlib import Path
import argparse
import json


def cell(value):
    return str(value if value is not None else '未核').replace('|', '／').replace('\n', ' ')


def render(review):
    sources={s['id']:s for s in review['sources']}
    cases={p['id']:p for p in review['caseExamples']}
    def source_link(sid):
        s=sources[sid]
        short={'s01':'2026舞蹈研究','s02':'多邻国执行者访谈','s03':'TikTok趋势方法','s04':'TikTok 2026','s05':'实时营销研究','s06':'AMEC原则','s07':'社媒测量指南','s08':'e.l.f.品牌自述','s09':'创意一致性研究摘要','s10':'2026一致性案例','s11':'千瓜年度热词节选'}
        return f"[{short.get(sid,cell(s['title']))}]({s['url']})"
    def case_link(pid):
        p=cases[pid]
        return f"[{cell(p['brand'])}《{cell(p['title'])}》]({p['url']})"
    def links(ids):
        return '、'.join(case_link(i) for i in ids if i in cases)
    out=['# 品牌跟进模式的行业侧面理解','',
         '**本轮更有解释力的工作假设是：稳定品牌角色、口吻和业务任务，持续选择并改写可被识别的公共表达。** 100品牌记录能帮助发现这些公开选择，品牌内部实际怎样选题仍需逐家核实。','',
         '原帖和计数沿用[100品牌快筛](README.md)。本轮做行业侧面的解释，没有新增或刷新市场帖；来源与逐项对应可在下方展开。','']
    matrix=['| 本轮可见关系 | 业内侧面支持 | 可用的理解 |','| --- | --- | --- |']
    row_refs=[['p94','p194','p365'],['p101','p102','p07'],['p24','p33','p102'],['p395','p396','p206'],['p24','p102'],['p24','p33']]
    for c,refs in zip(review['comparisons'],row_refs):
        matrix.append(f"| {cell(c['finding'])}<br>{links(refs)} | {'、'.join(source_link(i) for i in c['sourceRefs'])} | {cell(c['interpretation'])} |")
    out += ['', '## 四组分别在借什么','',
      '四组是不同粒度的复用线索，品牌数不能直接排成同口径热度榜。以下是对既有事实的解释性区分：','',
      '| 线索 | 同组依据 | 需要保留的区别 |','| --- | --- | --- |']
    for f in review.get('familyInterpretation',[]):
        out.append(f"| {cell(f['name'])} | {cell(f['grouping'])}<br>{links(f['refs'])} | {cell(f['boundary'])} |")
    out += ['', '## 三项关键修正','',
      '1. **跟进的单位应是具体表达。** 淘小宝的宝盒帖没有规矩类标签，正文仍用了完整句式；同一个“不烧心”也可能指向产品指南、剧情台词等不同内容。TikTok官方将信息、标签、声音、视觉叙事并列，支持把标签作为入口，再核表达。[平台方法](https://ads.tiktok.com/business/en/blog/tiktok-trends-digest)。','',
      '2. **变化与一致性可以作用在不同层。** 2026年的舞蹈研究支持在已有趋势内做出区别，效果受观众此前接触该玩法的程度影响；它没有证明改动越大越好。品牌角色、说话方式可以稳定，而当期的音乐、业务对象和场景变化。广告一致性材料只能作侧面支持，不能直接换算小红书自然帖收益。[原始研究](https://journals.sagepub.com/doi/10.1177/00222429261466668)、[行业研究摘要](https://system1group.com/compound-creativity-system1-ipa)。','',
      '3. **共同采用、受众认可和商业效果分别判断。** 共同采用能证明本次看到多个品牌复用某种表达；认出梗、觉得好笑、喜欢角色、记住品牌和购买并非同一个结果。AMEC要求围绕目标选指标，兼顾定量与定性。[测量原则](https://amecorg.com/amec-resources-centre-communication-measurement-evaluation-tools/barcelona-principles-4-0/)。','',
      '## 不能略过的实际反例','',
      '| 作品 | 当时详情赞／藏 | 这条事实怎样限制判断 |','| --- | ---: | --- |']
    examples=[('p101','样本内较高显示值；未经帖龄、曝光或投放匹配，不能称跟进提升倍数。'),
              ('p395','明确引用大水表达，显示值仍低；采用不保证高赞。'),
              ('p396','同账号引用规矩句式，不能因采用已确认就写成成功案例。'),
              ('p07','同品牌副号的开放补证，不在主号最新10条分母；也不是高赞案例。'),
              ('p206','以自家IP开箱为主，未确认同窗外部玩法；编辑日期不当首发，不能据此概括不跟进就没互动。')]
    for pid,note in examples:
        p=cases[pid]
        out.append(f"| {case_link(pid)} | {cell(p['countsDisplay']['likes'])}／{cell(p['countsDisplay']['saves'])} | {note} |")
    out += ['', '以上数字沿用各原帖既有观察时点，不是本轮实时刷新；跨账号、跨帖龄不作胜负或因果比较。','',
      '## 可保留的最简解释','',
      '**市场里的公共表达 → 适合品牌的角色或业务关系 → 品牌版本 → 按本条目标复盘。**','',
      '这一解释与多邻国的小步试错自述、平台对文化参与的建议以及品牌案例相容。它不要求每条都源于精确预测算法，也没有证明100家品牌内部都使用同一流程。e.l.f.的2026案例还展示了另一种路径：从社区里的共享美妆空间讨论出发，借伪纪录片体裁发展自有系列；品牌既会跟公共玩法，也会主动造题。[执行者访谈](https://www.contagious.com/en/article/news-and-views/duolingo-social-media-marketing)、[品牌自述](https://www.elfbeauty.com/articles/e-l-f-cosmetics-cracks-the-case-on-vanity-vandals-the-second-chapter-in-its-cosmetic-criminals-series)。','',
      '100品牌库适合作为商业复用线索入口。先看具体传播账号新增了什么，再沿实际标签与表达交叉核对。等多个品牌出现才确认复用，逻辑上会牺牲部分提前量；本轮没有测出这段滞后，更不能用编辑日排谁发现得最快。2020实时营销研究支持的是幽默与时机或意外性组合的条件效果，主要经验场景为Twitter。[原始研究](https://journals.sagepub.com/doi/10.1177/0022242919899383)。','',
      '年度热词报告则用于理解更宽的文化、人群或表达方向。千瓜公开节选以过去一年内容提炼2026方向，不能充作最近10天某个作品玩法的增幅榜；TikTok年度报告中的消费预测也不自动成为小红书目标女性的当前事实。[国内报告节选](https://www.qian-gua.com/information/detail/3318)、[TikTok 2026](https://ads.tiktok.com/business/en/next)。','',
      '<details><summary>展开实际作品与行业证据的逐项对应</summary>','',*matrix,'','</details>','',
      '<details><summary>展开11份材料的日期 阅读范围与适用边界</summary>','',
      '| 材料 | 页面日期或版本 | 实际读到什么与必要边界 |','| --- | --- | --- |']
    for s in review['sources']:
        date=s.get('publishedAt') or s.get('dateBoundary') or '网页日期未核'
        out.append(f"| [{cell(s['title'])}]({s['url']}) | {cell(date)} | {cell(s['readingScope'])}；{cell(s['quality'])} |")
    out += ['', '</details>', '', '## 证据仍到哪里为止','',
      '- 两项论文分别研究已有TikTok舞蹈趋势和较早Twitter实时事件，不直接验证本轮小红书的目标女性构成、初主升或ROI。',
      '- 品牌／平台／供应商自述能说明其公开提出的方法；案例成效、底层取样与内部工作流仍按来源实际披露解释。e.l.f.文中引用的浴室调查是2020来源，累计话题浏览也不是当季增幅。',
      '- 目前保留的十个回访账号是入口候选，不是已证实的最快节点。未核各家的发现源、制作供应商、审核耗时和付费放大。',
      '- 国内平台公开一手内部方法未核到；千瓜为供应商节选，不能替代小红书官方。门槛资料没有通过填表、分享、付费或新增授权取得。','',
      '调查方法继续以[MARKET_RESEARCH.md](../../../MARKET_RESEARCH.md)为唯一权威。本解释不改写AGENTS、角色母本、制作或市场验收标准，不启动在在适配或新监控。','',
      f"事实固定于[面板来源提交](https://github.com/lee164d/zaizai/commit/{review['panelDataCommit']})；外部资料截至2026-10-25。来源类型、阅读范围、13次前台查询和逐项对应见[industry-review.json](industry-review.json)。",'',
      '复现检查：`python build_industry_review.py --check`。','']
    return '\n'.join(out)


def validate(review):
    ids=[s['id'] for s in review['sources']]
    assert len(ids)==len(set(ids))
    pids={p['id'] for p in review['caseExamples']}
    assert review['panelScope']['newMarketPostSamplesThisReview']==0
    for c in review['comparisons']:
        assert set(c['sourceRefs'])<=set(ids)
        assert set(c['panelRefs'])<=pids,(c['id'],set(c['panelRefs'])-pids)
    for f in review.get('familyInterpretation',[]):
        assert set(f['refs'])<=pids
    for s in review['sources']:
        assert s['url'].startswith('https://')
    serialized=json.dumps(review,ensure_ascii=False)
    assert 'rawEvidenceFile' not in serialized and 'bodyExcerpt' not in serialized


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--root',type=Path,default=Path(__file__).parent)
    ap.add_argument('--check',action='store_true')
    args=ap.parse_args()
    review=json.loads((args.root/'industry-review.json').read_text(encoding='utf-8'))
    validate(review)
    text=render(review)
    path=args.root/'INDUSTRY_REVIEW.md'
    if args.check:
        assert path.read_text(encoding='utf-8')==text,'stale INDUSTRY_REVIEW.md'
    else:
        path.write_text(text,encoding='utf-8',newline='\n')
    print(json.dumps({'checked':args.check,'sourcePages':len(review['sources']),'caseFacts':len(review['caseExamples'])}))


if __name__=='__main__':
    main()
