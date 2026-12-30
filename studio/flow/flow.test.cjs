'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { stages, validate } = require('./index.cjs')

const { beat, design, look, demo } = require('../tests/seven-fixture.cjs')
const expected = 'day scan opening verify rank kernel beat design look demo frames generate edit publish review'.split(' ')
const pass = (id, data) => assert.deepEqual(validate(id, data), [], id)
const fail = (id, data, error) => assert.match(validate(id, data).join('，'), error)

test('15 步可直接序列化，字段名唯一，标签和选项有效', () => {
  assert.deepEqual(stages.map(stage => stage.id), expected)
  assert.deepEqual(JSON.parse(JSON.stringify(stages)), stages)
  assert.deepEqual([...new Set(stages.map(stage => stage.group))], ['搜寻', '适配', '制作', '发布'])
  for (const { id, label, fields, description } of stages) {
    assert.match(label, /^\p{Script=Han}{4,6}$/u)
    assert.ok(description && fields.length > 0)
    assert.equal(new Set(fields.map(field => field.key)).size, fields.length)
    for (const { key, label, type, options } of fields) {
      assert.ok(key && label)
      assert.ok(['text', 'long', 'url', 'number', 'choice', 'file', 'bool'].includes(type))
      if (type === 'choice') {
        assert.ok(options.length > 1 && options.every(option => typeof option === 'string' && option.trim()))
        assert.equal(new Set(options).size, options.length)
      }
    }
    fail(id, {}, /请/)
  }
  fail('other', {}, /未找到/)
  fail('day', null, /字段记录/)
  fail('rank', [], /字段记录/)
})

test('当日窗口、未查与真实零值分开保留', () => {
  pass('day', { cutoff: '2026-12-19 13:00 北京时间', trial: '试读受阻，未派发' })
  fail('day', { cutoff: '   ', trial: '已读' }, /截止时间/)
  const counts = Object.freeze({ cn: 60, jp: '60', kr: 57, posts: 0, gap: '韩国 3 个入口截断' })
  pass('scan', counts)
  for (const cn of [61, -1, '1.2', ' ', null, false, [], {}, NaN, Infinity, '0x10', '1e1']) {
    fail('scan', { ...counts, cn }, /中国已核/)
  }
  pass('opening', { reviewed: 0, weak: 0, pending: 3 })
  fail('opening', { reviewed: 1, weak: 2, pending: 0 }, /不能超过/)
  pass('verify', { professional: '缺后窗，暂估', transfer: '待核', spread: '仅同名，待核', feedback: '待核' })
})

test('允许空榜与无 S 收尾，综合上限按 S、A 合计', () => {
  const rank = { s: 0, a: 0, b: 0, c: 0, pending: 0 }
  pass('rank', rank)
  pass('rank', { ...rank, s: '2', a: '3', b: 5, c: 3 })
  fail('rank', { ...rank, s: '3', a: '3' }, /合计最多/)
  fail('rank', { ...rank, b: 6 }, /专项/)
  fail('rank', { ...rank, c: 4 }, /趋势/)
  for (const decision of ['全部暂缓', '无 S 不试做', '待核']) pass('kernel', { decision })
})

test('晋级保留单个原帖和一句内核，先独立核首秒', () => {
  const kernel = { decision: '晋级设计', url: 'https://www.tiktok.com/@shaaaqy/video/7686425125331225877', line: '轻轻一翻，冬天就变得浪漫了' }
  pass('kernel', kernel)
  fail('kernel', { ...kernel, line: '待核' }, /一句话内核/)
  for (const url of ['', [kernel.url], 'javascript:void(0)', 'https://', 'a b', kernel.url + '\n' + kernel.url]) {
    fail('kernel', { ...kernel, url }, /原帖/)
  }
  const point = '翻掌一瞬'
  pass('design', { point, opening: '偏弱' })
  pass('design', { point, opening: '待核' })
  fail('design', { point, opening: '成立' }, /草图/)
  pass('design', design)
  pass('design', { ...design, camera: '设计机位' })
  for (const key of ['file', 'path', 'trial', 'comparison', 'camera']) {
    fail('design', { ...design, [key]: '待核' }, /补充/)
  }
})

