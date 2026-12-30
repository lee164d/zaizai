'use strict'

// Synthetic observations for isolated tests only. No network or production records.
const beat = {
  fit: '测试。翻掌保留原声停顿。', version: '测试版本，原速', source: 'https://example.invalid/sound',
  reach: '测试。当天 09:00 共 11 次采用，首次见于今日。',
  postA: 'https://example.invalid/a', creatorA: '样例甲', evidenceA: '测试。2 小时 310 赞，可比 90',
  postB: 'https://example.invalid/b', creatorB: '样例乙', evidenceB: '测试。1 小时 410 赞，可比 260',
  verified: true, feeling: '等到它也回应我了', feedback: '仅为测试。也可能在夸灯光。',
  start: 11.15, end: 18.15, duration: 7, cut: 4.5, mode: '乐句八拍',
  beats: '0.2s | 实听 | 测试开始\n4.5s | 实听 | 测试停顿',
  arc: '指尖、翻掌、停留', reaction: '4.5 秒先看空位，再看它主动靠近', heard: true
}
const design = {
  point: '翻掌后它凑近', opening: '成立', sketch: '指尖先入画，掌心翻开时揭晓',
  file: '测试走线图.svg', path: '4.3 秒停在掌缘，留出回应的位置。', trial: '两种机位测试.mp4',
  comparison: '内部对照，固定更清楚，观众反应待验。', camera: '固定机位'
}
const look = { decision: '内容优先', story: '翻掌，停住，回应。衣料轻响，暖白色。', states: '浅灰针织到暖白针织' }
const demo = { decision: '通过', file: '小样.mp4', comparison: '内部判断，真实反馈待验', duration: 7, mix: true, anticipation: true, still: true, focus: true }

module.exports = { beat, design, look, demo }
