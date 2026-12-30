'use strict'

const { postId } = require('../../.agents/skills/zaizai-comment-core-search/scripts/check-source.cjs')

// These checks apply to one record only. A pending record is never proof of clearance.
function needed(id, values) {
  const { decision } = values
  if (id === 'kernel' && decision === '晋级设计') return ['url', 'line']
  if (id === 'beat' && values.mode !== '待核') {
    return ['fit', 'version', 'source', 'reach', 'creatorA', 'postA', 'evidenceA', 'creatorB', 'postB', 'evidenceB',
      'verified', 'feeling', 'feedback', 'start', 'end', 'duration', 'cut', 'beats', 'arc', 'reaction', 'heard']
  }
  if (id === 'design' && values.opening === '成立') return ['point', 'sketch', 'file', 'path', 'trial', 'comparison', 'camera']
  if (id === 'look' && decision === '内容优先') return ['story', 'states']
  if (id === 'look' && decision === '商业优先') return ['story', 'states', 'demand', 'supply', 'adoption']
  if (id === 'publish' && decision === '已发布') return ['url', 'time', 'approved', 'rights', 'ai', 'disclosure']
  if (id === 'review' && decision === '已对照') return ['hours', 'cohort']
  if (decision !== '通过') return []
  if (id === 'demo') return ['file', 'duration', 'mix', 'comparison', 'anticipation', 'still', 'focus']
  if (id === 'frames') return ['proxy', 'shots', 'prompt', 'matched', 'continuity']
  if (id === 'generate') return ['file', 'continuity', 'prompt', 'usage']
  if (id === 'edit') return ['duration', 'cut', 'file', 'matched']
  return []
}

function validNumber(value, field) {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value))) return false
  const n = Number(value)
  if (!Number.isFinite(n) || n < field.min || (field.max != null && n > field.max)) return false
  return field.step !== 1 || Number.isSafeInteger(n)
}

function validUrl(value) {
  if (!/^https?:\/\/[^/\s]+[^\s]*$/i.test(value)) return false
  return URL.canParse(value)
}

// Only common aliases can be ruled out locally. Editorial independence, reach
// and the actual audio excerpt must be checked against the linked originals.
function followUp(raw) {
  if (typeof raw !== 'string' || !validUrl(raw)) return
  const u = new URL(raw)
  const host = u.hostname.replace(/^(www|m)\./, '')
  const path = u.pathname.replace(/\/+$/, '')
  if (u.username || u.password || !path) return
  if (['tiktok.com', 'instagram.com', 'xiaohongshu.com'].includes(host)) {
    const id = postId(raw)
    if (!id) return
    const owner = host === 'tiktok.com' ? path.split('/')[1] : ''
    return { key: host + '/' + (host === 'xiaohongshu.com' ? id.toLowerCase() : id), owner: owner.toLowerCase() }
  }
  // Other countries and platforms are allowed. Ignore tracking parameters.
  const video = host === 'youtu.be' ? path.slice(1) : host === 'youtube.com' &&
    (u.searchParams.get('v') || path.match(/^\/(?:shorts|embed)\/([^/]+)/)?.[1])
  return { key: video ? 'youtube.com/' + video : host + path }
}

function checkMusic(data, numbers, errors) {
  const { start, end } = numbers
  if (start != null && end != null && Math.abs(end - start - 7) > 1e-7) errors.push('原音源起止必须相隔 7 秒')
  const a = followUp(data.postA), b = followUp(data.postB)
  if (!a || !b) errors.push('请提供两条可回查的跟拍原帖，主页不能代替原帖')
  else if (a.key === b.key) errors.push('同一条跟拍不能重复计数')
  const name = s => typeof s === 'string' ? s.normalize('NFKC').replace(/^@/, '').trim().toLowerCase() : ''
  if ((a?.owner && a.owner === b?.owner) || (name(data.creatorA) && name(data.creatorA) === name(data.creatorB))) {
    errors.push('需要两位独立创作者，同一账号或团队只算一位')
  }
  if (typeof data.beats === 'string') {
    const marks = data.beats.split(/\r?\n/).map(line => line.trim().match(/^(\d+(?:\.\d+)?)\s*(?:[sS]|秒)/)).filter(Boolean)
    if (!marks.length || marks.some(m => Number(m[1]) > 7)) errors.push('逐拍时码使用片内 0 至 7 秒，例如 0.5s | 实听 | 停顿')
    if (marks.length && marks.every(m => /拟定/.test(m.input))) errors.push('只有拟定拍位，请先实听并标明实际转折')
  }
}

