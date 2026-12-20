'use strict'

// These checks apply to one record only. A pending record is never proof of clearance.
function needed(id, values) {
  const { decision } = values
  if (id === 'kernel' && decision === '晋级设计') return ['url', 'line']
  if (id === 'design' && values.opening === '成立') return ['sketch']
  if (id === 'beat' && ['乐句八拍', '念白重音'].includes(values.mode)) {
    return ['version', 'duration', 'cut', 'beats', 'arc']
  }
  if (id === 'look' && decision === '内容优先') return ['states']
  if (id === 'look' && decision === '商业优先') return ['states', 'demand', 'supply', 'adoption']
  if (id === 'publish' && decision === '已发布') return ['url', 'time', 'approved', 'rights', 'ai', 'disclosure']
  if (id === 'review' && decision === '已对照') return ['hours', 'cohort']
  if (decision !== '通过') return []
  if (id === 'demo') return ['file', 'anticipation', 'still', 'focus']
  if (id === 'frames' || id === 'generate') return ['file', 'continuity']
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

module.exports = function createValidator(stages) {
  const byId = new Map(stages.map(stage => [stage.id, stage]))
  return function validate(stageId, values = {}) {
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
      } else if (type === 'choice' && !field.options.includes(value)) {
        errors.push(`请从「${label}」的选项中选择`)
      } else if (type === 'url' && !validUrl(value)) {
        errors.push(`「${label}」请填写完整的网页链接`)
      }
    }

    if (stageId === 'opening' && numbers.weak > numbers.reviewed) errors.push('偏弱作品数不能超过已判断作品数')
    if (stageId === 'rank' && numbers.s + numbers.a > 5) errors.push('综合榜 S 和 A 合计最多 5 条')
    if (stageId === 'frames' && data.decision === '通过' && data.opening !== '成立') {
      errors.push('写实首秒成立后才能通过关键帧验收')
    }
    if ((stageId === 'beat' && data.mode !== '待核') || (stageId === 'edit' && data.decision === '通过')) {
      const { duration, cut } = numbers
      if (duration < 7 || duration > 15) errors.push('一次切换的总时长应为 7～15 秒')
      if (cut === 0 || cut >= duration) errors.push('切换点应在开头之后、结束之前')
    }
    if (stageId === 'review' && data.decision === '已对照' && numbers.hours === 0) {
      errors.push('等时对照需要大于零的观察时长')
    }
    return errors
  }
}
