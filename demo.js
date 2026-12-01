// The public prototype keeps each visitor's simulated portfolio in their browser.
(() => {
  const key = 'batrenda-public-demo-v1'
  const symbols = new Set(window.batrendaCompanies.map(company => company.symbol))
  const watchSymbols = new Set([...symbols,...window.batrendaFunds.map(fund => fund.symbol)])
  const bist = new Set(window.batrendaCompanies.filter(company => company.currency === 'TL').map(company => company.symbol))
  const fresh = () => ({
    watch:['NVDA','TUPRS'],trades:[],cash:8000,realized:0,holdings:{},revision:0
  })
  let fallback = fresh()
  let financials
  let feed
  function read() {
    try {
      const profile = JSON.parse(localStorage.getItem(key))
      if (Number.isSafeInteger(profile?.revision) && Array.isArray(profile.watch) &&
          Array.isArray(profile.trades) && profile.holdings) return profile
    } catch {}
    return fallback
  }
  function save(profile) {
    profile.revision++
    fallback = profile
    try { localStorage.setItem(key,JSON.stringify(profile)) } catch {}
    return snapshot(profile)
  }
  function snapshot(profile) {
    let unrealized = 0
    for (const holding of Object.values(profile.holdings)) {
      if (holding.value === null) {
        unrealized = null
        break
      }
      unrealized += holding.value - holding.cost
    }
    return {...profile,unrealized,equity:unrealized === null ? null :
      profile.cash + Object.values(profile.holdings).reduce((sum,holding) => sum+holding.value,0)}
  }
  function number(value,places) {
    const text = String(value ?? '').trim().replace(',','.')
    const parsed = Number(text)
    if (!new RegExp('^\\d{1,8}(?:\\.\\d{1,'+places+'})?$').test(text) || parsed <= 0 || parsed > 10000000) {
      throw new Error('Pozitif ve geçerli bir sayı gir.')
    }
    return parsed
  }
  const worth = (micro,price,fx) => Math.round(micro/1000000 * price/fx * 100)
  function quote(body) {
    return {price:number(body.price,4),fx:bist.has(body.symbol) ? number(body.fx,4) : 1}
  }
  function transact(profile,body) {
    const {symbol,side,token} = body
    if (!['buy','sell'].includes(side)) throw new Error('Geçersiz işlem türü.')
    if (profile.trades.some(order => order.token === token)) return snapshot(profile)
    if (profile.trades.length >= 3000) throw new Error('Demo işlem sınırına ulaşıldı.')
    const micro = Math.round(number(body.quantity,6)*1000000)
    const {price,fx} = quote(body)
    const cents = worth(micro,price,fx)
    if (cents < 1 || cents > 100000000) throw new Error('İşlem tutarı 0,01–1.000.000 USD aralığında olmalı.')
    const holding = profile.holdings[symbol] || {micro:0,cost:0,value:null,mark:null}
    if (side === 'buy') {
      if (cents > profile.cash) throw new Error('Sanal nakit bu alım için yetersiz.')
      profile.cash -= cents
      holding.micro += micro
      holding.cost += cents
    } else {
      if (micro > holding.micro) throw new Error('Satış adedi açık pozisyonu aşıyor.')
      const allocated = Math.round(holding.cost*micro/holding.micro)
      profile.cash += cents
      profile.realized += cents-allocated
      holding.micro -= micro
      holding.cost -= allocated
    }
    if (holding.micro) {
      holding.value = holding.mark ? worth(holding.micro,holding.mark.price,holding.mark.fx) : null
      profile.holdings[symbol] = holding
    } else delete profile.holdings[symbol]
    profile.trades.push({token,symbol,side,micro,price,fx,cents,at:new Date().toISOString()})
    return save(profile)
  }
  window.batrendaDemoApi = async (path,body) => {
    if (path === 'session') return {role:'reader',invite_mode:false}
    if (path === 'feed') {
      feed ||= fetch('./company-feed.json').then(response => {
        if (!response.ok) throw new Error('Şirket açıklamaları yüklenemedi.')
        return response.json()
      }).catch(() => {
        feed = null
        return {items:[],sources:[]}
      })
      return feed
    }
    if (path === 'ratings') return {items:[]}
    if (path === 'notices' || path === 'notices/read') return {items:[],unread:0}
    if (path === 'market-financials' || path.startsWith('financials?')) {
      financials ||= fetch('./financial-data.json').then(response => {
        if (!response.ok) throw new Error('Demo finansal verilerine erişilemedi.')
        return response.json()
      }).catch(error => { financials = null; throw error })
      const data = await financials
      if (path === 'market-financials') return {documents:Object.fromEntries(Object.entries(data).map(([symbol,report]) => {
        if (!report) return [symbol,null]
        const {period_end,currency,items,focus} = report
        return [symbol,{period_end,currency,items,focus}]
      }))}
      const symbol = new URLSearchParams(path.split('?')[1]).get('symbol')
      return {document:symbols.has(symbol) ? data[symbol] ?? null : null}
    }
    const profile = read()
    if (path === 'profile') return snapshot(profile)
    if (path === 'watch') {
      if (!watchSymbols.has(body?.symbol) || typeof body.enabled !== 'boolean') throw new Error('Geçersiz takip seçimi.')
      profile.watch = profile.watch.filter(item => item !== body.symbol)
      if (body.enabled) profile.watch.push(body.symbol)
      return save(profile)
    }
    if (!symbols.has(body?.symbol)) throw new Error('Bu işlem paylaşım demosunda kullanılamıyor.')
    if (path === 'trade') return transact(profile,body)
    if (path === 'mark') {
      const holding = profile.holdings[body.symbol]
      if (!holding) throw new Error('Elle değerleme için açık sanal pozisyon gerekir.')
      const mark = quote(body)
      const value = worth(holding.micro,mark.price,mark.fx)
      if (value > 100000000) throw new Error('Değerleme 1.000.000 USD sınırını aşıyor.')
      holding.mark = mark
      holding.value = value
      return save(profile)
    }
    throw new Error('Bu işlem paylaşım demosunda kullanılamıyor.')
  }
})()