test('当日新歌和历史版本同标，千赞不作门槛，实听与两份独立跟拍缺一不可', () => {
  pass('beat', { mode: '待核' })
  pass('beat', beat)
  pass('beat', { ...beat, mode: '念白重音', cut: '3.25', version: '五年前版本，现有新用法' })
  pass('beat', { ...beat, mode: '声音事件', start: '0', end: '7' })
  for (const key of ['fit', 'reaction', 'feeling', 'feedback', 'source', 'reach', 'evidenceA', 'evidenceB', 'postB', 'creatorB']) {
    fail('beat', { ...beat, [key]: '' }, /补充/)
  }
  for (const key of ['heard', 'verified']) fail('beat', { ...beat, [key]: false }, /确认/)
  fail('beat', { ...beat, mode: '未选' }, /选项/)
  fail('beat', { ...beat, arc: '' }, /情绪弧/)
  fail('beat', { ...beat, beats: '8.1s | 实听' }, /片内/)
  fail('beat', { ...beat, beats: '第 1 拍' }, /片内/)
  fail('beat', { ...beat, beats: '0s | 拟定 | 预设' }, /实听/)
  assert.match(validate('design', { ...design, trial: 'asset:1' },
    { attachments: [{ id: '1', branch: '另一个候选' }], branch: '当前候选' }).join(), /当前候选/)
  fail('beat', { ...beat, end: 18.16 }, /相隔 7 秒/)
  for (const duration of [6.99, 7.01, 15]) fail('beat', { ...beat, duration }, /7 秒/)
  for (const cut of [0, 7, 9]) fail('beat', { ...beat, cut }, /切换点/)
  fail('beat', { ...beat, creatorB: ' @样例甲 ' }, /独立创作者/)
  fail('beat', { ...beat, postB: beat.postA + '/?share=1' }, /重复/)
  fail('beat', { ...beat, postB: 'https://www.tiktok.com/@other' }, /跟拍原帖/)
  fail('beat', { ...beat, postA: 'https://www.tiktok.com/@a/video/1', postB: 'https://m.tiktok.com/@A/video/2' }, /独立创作者/)
  fail('beat', { ...beat, postA: 'https://instagram.com/reel/Aa/', postB: 'https://www.instagram.com/account/p/Aa?x=1' }, /重复/)
  const note = '6b1bc6ac000000000c00e88f'
  fail('beat', { ...beat, postA: 'https://www.xiaohongshu.com/explore/' + note, postB: 'https://www.xiaohongshu.com/search_result/' + note }, /重复/)
})

test('内容优先可缺选品证据，商业优先需需求、供给与独立采用', () => {
  const states = '同色系围巾松紧变化'
  pass('look', { decision: '暂缓' })
  fail('look', { decision: '内容优先', states }, /分镜/)
  pass('look', { ...look, states })
  fail('look', { decision: '商业优先', states, demand: '待核' }, /需求变化/)
  pass('look', { ...look, decision: '商业优先', states, demand: '示例需求对照', supply: '示例多厂上新', adoption: '示例采用证据' })
})

test('返工不需伪造回片，通过时核小样三问、写实首秒和动作衔接', () => {
  for (const id of ['demo', 'frames', 'generate', 'edit']) {
    pass(id, { decision: '返工', opening: '偏弱' })
    pass(id, { decision: '待核', opening: '待核' })
  }
  pass('demo', demo)
  fail('demo', { ...demo, duration: 3 }, /7 秒/)
  fail('demo', { ...demo, mix: false }, /一轨/)
  fail('demo', { ...demo, focus: false }, /主看点/)
  fail('demo', { ...demo, still: 'true' }, /静音截帧/)
  fail('demo', { ...demo, file: ['a', 'b'] }, /单个文件/)
  const frames = { decision: '通过', opening: '成立', proxy: '白模.mp4', shots: '0 | 首帧.png\n4.4 | 切前.png\n4.6 | 切后.png\n6.98 | 尾帧.png', matched: true, prompt: '视频仅管动作与机位，成图按时码决定全部外观', file: '对照.png', continuity: '落爪与尾根连续' }
  pass('frames', frames)
  fail('frames', { ...frames, opening: '待核' }, /首秒成立/)
  const old = { decision: '通过', file: '拼图.png', opening: '成立', continuity: '已核实' }
  fail('frames', old, /纯白模/)
  fail('frames', { ...frames, proxy: '草图.jpg' }, /纯白模/)
  fail('frames', { ...frames, shots: '0 | 对照.png' }, /至少需要两张/)
  fail('frames', { ...frames, shots: '0 | 同图.png\n2 | 同图.png' }, /重复/)
  fail('frames', { ...frames, shots: '0 | a.png\n3 | b.jpg\n2 | 末.jpg' }, /递增/)
  fail('frames', { ...frames, shots: '0 | a.png\n? | b.png' }, /每行/)
  fail('frames', { ...frames, shots: '0 | a.png\n2 | b.mp4' }, /图片引用/)
  fail('frames', { ...frames, matched: false }, /已逐项/)
  fail('frames', { ...frames, prompt: '待核' }, /提示词/)
  const refs = { ...frames, proxy: 'asset:v', shots: '0 | asset:a\n6.98 | asset:b' }
  const ctx = { duration: 7, cut: 3.17, branch: '甲', attachments: [
    { id: 'v', mime: 'video/mp4', sha: 'video' },
    { id: 'a', mime: 'image/png', sha: 'a', branch: '甲' },
    { id: 'b', mime: 'image/png', sha: 'b', branch: '甲' }
  ] }
  assert.deepEqual(validate('frames', refs, ctx), [])
  const check = (changes, pattern) => assert.match(validate('frames', { ...refs, ...changes }, ctx).join(), pattern)
  check({ proxy: 'asset:a' }, /纯白模/)
  check({ shots: '0 | asset:a\n5 | asset:缺' }, /图片引用/)
  check({ shots: '0 | a.png\n7.1 | b.png' }, /时长/)
  check({ shots: '0 | a.png\n3 | b.png' }, /切换后/)
  ctx.attachments[2].branch = '乙'
  check({}, /图片引用/)
  ctx.attachments[2].branch = '甲'
  ctx.attachments[2].sha = 'a'
  check({}, /重复/)
  fail('generate', { decision: '通过', file: '回片.mp4', continuity: '正常' }, /授权/)
  pass('generate', { decision: '通过', file: '回片.mp4', continuity: '切前切后支撑一致', prompt: '按第11步', usage: '模拟授权，无实际消耗' })
  const edit = { decision: '通过', duration: 7, cut: 4.5, matched: true, file: '成片.mp4' }
  pass('edit', edit)
  fail('edit', { ...edit, duration: 10 }, /7 秒/)
  assert.match(validate('edit', edit, { cut: 2 }).join(), /与第七步不同/)
  fail('edit', { ...edit, cut: 10 }, /切换点/)
  pass('edit', { ...edit, decision: '返工', duration: 16, matched: false })
})