// The offline validator checks references only. Studio also resolves registered media.
function checkPackage(data, errors, { attachments, branch, duration = 7, cut } = {}) {
  function media(value, kind) {
    if (typeof value !== 'string' || !value) return
    const ref = value.trim()
    if (/^asset:\S+$/.test(ref)) {
      if (!attachments) return ref
      const item = attachments.find(a => 'asset:' + a.id === ref && (!a.branch || a.branch === branch))
      if (item?.mime?.startsWith(kind + '/') && item.sha) return item.sha
    } else {
      const path = ref.split(/[?#]/)[0].replaceAll('\\', '/')
      const ext = kind === 'video' ? /\.(mp4|mov|webm)$/i : /\.(png|webp|jpg|jpeg|avif)$/i
      if (ext.test(path) && !/^asset:|[\r\n|]/i.test(ref)) {
        return /^https?:\/\//i.test(path) ? path : path.toLowerCase().replace(/(^|\/)\.\//g, '$1')
      }
    }
    errors.push(kind === 'video' ? '请核对纯白模视频引用' : '请核对写实图片引用')
  }
  media(data.proxy, 'video')
  if (typeof data.shots !== 'string') return
  const seen = new Set()
  let last = -1
  for (const line of data.shots.split(/\r?\n/).map(x => x.trim()).filter(Boolean)) {
    const m = /^(\d+(?:\.\d+)?)\s*[秒s]?\s*[|｜]\s*(.+)$/.exec(line)
    if (!m) { errors.push('关键帧每行填写「秒数 | 独立图片」'); break }
    const time = Number(m[1])
    if (!Number.isFinite(time) || (last < 0 ? time !== 0 : time <= last) || time > duration) {
      errors.push('关键帧时码须从 0 秒起递增，不超出本片时长')
      break
    }
    last = time
    const key = media(m[2], 'image')
    if (!key) break
    if (seen.has(key)) { errors.push('关键帧不能重复引用同一张图片'); break }
    seen.add(key)
  }
  if (seen.size < 2) errors.push('至少需要两张不同的完成态写实关键帧原图')
  if (last >= 0 && last <= cut) errors.push('请补充切换后的完成态写实关键帧')
}

module.exports = function createValidator(stages) {
  const byId = new Map(stages.map(stage => [stage.id, stage]))
  return function validate(stageId, values = {}, context) {
    const stage = byId.get(stageId)
    if (!stage) return ['未找到该流程步骤']
    if (!values || typeof values !== 'object' || Array.isArray(values)) return ['请提供该步骤的字段记录']

    const errors = []
    const fields = stage.fields
    const data = {}
    for (const { key } of fields) {
      const value = Object.hasOwn(values, key) ? values[key] : undefined
      data[key] = typeof value === 'string' ? value.trim() : value
    }
    const conditional = needed(stageId, data)
    const numbers = {}
    for (const field of fields) {
      const { key, label, type } = field
      const value = data[key]
      const evidence = conditional.includes(key)
      const required = field.required || evidence
      const unknown = evidence && ['待核', '待验', '待测', '未知', '未核'].includes(value)
      if (value == null || value === '' || unknown) {
        if (required) errors.push(type === 'bool' ? `请确认「${label}」` : `请补充「${label}」`)
        continue
      }
      if (type === 'number') {
        if (validNumber(value, field)) numbers[key] = Number(value)
        else {
          const range = field.max == null ? '非负' : `0～${field.max} 之间的`
          errors.push(`「${label}」请填${range}${field.step === 1 ? '整数' : '数值'}`)
        }
      } else if (type === 'bool') {
        if (typeof value !== 'boolean' || (required && !value)) errors.push(`请确认「${label}」`)
      } else if (typeof value !== 'string') {
        errors.push(`「${label}」请填写单个${type === 'file' ? '文件引用' : '文本值'}`)
      } else if (type === 'file' && evidence && value.startsWith('asset:') && context?.attachments &&
        !context.attachments.some(a => 'asset:' + a.id === value && (!a.branch || a.branch === context.branch))) {
        errors.push(`「${label}」需为本轮且属于当前候选的素材`)
      } else if (type === 'choice' && !field.options.includes(value)) {
        errors.push(`请从「${label}」的选项中选择`)
      } else if (type === 'url' && !validUrl(value)) {
        errors.push(`「${label}」请填写完整的网页链接`)
      }
    }

    if (stageId === 'opening' && numbers.weak > numbers.reviewed) errors.push('偏弱作品数不能超过已判断作品数')
    if (stageId === 'rank' && numbers.s + numbers.a > 5) errors.push('综合榜 S 和 A 合计最多 5 条')
    if (stageId === 'beat' && data.mode !== '待核') checkMusic(data, numbers, errors)
    if (stageId === 'frames' && data.decision === '通过') {
      if (data.opening !== '成立') errors.push('写实首秒成立后才能通过关键帧验收')
      checkPackage(data, errors, context)
    }
    if ((stageId === 'beat' && data.mode !== '待核') || (['demo', 'edit'].includes(stageId) && data.decision === '通过')) {
      const { duration, cut } = numbers
      if (duration != null && duration !== 7) errors.push('本阶段选段、完整小样和成片须为 7 秒')
      if (cut === 0 || cut >= duration) errors.push('切换点应在开头之后、结束之前')
      if (stageId === 'edit' && context?.cut != null && cut !== Number(context.cut)) errors.push('切换点与第七步不同，请先复核选段与运镜')
    }
    if (stageId === 'review' && data.decision === '已对照' && numbers.hours === 0) {
      errors.push('等时对照需要大于零的观察时长')
    }
    return errors
  }
}
