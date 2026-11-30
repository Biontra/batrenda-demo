'use strict'

const researchScales = [
  [['sat','sell'],['tut','hold'],['al','buy']],
  [['olumsuz','negative'],['notr','neutral'],['olumlu','positive']]
]

function researchMovement(row) {
  const key = label => normalize((label || '').trim().replace(/\s+/g,' '))
  const before = key(row.previous_view)
  const after = key(row.new_view)
  if (!before || !after) return 'other'
  if (before === after) return 'steady'
  for (const scale of researchScales) {
    const oldRank = scale.findIndex(grade => grade.includes(before))
    const newRank = scale.findIndex(grade => grade.includes(after))
    if (oldRank < 0 || newRank < 0) continue
    if (newRank === oldRank) return 'steady'
    return newRank > oldRank ? 'up' : 'down'
  }
  return 'other'
}

function researchSnapshot(events, symbol, days, now = Date.now()) {
  const cutoff = new Date(now - days * 86400000).toISOString().slice(0,10)
  const today = new Date(now).toISOString().slice(0,10)
  const history = events.filter(row => row.symbol === symbol && row.source_date >= cutoff && row.source_date <= today)
    .sort((a,b) => b.source_date.localeCompare(a.source_date) ||
      (b.published_at || '').localeCompare(a.published_at || '') || b.id - a.id)
  const latest = new Map()
  for (const entry of history) {
    const key = entry.institution.trim().replace(/\s+/g,' ').toLocaleLowerCase('tr')
    if (!latest.has(key)) latest.set(key,entry)
  }
  const rows = [...latest.values()]
  const byCurrency = new Map()
  for (const row of rows) {
    const value = Number(row.new_target)
    if (!row.allow_aggregates || !row.currency || !Number.isFinite(value) || value <= 0) continue
    if (!byCurrency.has(row.currency)) byCurrency.set(row.currency,[])
    byCurrency.get(row.currency).push(value)
  }
  const ranges = [...byCurrency].map(([currency,values]) => {
    values.sort((a,b)=>a-b)
    const count = values.length
    const median = (values[Math.floor((count-1)/2)]+values[Math.floor(count/2)])/2
    return {currency,count,min:values[0],max:values[count-1],median}
  })
  return {history,rows,ranges}
}