test('发布需实际回执和分项确认，未知留空，等时复盘允许待验', () => {
  pass('publish', { decision: '暂缓', approved: false })
  const published = {
    decision: '已发布', url: 'https://example.org/post', time: '2026-12-19 13:00 +08:00',
    approved: true, rights: true, ai: true, disclosure: true
  }
  pass('publish', published)
  for (const key of ['approved', 'rights', 'ai', 'disclosure', 'time', 'url']) {
    fail('publish', { ...published, [key]: null }, /请/)
  }
  pass('review', { decision: '待验', completion: '', saveRate: null, cohort: '无同条件对照' })
  const review = { decision: '已对照', hours: 1.5, cohort: '同号同片长同帖龄', retention: 100, completion: '53.5', saveRate: 0 }
  pass('review', review)
  fail('review', { ...review, hours: 0 }, /观察时长/)
  fail('review', { ...review, completion: 100.1 }, /完播率/)
  fail('review', { ...review, saveRate: -1 }, /收藏率/)
})

test('制作台只带入当前候选通过的感受与选段，旧草稿保留在原步骤', async () => {
  const { state } = await import('../public/base.js')
  const { stageForm } = await import('../public/forms.js')
  const branch = 'https://example.invalid/post'
  const flow = stages.map(s => ({ id: s.id, state: 'passed', ref: s.id + '|' + branch }))
  state.setup = { stages, derivedFields: {}, statusText: {} }
  state.branch = branch
  state.run = {
    flows: { [branch]: flow }, archived: [], attachments: [], auto: {}, timeline: [], versions: {},
    kernels: { [branch]: { line: '样例' } }, values: [
      { id: 'beat', branch: 'https://example.invalid/other', values: { ...beat, feeling: '另一候选' } },
      { id: 'beat', branch, values: beat, ref: 'beat|' + branch }
    ]
  }
  const entry = stageForm('beat').body
  for (const field of stages.find(s => s.id === 'beat').fields) assert.ok(entry.includes('name="' + field.key + '"'))
  const camera = stageForm('design').body
  assert.ok(camera.includes(beat.reaction) && camera.includes(beat.feeling))
  assert.ok(!camera.includes('另一候选') && !camera.includes('name="scene"'))
  assert.ok(camera.indexOf('name="file"') < camera.indexOf('name="trial"'))
  state.run.values.push({ id: 'design', branch, ref: 'design|' + branch, values: { scene: '旧版内容' } })
  assert.ok(stageForm('design').body.includes('旧版内容'))
  flow.find(s => s.id === 'beat').state = 'review'
  assert.ok(!stageForm('look').body.includes(beat.reaction))
})
