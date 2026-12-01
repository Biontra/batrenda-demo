'use strict'
const byId = id => document.getElementById(id)
const stockList = window.batrendaCompanies
const stocks = Object.fromEntries(stockList.map(stock => [stock.symbol,stock]))
const fundList = window.batrendaFunds.map(fund => ({...fund,market:'Fon'}))
const funds = Object.fromEntries(fundList.map(fund => [fund.symbol,fund]))
const instrumentList = [...stockList,...fundList]
const instruments = {...stocks,...funds}
const instrumentRoute = (symbol,section = '') => Object.hasOwn(funds,symbol) ? 'fon/' + symbol :
  'hisse/' + symbol + (section ? '/' + section : '')
const sourceCards = [
  {id:'nvda-fy27q3',kind:'filing',symbol:'NVDA',date:'2026-11-17',source:'NVIDIA Newsroom',
   url:'https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2027/',
   title:'NVIDIA, çeyreklik gelirini 115,8 milyar dolar açıkladı',
   summary:'Şirketin geliri önceki yılın aynı çeyreğine göre %103 arttı. Veri merkezi geliri 107,6 milyar dolar olarak açıklandı.',
   context:'Rakamlar NVIDIA’nın 2027 mali yılı üçüncü çeyreğine ait. Kaynakta gelir kırılımı, brüt marj ve karşılaştırma tablosu var.'},
  {id:'tuprs-2026q3',kind:'filing',symbol:'TUPRS',date:'2026-11-06',source:'KAP · Tüpraş',
   url:'https://www.kap.org.tr/tr/Bildirim/1694197',
   title:'Tüpraş dokuz aylık konsolide raporunu yayımladı',
   summary:'30 Eylül 2026’da sona eren döneme ait konsolide tablolar ve rapor eki KAP üzerinden erişime açıldı.',
   context:'Bildirim tipi finansal rapor. Tablo değerleri KAP’ta bin TL cinsinden sunuluyor.'},
  {id:'msft-fy27q1',kind:'filing',symbol:'MSFT',date:'2026-10-28',source:'Microsoft Yatırımcı İlişkileri',
   url:'https://www.microsoft.com/en-us/investor/earnings/fy-2027-q1/press-release-webcast',
   title:'Microsoft çeyreklik gelirini 92,3 milyar dolar açıkladı',
   summary:'Şirket geçen yılın aynı dönemine göre %19 gelir artışı bildirdi. Faaliyet kârı 45,9 milyar dolar oldu.',
   context:'Sonuçlar 30 Eylül 2026’da biten çeyreğe ait. Kaynakta faaliyet segmentlerinin açıklamaları ve finansal tablolar bulunuyor.'}
]
const demoCard = {
  id:'sample-rating',kind:'demo',symbol:'ORNEK',date:'2026-11-20',source:'Kurgu kurum · Örnek Araştırma',
  title:'Analist görüşü kartı nasıl görünür?',
  summary:'Nötr → Olumlu · Hedef fiyat 100 → 110 USD.',
  context:'Kurgu gerekçe: örnek şirketin marjı beklentiyi aştı. Bu kart bir gerçek hisseye veya kuruma bağlı değildir.'
}
const sourceById = Object.fromEntries(sourceCards.map(card => [card.id,card]))
const key = 'batrenda-local-prototype-v1'
const base = () => ({watch:['NVDA','TUPRS'],trades:[],articles:[]})
let state = base()
let storageOk = true
let draft = null
let linkedCards = []
let inbox = []
let capabilities = null
let linkedBusy = false
let profile = null
let profileBusy = false
let pendingOrder = null
let currentStock = null
let pendingStockCard = null
let financialRequest = 0
let compareRequest = 0
let comparison = null
let marketReports = null
let marketLoading = false
let bulletinFilter = ''
let directoryExpanded = false
let trendPoints = []
let trendCurrency = ''
let trendSelection = null
let session = null
let sessionCheck = null
let notices = null
let noticeSequence = 0
let markingNotices = false
let ratingsFeed = []
let researchRatings = []
let exampleMode = false
let movementFilter = ''
let ratingsQueue = []
let ratingLicenses = []
let ratingBusy = false
let importPreview = null
const financialCache = new Map()
const localEdits = new Map()

function readState() {
  if (!storageOk) return state
  try {
    const value = localStorage.getItem(key)
    if (!value) return base()
    const parsed = JSON.parse(value)
    if (!Array.isArray(parsed.watch) || !Array.isArray(parsed.trades) || !Array.isArray(parsed.articles)) return base()
    return parsed
  } catch {
    storageOk = false
    return state
  }
}
function saveState(next) {
  state = next
  try { localStorage.setItem(key,JSON.stringify({articles:next.articles,watch:[],trades:[]})) } catch { storageOk = false }
  render()
}
function escape(value) {
  return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))
}
function info(id, text, error = false) {
  const node = byId(id)
  node.textContent = text
  node.toggleAttribute('data-error',error)
}
const money = new Intl.NumberFormat('tr-TR',{style:'currency',currency:'USD',currencyDisplay:'code'})
const unit = new Intl.NumberFormat('tr-TR',{maximumFractionDigits:6})
const date = new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Istanbul'})
const displayMoney = cents => money.format(cents / 100)
const quantity = micros => unit.format(micros / 1000000)

function cardHtml(card) {
  const stock = stocks[card.symbol]
  const label = {rating:'Dış analist görüşü',filing:'Şirket açıklaması',demo:'Sentetik analist örneği',local:'Yerel editör kartı',server:'Resmî kaynak · editör onaylı'}[card.kind]
  const watched = state.watch.includes(card.symbol)
  const dateLabel = date.format(new Date(card.date + 'T12:00:00Z'))
  const source = card.url ? '<a data-track-source target="_blank" rel="noopener noreferrer" href="' + escape(card.url) + '">' + escape(card.source) + ' ↗</a>' : escape(card.source)
  const title = card.kind === 'server' ? `<a class="card-title-link" data-stock="${escape(card.symbol)}" data-stock-card="${escape(card.id)}"
    href="#hisse/${escape(card.symbol)}/${escape(card.id)}">${escape(card.title)}</a>` : escape(card.title)
  return `<article class="card" data-card-id="${escape(card.id ?? '')}">
    <div class="meta"><span class="pill ${card.kind}">${label}</span>
    ${stock ? `<a class="symbol-link" data-stock="${stock.symbol}" href="#hisse/${stock.symbol}">${escape(stock.market + ' · ' + stock.symbol)}</a>` : '<strong>Kurgu hisse</strong>'}<time datetime="${escape(card.date)}">${dateLabel}</time>
    ${stock ? `<button type="button" class="secondary star" data-watch="${stock.symbol}" aria-pressed="${watched}">${watched ? '✓ Takipte' : '+ Takip et'}</button>` : ''}</div>
    <h2>${title}</h2><p>${escape(card.summary)}</p>
    <p class="source">Kaynak · ${source}</p>
    ${card.context ? `<details><summary>Bağlam</summary><p>${escape(card.context)}</p></details>` : ''}
  </article>`
}
function articleCard(article) {
  const source = sourceById[article.sourceId]
  return source && {...source,id:article.id,kind:'local',title:article.title,summary:article.summary,context:''}
}
function allCards() {
  const notices = new Map()
  for (const card of [...sourceCards,...state.articles.map(articleCard).filter(Boolean),...linkedCards]) {
    const url = new URL(card.url)
    const host = url.hostname.replace(/^www[.]/,'')
    const key = card.symbol + ':' + host + url.pathname.replace(/[/]$/,'')
    const previous = notices.get(key)
    if (previous?.kind !== 'server' ||
        card.occurred_at > previous.occurred_at ||
        (card.occurred_at === previous.occurred_at && card.revision_id > previous.revision_id)) {
      notices.set(key,card)
    }
  }
  return [...notices.values(),demoCard,...ratingsFeed].sort((a,b) => b.date.localeCompare(a.date))
}
function normalize(text) {
  return text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replaceAll('ı','i')
}
function cardsHtml(cards,empty) {
  return cards.length ? cards.map(cardHtml).join('') : '<p class="empty">' + empty + '</p>'
}
function editorialItem(card, onStockPage = false, featured = false) {
  const dateLabel = date.format(new Date(card.date + 'T12:00:00Z'))
  const source = card.url ? `<a data-track-source href="${escape(card.url)}" target="_blank"
    rel="noopener noreferrer">${escape(card.source)} ↗</a>` : escape(card.source)
  const stock = card.symbol
  const hasStock = Object.hasOwn(stocks,stock)
  const stockCard = /^(?:server|analyst)-[0-9]+$/.test(card.id) ? card.id : 'aciklamalar'
  const title = !onStockPage && hasStock ? `<a class="card-title-link" href="#hisse/${stock}/${stockCard}"
    data-stock="${stock}" data-stock-card="${stockCard}">${escape(card.title)}</a>` : escape(card.title)
  const label = card.kind === 'rating' ? '<span>Analist görüşü</span>' : ''
  return `<article class="editorial-item${featured ? ' featured-item' : ''}" data-card-id="${escape(card.id)}">
    <div class="editorial-meta">${!onStockPage && hasStock ? `<strong>${stock}</strong>` : ''}
      <time datetime="${escape(card.date)}">${dateLabel}</time>${label}</div>
    <h3>${title}</h3><p>${escape(card.summary)}</p>
    <div class="editorial-source">${source}</div>
    ${onStockPage && card.context ? `<details><summary>Bağlam</summary><p>${escape(card.context)}</p></details>` : ''}
  </article>`
}
const feedPageSize = 8
let feedLimit = feedPageSize
function renderFeed() {
  const query = normalize(byId('feed-query').value.trim())
  const market = byId('feed-market').value
  const kind = byId('feed-kind').value
  const watched = byId('feed-watched').checked
  const cards = allCards()
  const list = cards.filter(card =>
    card.kind !== 'demo' &&
    (!watched || state.watch.includes(card.symbol)) &&
    (!market || stocks[card.symbol]?.market === market) &&
    (!kind || card.kind === kind || (kind === 'filing' && ['server','local'].includes(card.kind))) &&
    (!query || normalize([card.symbol,stocks[card.symbol]?.name,card.title,card.summary].join(' ')).includes(query)))
  byId('feed-count').textContent = list.length + ' sonuç'
  const highlight = !query && !market && !kind && !watched
  byId('feed-list').innerHTML = list.length ? list.slice(0,feedLimit)
    .map((card,index) => editorialItem(card,false,highlight && index === 0)).join('') :
    '<p class="list-empty">Bu filtrelere uyan içerik yok.</p>'
  byId('feed-more').hidden = list.length <= feedLimit
  document.querySelector('.discovery-workspace').classList.toggle('is-searching',Boolean(query))
  renderDiscovery(query,market)
}
function renderDiscovery(query,market) {
  const companies = instrumentList.filter(stock =>
    (!market || stock.market === market) && normalize(stock.symbol + ' ' + stock.name).includes(query))
  const toggle = byId('directory-more')
  toggle.hidden = Boolean(query) || companies.length <= 6
  toggle.textContent = directoryExpanded ? 'Daha az göster' : 'Tüm ' + companies.length + ' varlığı göster'
  toggle.setAttribute('aria-expanded',String(directoryExpanded))
  const listed = query || directoryExpanded ? companies : companies.slice(0,6)
  byId('discovery-companies').innerHTML = listed.map(stock =>
    `<li><a href="#${instrumentRoute(stock.symbol)}" data-stock="${stock.symbol}">
      <span class="discovery-ticker">${escape(stock.symbol)}</span><span class="discovery-market">${escape(stock.market)}</span>
      <span class="discovery-name">${escape(stock.name)}</span></a></li>`).join('')
  byId('discovery-empty').hidden = companies.length > 0
}
byId('directory-more').addEventListener('click',() => {
  directoryExpanded = !directoryExpanded
  renderFeed()
})
byId('feed-more').addEventListener('click',() => {
  const firstNewIndex = feedLimit
  feedLimit += feedPageSize
  renderFeed()
  byId('feed-list').children[firstNewIndex]?.querySelector('h3 a')?.focus({preventScroll:true})
})
function demoResearchEvents() {
  const earlier = days => new Date(Date.now()-days*86400000).toISOString().slice(0,10)
  const samples = [
    ['Kuzey Örnek Araştırma','Nötr','Olumlu',100,120,3,'Kurgu şirketin faaliyet marjı, kurumun varsayımından daha yüksek.'],
    ['Mavi Örnek Menkul','Olumlu','Nötr',130,105,8,'Kurum, kurgu şirketin değerlemesine büyümenin büyük bölümünün yansıdığını varsayıyor.'],
    ['Çınar Örnek Analiz','Nötr','Nötr',100,110,12,'Kurgu senaryoda satış beklentisi artarken maliyet riski sürüyor.'],
    ['Kuzey Örnek Araştırma','Olumsuz','Nötr',85,100,24,'İlk kurgu güncelleme, maliyet baskısının azalacağı varsayımına dayanıyor.']
  ]
  return samples.map(([institution,previous_view,new_view,previous_target,new_target,days,rationale],id) =>
    ({id,institution,previous_view,new_view,previous_target,new_target,rationale,symbol:'ORNEK',
      source_date:earlier(days),currency:'USD',provider:'Sentetik senaryo',allow_aggregates:true}))
}
function renderResearch() {
  const symbol = exampleMode ? 'ORNEK' : byId('research-symbol').value
  const events = exampleMode ? demoResearchEvents() : researchRatings
  byId('research-evidence').hidden = exampleMode
  if (!exampleMode) {
    const stockLink = byId('research-stock-link')
    stockLink.dataset.stock = symbol
    stockLink.href = '#hisse/' + symbol
    const sources = allCards().filter(card => card.symbol === symbol && card.url &&
      (card.kind === 'filing' || card.kind === 'server')).slice(0,3)
    byId('research-source-list').innerHTML = sources.length ? sources.map(card =>
      `<li><strong>${escape(card.title)}</strong><p class="small">${escape(card.date)} ·
        <a data-track-source href="${escape(card.url)}" target="_blank" rel="noopener noreferrer">${escape(card.source)} ↗</a></p></li>`).join('') :
      '<li class="small">Bu hisse için kaynaklı şirket açıklaması henüz yok.</li>'
  }
  const report = researchSnapshot(events,symbol,Number(byId('research-days').value))
  byId('research-symbol').disabled = exampleMode
  const demo = byId('research-demo')
  demo.setAttribute('aria-pressed',String(exampleMode))
  demo.textContent = exampleMode ? 'Örnekten çık' : 'Örnek ekranı aç'
  const hasReport = report.rows.length > 0
  byId('research-info').classList.toggle('research-status-compact',hasReport)
  byId('research-status-title').textContent = exampleMode ? 'Örnek görünüm' :
    hasReport ? '' : symbol + ' için görüş yok'
  byId('research-status-title').hidden = hasReport && !exampleMode
  demo.hidden = hasReport && !exampleMode
  byId('research-message').textContent = exampleMode ?
    'Kurum adları, görüşler ve hedef fiyatlar kurgudur.' :
    hasReport ? symbol + ' · ' + report.rows.length + ' kurum · ' + report.history.length + ' görüş kaydı' :
    'Seçili dönemde gösterime açık kurum görüşü bulunmuyor.'
  byId('research-institutions').hidden = !report.rows.length
  byId('research-history-wrap').hidden = !report.history.length
  byId('research-overview').hidden = !report.ranges.length
  const price = (value,currency) => value ? unit.format(Number(value)) + ' ' + currency : '—'
  byId('research-ranges').innerHTML = report.ranges.map(range => `<div class="card">
    <h3>${escape(range.currency)} · ${range.count} kurum</h3>
    <p class="metric">${escape(range.count > 1 ? price(range.min,range.currency)+' – '+price(range.max,range.currency) : price(range.min,range.currency))}</p>
    <p class="small">${range.count > 1 ? 'Ortanca hedef ' + escape(price(range.median,range.currency)) : 'Tek kurumun hedefi'}</p></div>`).join('')
  const view = row => row.previous_view ? row.previous_view + ' → ' + row.new_view : row.new_view
  const movements = {up:'Görüş yükseldi',down:'Görüş düştü',steady:'Görüş korundu'}
  const badge = row => {
    const movement = researchMovement(row)
    const label = movements[movement] || (row.previous_view ? 'Görüş güncellendi' : 'Önceki görüş yok')
    return '<span class="research-movement ' + movement + '">' + label + '</span>'
  }
  const targetChange = row => {
    if (!row.new_target) return ''
    const before = Number(row.previous_target)
    const after = Number(row.new_target)
    const difference = before > 0 && after > 0 ? ' (' + pct.format((after - before) / before * 100) + '%)' : ''
    return ' · Hedef ' + (before > 0 ? price(row.previous_target,row.currency) + ' → ' : '') +
      price(row.new_target,row.currency) + difference
  }
  const sourceLink = row => row.source_url ?
    `<a data-track-source href="${escape(row.source_url)}" target="_blank" rel="noopener noreferrer">${escape(row.provider)} ↗</a>` :
    '<span>Sentetik kaynak</span>'
  const filtered = report.rows.filter(row => !movementFilter || researchMovement(row) === movementFilter)
  byId('research-movements').querySelectorAll('button').forEach(button =>
    button.setAttribute('aria-pressed',String(button.dataset.movement === movementFilter)))
  byId('research-rows').innerHTML = filtered.length ? filtered.map(row => `<article class="card">
    <div class="row research-card-top"><h3>${escape(row.institution)}</h3>${badge(row)}</div>
    <p class="small"><time datetime="${escape(row.source_date)}">${escape(date.format(new Date(row.source_date + 'T12:00:00Z')))}</time></p>
    <p><strong>${escape(view(row))}</strong>${escape(targetChange(row))}</p>
    ${row.analyst ? '<p class="small">' + escape(row.analyst) + '</p>' : ''}
    <p class="small">${escape(row.rationale || 'Bu kartta yayımlanan gerekçe yok.')}</p>
    <p class="source">${sourceLink(row)}</p></article>`).join('') : '<p class="empty">Bu filtreye uyan kurum yok.</p>'
  byId('research-history').innerHTML = report.history.map(row => `<li class="row">
    <div><strong>${escape(row.institution)}</strong><div class="small">${escape(row.source_date)} · ${escape(view(row))}</div></div>
    <span class="small">${sourceLink(row)}</span></li>`).join('')
}
byId('research-symbol').innerHTML = stockList.map(stock => `<option value="${stock.symbol}">${stock.symbol} · ${stock.name}</option>`).join('')
byId('research-symbol').addEventListener('change',renderResearch)
byId('research-days').addEventListener('change',renderResearch)
byId('research-demo').addEventListener('click',() => selectView(exampleMode ? 'analiz' : 'analiz/ornek'))
byId('research-movements').addEventListener('click', event => {
  const button = event.target.closest('[data-movement]')
  if (!button) return
  movementFilter = button.dataset.movement
  renderResearch()
})
byId('stock-research').addEventListener('click',() => {
  if (!currentStock) return
  byId('research-symbol').value = currentStock
  selectView('analiz')
  const heading = document.querySelector('#analiz h1')
  heading.tabIndex = -1
  heading.focus()
})
function renderWatch() {
  const watched = state.watch.filter(symbol => Object.hasOwn(instruments,symbol))
  const deskLink = byId('watch-desk-link')
  deskLink.dataset.stock = watched[0] || byId('chart-nav').dataset.stock
  deskLink.href = '#' + instrumentRoute(deskLink.dataset.stock)
  byId('watch-list').innerHTML = watched.length ? watched.map(symbol =>
    `<li class="row"><span><a class="symbol-link" data-stock="${symbol}" href="#${instrumentRoute(symbol)}">${symbol}</a> · ${escape(instruments[symbol].name)}</span><button class="secondary" data-watch="${symbol}">Çıkar</button></li>`).join('') : '<li class="small">Takip listesi boş.</li>'
  byId('watch-feed').innerHTML = cardsHtml(allCards().filter(card => watched.includes(card.symbol)),'Takip ettiğin hisseler için henüz kart yok.')
  const addable = instrumentList.filter(stock => !watched.includes(stock.symbol))
  byId('watch-symbol').innerHTML = addable.map(stock => `<option value="${stock.symbol}">${stock.symbol} · ${escape(stock.name)}</option>`).join('')
  byId('watch-form').querySelector('button').disabled = !addable.length
  renderDigest()
  renderNotices()
}
function renderNotices() {
  const count = notices?.unread ?? 0
  byId('notice-badge').hidden = !count
  byId('notice-badge').textContent = count
  byId('read-all-notices').disabled = markingNotices || !count
  byId('notice-summary').textContent = notices ? (count ? count + ' okunmamış yayın' :
    (notices.items.length ? 'Tüm bildirimler okundu.' : 'Takip ettiğin hisseler için bildirim yok.')) : 'Bildirimler yükleniyor…'
  byId('notices').innerHTML = (notices?.items || []).map(item => {
    const publishedDate = new Date(item.published_at)
    return `<li class="row">
      <div><span class="small">${escape(item.symbol)} · ${escape(item.kind)} · ${escape(date.format(publishedDate))}</span>
      <div><a class="symbol-link" data-stock="${escape(item.symbol)}" data-stock-card="${escape(item.card_id)}"
        href="#hisse/${escape(item.symbol)}/${escape(item.card_id)}">${escape(item.title)}</a></div></div>
      ${item.read ? '<span class="small">Okundu</span>' :
        `<button class="secondary" data-notice="${escape(item.id)}" ${markingNotices?'disabled':''}>Okundu işaretle</button>`}</li>`
  }).join('')
}
async function refreshNotices() {
  if (!profile || markingNotices) return
  const sequence = ++noticeSequence
  try {
    const next = await api('notices')
    if (sequence !== noticeSequence) return
    notices = next
    renderNotices()
  } catch (error) {
    if (sequence === noticeSequence) info('notice-summary','Bildirimler yenilenemedi.',true)
  }
}
async function markNotices(ids) {
  if (!ids.length || markingNotices) return
  markingNotices = true
  ++noticeSequence
  renderNotices()
  let error = null
  try { notices = await api('notices/read',{ids}) }
  catch (failure) { error = failure.message }
  finally {
    markingNotices = false
    renderNotices()
    if (error) info('notice-summary',error,true)
  }
}
byId('read-all-notices').addEventListener('click',() =>
  markNotices(notices?.items.filter(item => !item.read).map(item => item.id) || []))
function renderPortfolio() {
  const account = profile ? {...profile,positions:new Map(Object.entries(profile.holdings))} : {cash:8000,realized:0,equity:8000,unrealized:0,positions:new Map()}
  byId('cash').textContent = displayMoney(account.cash)
  byId('realized').textContent = displayMoney(account.realized)
  byId('equity').textContent = account.equity === null ? 'Elle fiyat eksik' : displayMoney(account.equity)
  byId('unrealized').textContent = account.unrealized === null ? '—' : displayMoney(account.unrealized)
  const markSelect = byId('mark-symbol')
  const previous = markSelect.value
  markSelect.innerHTML = [...account.positions.keys()].map(symbol => '<option>' + escape(symbol) + '</option>').join('')
  if (account.positions.has(previous)) markSelect.value = previous
  byId('mark-form').hidden = !account.positions.size
  markCurrency()
  byId('holdings').innerHTML = account.positions.size ? [...account.positions].map(([symbol,pos]) =>
    `<li class="row"><a class="symbol-link" data-stock="${escape(symbol)}" href="#hisse/${escape(symbol)}">${escape(symbol)}</a><span>${quantity(pos.micro)} pay · Ortalama ${displayMoney(pos.cost * 1000000 / pos.micro)}</span>
    <span class="small">${pos.value === null ? 'Elle fiyat yok' : 'Elle değer ' + displayMoney(pos.value) + ' · Sonuç ' + displayMoney(pos.unrealized)}</span></li>`).join('') : '<li class="small">Henüz açık pozisyon yok.</li>'
  byId('trade-export').disabled = !state.trades.length
  byId('trades').innerHTML = state.trades.length ? [...state.trades].reverse().map(order =>
    `<li><div class="row"><strong>${escape(order.symbol)} · ${order.side === 'buy' ? 'Alım' : 'Satım'}</strong>
      <span>${displayMoney(order.cents)}</span></div><div class="small">${quantity(order.micro)} pay · ${unit.format(order.price)} ${order.fx === 1 && stocks[order.symbol]?.market === 'ABD' ? 'USD' : 'TL · Kur ' + unit.format(order.fx)} · ${date.format(new Date(order.at))}</div></li>`).join('') : '<li class="small">Henüz işlem yok.</li>'
}
function renderEditor() {
  byId('editor-list').innerHTML = state.articles.length ? state.articles.map(article =>
    `<li><strong>${escape(article.title)}</strong><div><button class="secondary" data-retract="${escape(article.id)}">Yayından kaldır</button></div></li>`).join('') : '<li class="small">Henüz yayımlanmış editör kartı yok.</li>'
}
function render() {
  renderFeed()
  if (!byId('bulten').hidden) renderBulletin()
  renderWatch()
  renderPortfolio()
  renderResearch()
  renderEditor()
  renderStock()
  focusStockCard()
  byId('storage-message').textContent = storageOk ? '' : 'Tarayıcı depolaması kapalı. Değişiklikler yalnızca bu oturumda kalır.'
}
function renderStock() {
  if (!currentStock) return
  const stock = instruments[currentStock]
  const fund = funds[currentStock]
  const holding = profile?.holdings[currentStock]
  const followed = state.watch.includes(currentStock)
  byId('stock-market').textContent = stock.market + ' · ' + stock.symbol
  byId('stock-name').textContent = stock.name
  if (!fund) byId('chart-nav').dataset.stock = currentStock
  byId('stock-switch').value = currentStock
  renderStockWatchlist()
  byId('stock-watch').textContent = followed ? 'Takipten çıkar' : 'Takibe ekle'
  byId('stock-watch').dataset.watch = currentStock
  byId('stock-watch').className = followed ? 'secondary' : 'primary'
  for (const id of ['stock-brief','stock-compare','stock-research']) byId(id).hidden = Boolean(fund)
  document.querySelector('.stock-tabs').hidden = Boolean(fund)
  byId('fund-detail').hidden = !fund
  byId('fund-sources').hidden = !fund
  if (fund) {
    for (const key of ['category','manager','risk','strategy']) byId('fund-' + key).textContent = fund[key]
    byId('fund-kap-detail').href = 'https://www.kap.org.tr/tr/fon-bilgileri/genel/' + fund.kapSlug
    byId('fund-kap-overview').href = 'https://www.kap.org.tr/tr/fon-bilgileri/ozet/' + fund.kapSlug
    return
  }
  byId('stock-brief').href = './research/' + encodeURIComponent(stock.symbol) + '.txt'
  renderStockFeed()
  byId('stock-position').hidden = !holding
  if (holding) byId('stock-holding').textContent =
    quantity(holding.micro) + ' sanal pay · Ortalama ' + displayMoney(holding.cost * 1000000 / holding.micro)
}
function renderStockWatchlist() {
  if (!currentStock) return
  const watched = state.watch.filter(symbol => Object.hasOwn(instruments,symbol))
  const reports = new Map(marketReports?.map(row => [row.stock.symbol,row.document]))
  byId('stock-quick-list').innerHTML = watched.length ? watched.map(symbol => {
    const instrument = instruments[symbol]
    const selected = symbol === currentStock ? ' aria-current="page"' : ''
    const fund = funds[symbol]
    const report = reports.get(symbol)
    const change = report?.items?.find(item => item.key === 'net')?.change_percent
    const comparable = Number.isFinite(change)
    const tone = comparable && change !== 0 ? (change > 0 ? 'up' : 'down') : 'flat'
    const label = comparable ? 'Yıllık net kâr değişimi, ' + report.period_end : 'Karşılaştırılabilir net kâr değişimi yok'
    return `<li><a href="#${instrumentRoute(symbol)}" data-stock="${symbol}"${selected}>
      <span class="watch-instrument"><strong>${symbol}</strong><small>${escape(instrument.name)}</small></span>
      <span class="watch-change ${tone}" title="${escape(fund ? 'KAP risk değeri' : label)}">
      ${fund ? escape(fund.risk) + '<small>Risk</small>' : `
      <span class="sr-only">${escape(label)} </span>${comparable ? escape(pct.format(change)) + '%' : '—'}<small>Net kâr</small>`}</span></a></li>`
  }).join('') : '<li class="small">Takip listesi boş.</li>'
}
function renderStockFeed() {
  const cards = allCards().filter(card => card.symbol === currentStock)
  const query = normalize(byId('stock-query').value.trim())
  const matches = cards.filter(card => !query ||
    normalize([card.title,card.summary,card.source,card.context].join(' ')).includes(query))
  byId('stock-clear').hidden = !query
  byId('stock-results').textContent = matches.length + ' sonuç'
  byId('stock-feed').innerHTML = matches.length ? matches.map(card => editorialItem(card,true)).join('') :
    '<p class="list-empty">' + (query ? 'Aramana uyan içerik yok.' : 'Yayımlanmış açıklama veya görüş yok.') + '</p>'
}
function clearStockFilters() {
  byId('stock-query').value = ''
}
byId('stock-query').addEventListener('input',() => renderStockFeed())
byId('stock-clear').addEventListener('click',() => {
  clearStockFilters()
  renderStockFeed()
  byId('stock-query').focus()
})
const stockTabs = document.querySelectorAll('[data-stock-section]')
const wideStockDesk = matchMedia('(min-width: 1450px)')
let stockDisclosuresOpen = false
function showStockTab(disclosures) {
  stockDisclosuresOpen = disclosures
  const fund = Object.hasOwn(funds,currentStock)
  byId('stock-financial').hidden = fund || (!wideStockDesk.matches && disclosures)
  byId('stock-disclosures').hidden = fund || (!wideStockDesk.matches && !disclosures)
  for (const tab of stockTabs) tab.setAttribute('aria-pressed',String(
    (tab.dataset.stockSection === 'disclosures') === disclosures))
  if (!byId('stock-financial').hidden) drawTrend()
}
wideStockDesk.addEventListener('change',() => {
  if (currentStock) showStockTab(stockDisclosuresOpen)
})
for (const tab of stockTabs) tab.addEventListener('click',() => {
  const disclosures = tab.dataset.stockSection === 'disclosures'
  pendingStockCard = null
  showStockTab(disclosures)
  const route = '#hisse/' + currentStock + (disclosures ? '/aciklamalar' : '')
  if (location.hash !== route) history.pushState(null,'',route)
  window.scrollTo(0,0)
})
byId('stock-switch').innerHTML = instrumentList.map(stock =>
  `<option value="${stock.symbol}">${stock.symbol} · ${escape(stock.name)}</option>`).join('')
byId('stock-switch').addEventListener('change',event =>
  selectView(instrumentRoute(event.currentTarget.value,stockDisclosuresOpen ? 'aciklamalar' : '')))
const compactMoney = new Intl.NumberFormat('tr-TR',{notation:'compact',maximumFractionDigits:2})
const pct = new Intl.NumberFormat('tr-TR',{maximumFractionDigits:1,signDisplay:'exceptZero'})
function renderScreener() {
  const market = byId('scan-market').value
  const metricSelect = byId('scan-metric')
  const bankOptions = metricSelect.querySelector('optgroup')
  bankOptions.disabled = market === 'ABD'
  if (bankOptions.disabled && metricSelect.selectedOptions[0]?.parentElement === bankOptions) metricSelect.value = 'net'
  const key = metricSelect.value
  const bankMetric = metricSelect.selectedOptions[0]?.parentElement === bankOptions
  const ascending = byId('scan-order').value === 'asc'
  byId('scan-sort-heading').setAttribute('aria-sort',ascending ? 'ascending' : 'descending')
  if (!marketReports) {
    byId('scan-status').textContent = 'Çeyrek raporları yükleniyor…'
    return
  }
  const rows = marketReports.filter(row =>
    (!market || row.stock.market === market) && (!bankMetric || row.stock.symbol === 'AKBNK')
  ).map(row => {
    const metric = row.document?.items?.find(item => item.key === key)
    return {...row,metric,change:Number.isFinite(metric?.change_percent) ? metric.change_percent : null}
  })
  rows.sort((a,b) => {
    if (a.change === null || b.change === null) return Number(a.change === null)-Number(b.change === null)
    return (a.change-b.change)*(ascending ? 1 : -1)
  })
  const comparable = rows.filter(row => row.change !== null)
  const failed = rows.filter(row => row.failed).length
  const dates = new Set(comparable.map(row => row.document.period_end))
  byId('scan-status').textContent = [
    comparable.length + ' şirketin yıllık değişimi gösteriliyor.',
    dates.size > 1 ? 'Şirketlerin çeyrek bitiş tarihleri farklı.' : '',
    failed ? failed + ' şirketin raporu yüklenemedi.' : ''
  ].filter(Boolean).join(' ')
  byId('scan-retry').hidden = !failed || marketLoading
  byId('scan-sheet').hidden = false
  byId('scan-rows').innerHTML = rows.map(({stock,document,metric,change,failed}) => {
    const label = failed ? 'Yüklenemedi' : !metric ? 'Veri yok' : 'Yıllık oran yok'
    const shown = change === null ? '<span class="small">' + label + '</span>' :
      `<strong class="scan-change ${change > 0 ? 'up' : change < 0 ? 'down' : ''}">${escape(pct.format(change))}%</strong>`
    return `<tr><th scope="row"><a href="#hisse/${stock.symbol}" data-stock="${stock.symbol}">${escape(stock.symbol)}</a>
      <span class="small">${escape(stock.name)} · ${escape(stock.market)}</span></th>
      <td>${shown}</td><td>${metric ? `<time class="small" datetime="${escape(document.period_end)}">${escape(
        date.format(new Date(document.period_end+'T12:00:00Z')))}</time>
      <a class="small" href="${escape(metric.current.url)}" data-track-source target="_blank" rel="noopener noreferrer">Rapor ↗</a>` : '—'}</td></tr>`
  }).join('')
}
async function loadMarketReports() {
  if (marketLoading) return
  marketLoading = true
  renderScreener()
  renderBulletin()
  try {
    const {documents} = await api('market-financials')
    marketReports = stockList.map(stock => ({stock,document:documents[stock.symbol] ?? null,failed:false}))
  } catch {
    const previous = new Map(marketReports?.map(row => [row.stock.symbol,row.document]))
    marketReports = stockList.map(stock => ({stock,document:previous.get(stock.symbol) ?? null,failed:true}))
  }
  marketLoading = false
  renderScreener()
  renderBulletin()
  renderStockWatchlist()
}
for (const id of ['scan-market','scan-metric','scan-order']) byId(id).addEventListener('change',renderScreener)
byId('scan-retry').addEventListener('click',loadMarketReports)
byId('bulletin-retry').addEventListener('click',loadMarketReports)
function focusMetric(document) {
  return document?.items?.find(item => item.key === document.focus && Number.isFinite(item.change_percent))
}
function renderBulletin() {
  if (!marketReports) {
    byId('bulletin-status').textContent = 'Bulgular yükleniyor…'
    return
  }
  const visible = marketReports.filter(({stock}) => !bulletinFilter ||
    (bulletinFilter === 'watch' ? state.watch.includes(stock.symbol) : stock.market === bulletinFilter))
  const failed = visible.some(row => row.failed)
  const entries = visible.map(row => ({...row,metric:focusMetric(row.document)})).filter(row => row.metric)
    .sort((a,b) => b.document.period_end.localeCompare(a.document.period_end))
  const empty = bulletinFilter === 'watch' ?
    'Takip ettiğin şirketler için henüz bulgu yok.' : 'Bu seçimde henüz bulgu yok.'
  byId('bulletin-status').textContent = [entries.length ? entries.length + ' kaynaklı bulgu' : empty,
    failed ? 'Bazı raporlar yüklenemedi.' : ''].filter(Boolean).join(' ')
  byId('bulletin-retry').hidden = !failed || marketLoading
  byId('bulletin-list').innerHTML = entries.map(({stock,document,metric}) => {
    const change = quarterChange(metric)
    const end = date.format(new Date(document.period_end + 'T12:00:00Z'))
    const revenue = document.items.find(item => item.key === 'revenue')
    const context = metric.key !== 'revenue' && Number.isFinite(revenue?.change_percent) ?
      `<p class="small">Aynı çeyrekte hasılat · ${escape(quarterChange(revenue).label)}
      ${revenue.current.url !== metric.current.url ?
        `<a href="${escape(revenue.current.url)}" data-track-source target="_blank" rel="noopener noreferrer">Hasılat kaynağı ↗</a>` : ''}</p>` : ''
    return `<article class="panel bulletin-card">
      <p class="kicker">${escape(stock.symbol)} · ${escape(stock.market)}</p>
      <h2>${escape(stock.name)}</h2>
      <p class="small"><time datetime="${escape(document.period_end)}">${escape(end)}</time> ile biten çeyrek</p>
      <div class="bulletin-result"><strong>${escape(metric.label)}</strong>
      <span class="quarter-change ${change.tone}">${escape(change.label)}</span>
      <span>${escape(unit.format(metric.current.value) + ' ' + document.currency)}</span></div>
      ${context}
      <div class="bulletin-links small"><a href="#hisse/${stock.symbol}" data-stock="${stock.symbol}">Hisseyi incele</a>
      <a href="${escape(metric.current.url)}" data-track-source target="_blank" rel="noopener noreferrer">Kaynak raporu aç ↗</a></div>
    </article>`
  }).join('')
}
byId('bulletin-filters').addEventListener('click',event => {
  const button = event.target.closest('[data-bulletin]')
  if (!button) return
  bulletinFilter = button.dataset.bulletin
  byId('bulletin-filters').querySelectorAll('button').forEach(option =>
    option.setAttribute('aria-pressed',String(option === button)))
  renderBulletin()
})
function quarterChange(item) {
  const prior = item.previous?.value
  const current = item.current.value
  if (!Number.isFinite(prior)) return {tone:'flat',label:'Geçen yıl karşılığı yok'}
  if (current === prior) return {tone:'flat',label:'Geçen yılla aynı'}
  const rising = current > prior
  const tone = rising ? 'up' : 'down'
  if (item.key === 'operating' || item.key === 'net') {
    if (prior < 0 && current > 0) return {tone,label:'Zarardan kâra geçti'}
    if (prior > 0 && current < 0) return {tone,label:'Kârdan zarara geçti'}
    if (prior < 0 && current < 0) return {tone,label:rising ? 'Zarar azaldı' : 'Zarar arttı'}
  }
  const change = pct.format(item.change_percent)
  return {tone,label:Number.isFinite(item.change_percent) && change !== '0' ?
    change + '% yıllık değişim' : rising ? 'Geçen yıla göre arttı' : 'Geçen yıla göre azaldı'}
}
function quarterSummary(item,currency,sharedReport) {
  const change = quarterChange(item)
  const value = point => unit.format(point.value) + ' ' + currency
  const source = (point,label) =>
    `<a data-track-source href="${escape(point.url)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`
  const distinctSources = item.previous && item.previous.url !== item.current.url
  const prior = item.previous ? `<p class="small"><time datetime="${escape(item.previous.end)}">${escape(
    date.format(new Date(item.previous.end + 'T12:00:00Z')))}</time> · ${escape(value(item.previous))}</p>` : ''
  return `<article class="quarter-metric">
    <h3>${escape(item.label)}</h3>
    <strong class="quarter-value">${escape(value(item.current))}</strong>
    <p class="quarter-change ${change.tone}">${escape(change.label)}</p>
    ${prior}${sharedReport ? '' : `<div class="quarter-sources small">
    ${source(item.current,distinctSources ? 'Son tutarın kaynağı' : 'Raporu aç')}
    ${distinctSources ? source(item.previous,'Önceki tutarın kaynağı') : ''}</div>`}
  </article>`
}
const takeawayPercent = new Intl.NumberFormat('tr-TR',{maximumFractionDigits:1})
const takeawayList = new Intl.ListFormat('tr-TR',{type:'conjunction'})
function quarterTakeaway(items) {
  const comparable = items.filter(item => Number.isFinite(item.previous?.value))
  if (comparable.length < 2) return ''
  const groups = new Map()
  for (const item of comparable) {
    const change = quarterChange(item)
    const percent = Number.isFinite(item.change_percent) ? takeawayPercent.format(Math.abs(item.change_percent)) : '0'
    const scaled = percent !== '0' && change.label.endsWith('yıllık değişim')
    const loss = change.label === 'Zarar azaldı' || change.label === 'Zarar arttı'
    const transition = change.label.endsWith('geçti')
    const action = loss ? change.label.slice(6) : transition ? change.label.toLocaleLowerCase('tr') :
      {up:'arttı',down:'azaldı',flat:'değişmedi'}[change.tone]
    const subject = item.label.toLocaleLowerCase('tr')
    const label = (loss ? subject.replace(/kâr$/,'zarar').replace(/kârı$/,'zararı') : subject) +
      (scaled ? ' %' + percent : '')
    if (!groups.has(action)) groups.set(action,[])
    groups.get(action).push(label)
  }
  const statements = [...groups].map(([action,labels],index) => {
    const sentence = takeawayList.format(labels) + ' ' + action + '.'
    return index ? sentence[0].toLocaleUpperCase('tr') + sentence.slice(1) :
      'Geçen yılın aynı çeyreğine göre ' + sentence
  })
  return statements.join(' ')
}
function showFinancial(data) {
  byId('financial-snapshot').hidden = !data?.items?.length
  showFinancialTrend(data)
  if (!data?.items?.length) return
  const end = date.format(new Date(data.period_end + 'T12:00:00Z'))
  const origin = data.origin || 'SEC XBRL'
  byId('financial-period').textContent = end + ' ile biten çeyrek · ' + origin + ' · ' + data.currency
  const takeaway = byId('financial-takeaway')
  takeaway.textContent = quarterTakeaway(data.items)
  takeaway.hidden = !takeaway.textContent
  byId('financial-note').textContent = data.note || ''
  const report = byId('financial-report')
  const url = data.items[0].current.url
  const sharedReport = data.items.every(item => item.current.url === url &&
    (!item.previous || item.previous.url === url))
  report.hidden = !sharedReport
  if (sharedReport) report.href = url
  byId('financial-items').innerHTML = data.items.map(item => quarterSummary(item,data.currency,sharedReport)).join('')
}
function trendRows(history,key) {
  return history.flatMap(quarter => quarter.items.filter(item=>item.key===key).map(item=>item.current))
    .sort((a,b)=>a.end.localeCompare(b.end))
}
function showFinancialTrend(data) {
  const history=data?.history || []
  const selector=byId('trend-metric')
  const previous=selector.value
  const metrics=(data?.items || []).filter(item=>trendRows(history,item.key).length>1)
  const holder=byId('financial-trend')
  const rangeSelector=byId('trend-range')
  holder.hidden=!metrics.length
  trendPoints=[]
  if (!metrics.length) return
  selector.innerHTML=metrics.map(item=>`<option value="${escape(item.key)}">${escape(item.label)}</option>`).join('')
  if (metrics.some(item=>item.key===previous)) selector.value=previous
  const points=trendRows(history,selector.value)
  const rangeValue=rangeSelector.value
  const ranges=[2,4].filter(count=>count<points.length)
  rangeSelector.innerHTML='<option value="">Tümü</option>' +
    ranges.map(count=>`<option value="${count}">Son ${count}</option>`).join('')
  rangeSelector.value=ranges.includes(Number(rangeValue)) ? rangeValue : ''
  rangeSelector.closest('label').hidden=!ranges.length
  trendPoints=rangeSelector.value ? points.slice(-Number(rangeSelector.value)) : points
  trendCurrency=data.currency
  trendSelection=null
  byId('trend-note').textContent=(data.origin || 'SEC XBRL') + ' · ' + trendPoints.length + ' çeyrek · ' + data.currency
  byId('trend-value-label').textContent='Tutar ('+data.currency+')'
  const formatter=new Intl.NumberFormat('tr-TR',{maximumFractionDigits:2})
  byId('trend-body').innerHTML=[...trendPoints].reverse().map(point=>`<tr>
    <td>${escape(date.format(new Date(point.end+'T12:00:00Z')))}</td>
    <td>${escape(formatter.format(point.value))}</td>
    <td><a data-track-source href="${escape(point.url)}" target="_blank" rel="noopener noreferrer">Rapor ↗</a></td>
  </tr>`).join('')
  drawTrend()
}
function trendXAxis(width) {
  const left=12
  const right=width-53
  const time=point=>Date.parse(point.end)
  const start=time(trendPoints[0])
  const elapsed=time(trendPoints.at(-1))-start || 1
  return point=>left+(time(point)-start)/elapsed*(right-left)
}
function drawTrend() {
  const chart=byId('trend-chart')
  const width=chart.clientWidth
  if (!width || trendPoints.length<2) return
  const height=chart.clientHeight
  const ratio=window.devicePixelRatio || 1
  chart.width=Math.round(width*ratio)
  chart.height=Math.round(height*ratio)
  const context=chart.getContext('2d')
  context.scale(ratio,ratio)
  const values=trendPoints.map(point=>point.value)
  const minimum=Math.min(...values)
  const maximum=Math.max(...values)
  const padding=(maximum-minimum || Math.abs(maximum) || 1)*.15
  const low=minimum-padding
  const scale=maximum-minimum+padding*2
  const x=trendXAxis(width)
  const y=value=>12+(1-(value-low)/scale)*(height-44)
  const segment=(x1,y1,x2,y2)=>{
    context.beginPath()
    context.moveTo(x1,y1)
    context.lineTo(x2,y2)
    context.stroke()
  }
  context.font='11px system-ui, sans-serif'
  context.strokeStyle='#dce7e2'
  context.fillStyle='#55695f'
  context.textAlign='left'
  for (let index=0;index<4;index++) {
    const value=low+scale*index/3
    segment(12,y(value),width-48,y(value))
    context.fillText(compactMoney.format(value),width-44,y(value)+4,42)
  }
  context.strokeStyle='#167254'
  context.lineWidth=2
  for (let index=1;index<trendPoints.length;index++) {
    const previous=trendPoints[index-1]
    const point=trendPoints[index]
    const gap=Date.parse(point.end)-Date.parse(previous.end)>125*86400000
    context.setLineDash(gap ? [4,5] : [])
    segment(x(previous),y(previous.value),x(point),y(point.value))
  }
  context.setLineDash([])
  const shortDate=new Intl.DateTimeFormat('tr-TR',{month:'short',year:'2-digit',timeZone:'Europe/Istanbul'})
  trendPoints.forEach((point,index)=>{
    context.fillStyle='#167254'
    context.beginPath()
    context.arc(x(point),y(point.value),index===trendSelection ? 5 : 3.5,0,Math.PI*2)
    context.fill()
    if (width>=450 || index===0 || index===trendPoints.length-1) {
      context.fillStyle='#55695f'
      context.textAlign=index===0 ? 'left' : index===trendPoints.length-1 ? 'right' : 'center'
      context.fillText(shortDate.format(new Date(point.end+'T12:00:00Z')),x(point),height-9)
    }
  })
  if (trendSelection!==null) {
    const point=trendPoints[trendSelection]
    context.strokeStyle='#849c92'
    context.lineWidth=1
    context.setLineDash([3,4])
    segment(x(point),12,x(point),height-30)
  }
  const reading=trendPoints[trendSelection ?? trendPoints.length-1]
  byId('trend-reading').textContent=date.format(new Date(reading.end+'T12:00:00Z')) +
    ' · ' + unit.format(reading.value) + ' ' + trendCurrency
}
for (const id of ['trend-metric','trend-range']) byId(id).addEventListener('change',()=>showFinancialTrend(financialCache.get(currentStock)))
byId('trend-chart').addEventListener('pointermove',event=>{
  if (trendPoints.length<2) return
  const chart=event.currentTarget
  const x=trendXAxis(chart.clientWidth)
  const cursor=event.clientX-chart.getBoundingClientRect().left
  const nearest=trendPoints.reduce((best,point,index)=>Math.abs(x(point)-cursor) <
    Math.abs(x(trendPoints[best])-cursor) ? index : best,0)
  if (nearest===trendSelection) return
  trendSelection=nearest
  drawTrend()
})
byId('trend-chart').addEventListener('pointerleave',()=>{
  trendSelection=null
  drawTrend()
})
new ResizeObserver(drawTrend).observe(byId('financial-trend'))
function financialItems(data) {
  return data.items.map(item => {
    const change = item.change_percent === null ? 'Karşılaştırılabilir yıllık yüzde yok' :
      'Geçen yılın aynı çeyreği ' + pct.format(item.change_percent) + '%'
    return '<li><div class="row"><strong>' + escape(item.label) + '</strong><strong>' +
      escape(compactMoney.format(item.current.value) + ' ' + data.currency) + '</strong></div><div class="row small"><span>' +
      escape(change) + '</span><a data-track-source href="' + escape(item.current.url) +
      '" target="_blank" rel="noopener noreferrer">' + (data.currency === 'USD' ? 'SEC dosyası' : 'Asıl finansal rapor') + ' ↗</a></div></li>'
  }).join('')
}
async function loadFinancial(symbol) {
  const request = ++financialRequest
  showFinancial(financialCache.get(symbol))
  financialStatus(financialCache.get(symbol) ? '' : 'Finansal rapor yükleniyor…')
  try {
    const result = await api('financials?symbol=' + encodeURIComponent(symbol))
    if (request !== financialRequest || currentStock !== symbol) return
    financialCache.set(symbol,result.document)
    showFinancial(result.document)
    financialStatus(result.document?.items?.length ? '' : 'Bu hisse için kaynaklı çeyrek tablosu henüz yok.')
  } catch {
    if (request === financialRequest && currentStock === symbol) financialStatus(financialCache.get(symbol) ?
      'Son kayıt gösteriliyor. Finansal rapor yenilenemedi.' : 'Finansal rapor yüklenemedi.',true)
  }
}
function financialStatus(message, retry = false) {
  byId('financial-empty').hidden = !message
  byId('financial-status').textContent = message
  byId('financial-retry').hidden = !retry
}
byId('financial-retry').addEventListener('click',() => loadFinancial(currentStock))
function comparisonPanel(symbol, data, failed) {
  const stock = stocks[symbol]
  const begin = `<article class="panel"><p class="kicker">${escape(stock.market + ' · ' + symbol)}</p>
    <h2>${escape(stock.name)}</h2>`
  if (!data?.items?.length) return begin + '<p class="small">' + (failed ?
    'Finansal rapor yüklenemedi.' : 'Bu hisse için kaynaklı çeyrek tablosu henüz yok.') + '</p></article>'
  const period = date.format(new Date(data.period_end + 'T12:00:00Z'))
  return begin + `<p class="small">${escape(period + ' ile biten çeyrek · ' + (data.origin || 'SEC XBRL') + ' · ' + data.currency)}</p>
    ${data.note ? '<p class="small">' + escape(data.note) + '</p>' : ''}<ul class="plain">${financialItems(data)}</ul>
    <a class="secondary" data-stock="${symbol}" href="#hisse/${symbol}">Hisse dosyası</a></article>`
}
function forPeriod(document,period) {
  if (!document || !period || document.period_end===period) return document
  const quarter=document.history?.find(row=>row.period_end===period)
  return quarter ? {...document,period_end:quarter.period_end,
    items:quarter.items.map(item=>({...item,change_percent:null}))} : null
}
function comparisonTable(symbols,data) {
  const metrics = new Map(data.flatMap(document => document.items.map(item => [item.key,item.label])))
  const columns = symbols.map((symbol,index) => {
    const stock = stocks[symbol]
    const document = data[index]
    const end = date.format(new Date(document.period_end+'T12:00:00Z'))
    return `<th scope="col"><a data-stock="${symbol}" href="#hisse/${symbol}">${escape(stock.name)}</a>
      <span class="small">${escape(symbol + ' · ' + document.currency)}</span>
      <span class="small">${escape(end)} <span class="compare-origin">${escape(document.origin || 'SEC XBRL')}</span></span></th>`
  }).join('')
  const rows = [...metrics].map(([key,label]) => `<tr><th scope="row">${escape(label)}</th>` +
    data.map(document => {
      const item = document.items.find(metric => metric.key === key)
      if (!item) return '<td class="small">Veri yok</td>'
      const annual = item.change_percent === null ? '' :
        `<span class="small compare-annual">Yıllık ${escape(pct.format(item.change_percent))}%</span>`
      return `<td><strong>${escape(unit.format(item.current.value))}</strong>${annual}
        <a class="small" data-track-source href="${escape(item.current.url)}" target="_blank" rel="noopener noreferrer">Rapor ↗</a></td>`
    }).join('') + '</tr>').join('')
  const details = data.map((document,index) => document.note ?
    `<p class="small">${escape(symbols[index] + ' · ' + document.note)}</p>` : '').join('')
  return `<div class="compare-sheet panel"><table aria-label="Çeyrek sonuçları">
    <thead><tr><th scope="col">Gösterge</th>${columns}</tr></thead><tbody>${rows}</tbody></table>${details}</div>`
}
function renderComparison() {
  if (!comparison) return
  const {symbols,result,documents,missingPeriod}=comparison
  const period=byId('compare-period').value
  const data=documents.map(document=>forPeriod(document,period))
  const notes=missingPeriod && !period ? ['Bağlantıdaki dönem bulunamadı. Son raporlar gösteriliyor.'] : []
  if (data.every(item=>item?.items?.length)) {
    if (data[0].currency !== data[1].currency) notes.push('Tutarlar kendi para birimlerinde.')
    if (data[0].period_end !== data[1].period_end) notes.push('Çeyrek bitiş tarihleri farklı.')
    if ((data[0].origin || 'SEC XBRL') !== (data[1].origin || 'SEC XBRL')) notes.push('Raporlama kapsamı farklı olabilir.')
    if (!byId('compare-period').options[1] && !notes.length) notes.push('Tam dönem sonu eşleşen başka rapor yok.')
  }
  byId('compare-status').textContent=notes.join(' ')
  const complete = data.every(document => document?.items?.length)
  const route = ['karsilastir',...symbols,period].filter(Boolean).join('/')
  if (location.hash !== '#' + route) history.replaceState(null,'','#' + route)
  byId('compare-sharing').hidden = !complete
  byId('compare-link').value = location.href
  byId('compare-link-label').hidden = true
  byId('compare-copy-status').textContent = ''
  byId('compare-columns').innerHTML=complete ? comparisonTable(symbols,data) : symbols.map((symbol,index)=>
    comparisonPanel(symbol,data[index],result[index].status==='rejected')).join('')
}
async function compareStocks(requestedPeriod = '') {
  const request=++compareRequest
  comparison=null
  const symbols=['compare-first','compare-second'].map(id=>byId(id).value)
  const panel=byId('compare-columns')
  const status=byId('compare-status')
  const picker=byId('compare-period')
  picker.innerHTML='<option value="">Son raporlar</option>'
  picker.disabled=true
  panel.innerHTML=''
  byId('compare-sharing').hidden = true
  if (symbols[0]===symbols[1]) {
    status.textContent='Karşılaştırmak için iki farklı hisse seç.'
    return
  }
  status.textContent='Kaynaklı çeyrek tabloları yükleniyor…'
  const result=await Promise.allSettled(symbols.map(symbol=>api('financials?symbol='+encodeURIComponent(symbol))))
  if (request!==compareRequest || byId('karsilastir').hidden) return
  const documents=result.map(item=>item.status==='fulfilled'?item.value.document:null)
  const first=new Set(documents[0]?.history?.map(row=>row.period_end) || [])
  const shared=documents[1]?.history?.map(row=>row.period_end).filter(end=>first.has(end)).sort().reverse() || []
  picker.innerHTML+=shared.map(end=>`<option value="${escape(end)}">${escape(
    date.format(new Date(end+'T12:00:00Z')))}</option>`).join('')
  picker.disabled=!shared.length
  if (shared.includes(requestedPeriod)) picker.value=requestedPeriod
  comparison={symbols,result,documents,missingPeriod:Boolean(requestedPeriod && !picker.value)}
  renderComparison()
}
byId('compare-period').addEventListener('change',renderComparison)
byId('compare-copy').addEventListener('click',async () => {
  const link = byId('compare-link')
  const value = link.value
  try {
    await navigator.clipboard.writeText(value)
    if (link.value === value) byId('compare-copy-status').textContent = 'Bağlantı kopyalandı.'
  } catch {
    if (link.value !== value || byId('compare-sharing').hidden) return
    byId('compare-link-label').hidden = false
    link.focus()
    link.select()
    byId('compare-copy-status').textContent = 'Bağlantıyı seçip kopyalayabilirsin.'
  }
})
for (const field of ['compare-first','compare-second']) {
  byId(field).innerHTML = stockList.map(stock=>`<option value="${stock.symbol}">${stock.symbol} · ${stock.name}</option>`).join('')
  byId(field).addEventListener('change',() => compareStocks())
}
byId('compare-second').value = 'MSFT'
byId('stock-compare').addEventListener('click',() => {
  if (!currentStock) return
  byId('compare-first').value = currentStock
  if (byId('compare-second').value === currentStock) {
    byId('compare-second').value = currentStock === 'NVDA' ? 'MSFT' : 'NVDA'
  }
  selectView('karsilastir/' + currentStock + '/' + byId('compare-second').value)
  const heading=document.querySelector('#karsilastir h1')
  heading.tabIndex=-1
  heading.focus()
})
function downloadText(filename,content,mediaType) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content],{type:mediaType+';charset=utf-8'}))
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href),1000)
}
byId('trade-export').addEventListener('click',() => {
  if (!state.trades.length) return
  const decimal = number => String(number).replace('.',',')
  const asc = state.trades.map(order => [
    order.at,order.symbol,order.side === 'buy' ? 'Alım' : 'Satım',
    decimal(order.micro/1000000),decimal(order.price),
    stocks[order.symbol].market === 'BIST' ? 'TL' : 'USD',decimal(order.fx),
    decimal((order.cents/100).toFixed(2))
  ].join(';'))
  const header = 'UTC işlem zamanı;Sembol;İşlem;Adet;Fiyat;Para birimi;İşlem kuru;Tutar (USD)'
  downloadText('Batrenda-sanal-islemler.csv','\ufeff'+[header,...asc].join('\r\n')+'\r\n','text/csv')
})
function digestCards() {
  const days = Number(byId('digest-days').value)
  const cutoff = new Date(Date.now() - days * 86400000).toISOString().slice(0,10)
  return allCards().filter(card => state.watch.includes(card.symbol) && card.url && card.date >= cutoff && (card.kind !== 'rating' || card.allowDigest))
}
function renderDigest() {
  const count = digestCards().length
  byId('digest-count').textContent = count ? count + ' kaynaklı kart' : 'Bu dönemde takip ettiğin hisselerde kayda geçmiş kart yok.'
  byId('digest-save').disabled = count === 0
}
byId('digest-days').addEventListener('change',renderDigest)
byId('digest-save').addEventListener('click',async () => {
  try {
    const [feed,ratings] = await Promise.all([api('feed'),api('ratings')])
    ratingsFeed = ratings.items.map(ratingCard)
    linkedCards = feed.items.map(item => ({...item,id:'server-' + item.id,kind:'server'}))
    renderDigest()
  } catch {
    info('digest-count','Güncel kaynak ve izinler alınamadı. Özeti tekrar dene.',true)
    return
  }
  const entries = digestCards()
  if (!entries.length) return
  const title = 'Batrenda · Takip özeti · ' + byId('digest-days').selectedOptions[0].textContent
  const report = title + '\n\n' + entries.map(card =>
    [card.date + ' · ' + card.symbol,card.title,card.summary,'Kaynak: ' + card.source,card.url].join('\n')).join('\n\n')
  downloadText('Batrenda-takip-ozeti.txt',report,'text/plain')
})
function focusStockCard() {
  if (!pendingStockCard) return
  const card = [...byId('stock-feed').querySelectorAll('[data-card-id]')]
    .find(item => item.dataset.cardId === pendingStockCard)
  if (!card) return
  pendingStockCard = null
  const heading = card.querySelector('h3')
  heading.tabIndex = -1
  heading.focus({preventScroll:true})
  card.scrollIntoView({block:'start'})
}
function selectView(route, replace = false) {
  const [target, symbol, card, reportDate] = route.split('/')
  const fundView = target === 'fon'
  const view = fundView ? 'hisse' : target === 'editor' && session?.role !== 'editor' ? 'arastirma' : target
  const explicitPair = view === 'karsilastir' && Object.hasOwn(stocks,symbol) && Object.hasOwn(stocks,card)
  route = view === 'hisse' || explicitPair || (view === 'analiz' && symbol === 'ornek') ? route : view
  if (!['arastirma','bulten','tarama','analiz','karsilastir','takip','portfoy','editor','hisse'].includes(view) ||
      (view === 'hisse' && !Object.hasOwn(fundView ? funds : stocks,symbol))) return
  if (fundView) route = instrumentRoute(symbol)
  const nextStock = view === 'hisse' ? symbol : null
  if (currentStock !== nextStock) {
    clearStockFilters()
    byId('trend-range').value = ''
    byId('trend-metric').value = ''
  } else if (card) clearStockFilters()
  currentStock = nextStock
  pendingStockCard = currentStock && !fundView && /^(?:server|analyst)-[0-9]+$/.test(card || '') ? card : null
  if (currentStock) showStockTab(!fundView && Boolean(pendingStockCard || card === 'aciklamalar'))
  document.body.dataset.appPage = view
  document.querySelectorAll('.view').forEach(section => { section.hidden = section.id !== view })
  document.querySelectorAll('.nav button').forEach(button => {
    if (button.dataset.view === (fundView ? 'takip' : view) ||
        (!fundView && view === 'hisse' && button.id === 'chart-nav')) button.setAttribute('aria-current','page')
    else button.removeAttribute('aria-current')
  })
  byId('more-nav').toggleAttribute('data-active',Boolean(byId('more-nav').querySelector('[aria-current="page"]')))
  byId('more-nav').open = false
  if (location.hash !== '#' + route) {
    if (replace || (!fundView && view !== target)) history.replaceState(null,'','#' + route)
    else history.pushState(null,'','#' + route)
  }
  renderStock()
  if (view === 'analiz') {
    exampleMode = symbol === 'ornek'
    movementFilter = ''
    renderResearch()
  }
  if (view === 'takip') refreshNotices()
  if (view === 'tarama' || view === 'bulten') loadMarketReports()
  if (view === 'karsilastir') {
    if (explicitPair) {
      byId('compare-first').value = symbol
      byId('compare-second').value = card
    }
    compareStocks(explicitPair ? reportDate : byId('compare-period').value)
  }
  if (currentStock) {
    if (!fundView) loadFinancial(currentStock)
    if (!marketReports || marketReports.every(row => row.failed)) loadMarketReports()
  }
  window.scrollTo(0,0)
  focusStockCard()
}
async function changeWatch(symbol, toggle) {
  if (!Object.hasOwn(instruments,symbol) || !profile || profileBusy) return
  profileBusy = true
  try {
    applyProfile(await api('watch',{symbol,enabled:!toggle || !profile.watch.includes(symbol)}))
    await refreshNotices()
    info('storage-message','')
  } catch (error) { info('storage-message',error.message,true) }
  finally { profileBusy = false }
}
function tradeCurrency() {
  const isBist = stocks[byId('trade-symbol').value].market === 'BIST'
  byId('price-unit').textContent = isBist ? 'TL' : 'USD'
  byId('fx-label').hidden = !isBist
  byId('trade-fx').required = isBist
}

function markCurrency() {
  const symbol = byId('mark-symbol').value
  const isBist = stocks[symbol]?.market === 'BIST'
  byId('mark-unit').textContent = isBist ? 'TL' : 'USD'
  byId('mark-fx-label').hidden = !isBist
  byId('mark-fx').required = isBist
}
byId('mark-symbol').addEventListener('change',markCurrency)
byId('mark-form').addEventListener('submit',async event => {
  event.preventDefault()
  if (profileBusy) return
  profileBusy = true
  const button = event.currentTarget.querySelector('button')
  button.disabled = true
  try {
    applyProfile(await api('mark',{symbol:byId('mark-symbol').value,price:byId('mark-price').value,
      fx:byId('mark-fx').value}))
    info('mark-message','Elle girilen simülasyon değeri kaydedildi.')
  } catch(error) { info('mark-message',error.message,true) }
  finally { profileBusy = false; button.disabled = false }
})
function applyProfile(record) {
  if (profile && record.revision < profile.revision) return
  profile = record
  state = {...state, watch:record.watch,trades:record.trades}
  render()
}
async function submitTrade(event) {
  event.preventDefault()
  if (!profile || profileBusy) return
  const form = byId('trade-form')
  const button = form.querySelector('button')
  const payload = {
    symbol:byId('trade-symbol').value,side:byId('trade-side').value,
    quantity:byId('trade-qty').value,price:byId('trade-price').value,fx:byId('trade-fx').value
  }
  const fingerprint = JSON.stringify(payload)
  if (pendingOrder?.fingerprint !== fingerprint) {
    pendingOrder = {fingerprint,token:crypto.randomUUID()}
  }
  profileBusy = true
  button.disabled = true
  try {
    applyProfile(await api('trade',{...payload,token:pendingOrder.token}))
    pendingOrder = null
    byId('trade-qty').value = ''
    info('trade-message','Sanal işlem kaydedildi.')
  } catch (error) { info('trade-message',error.message,true) }
  finally { profileBusy = false; button.disabled = false }
}
function updatePrompt() {
  const selected = sourceById[byId('editor-source').value]
  byId('editor-prompt').value = 'Aşağıdaki birincil şirket kaynağını kullanarak Türkçe araştırma kartı taslağı hazırla. 130 karakteri aşmayan başlık ve en fazla 650 karakterlik özet ver. Tarihi ve sayıları değiştirme. Kaynakta olmayan bilgi, fiyat, yorum veya yatırım tavsiyesi ekleme.\n\n' +
    selected.symbol + ' · ' + selected.date + '\n' + selected.url + '\nKaynak kontrol notu: ' + selected.summary
}
function invalidateReview() {
  draft = null
  byId('review').hidden = true
  byId('review-confirm').checked = false
  byId('publish').disabled = true
  info('review-message','')
}
document.addEventListener('click',event => {
  if (!event.target.closest('#more-nav')) byId('more-nav').open = false
  if (session?.invite_mode && session.role === 'reader' && event.target.closest('[data-track-source]')) {
    api('source-open',{}).catch(() => {})
  }
  const noticeAction = event.target.closest('[data-notice]')
  if (noticeAction) {
    markNotices([noticeAction.dataset.notice])
    return
  }
  const item = event.target.closest('[data-view],[data-stock],[data-watch],[data-retract]')
  if (!item) return
  if (item.dataset.stock) {
    event.preventDefault()
    const card = item.dataset.stockCard ||
      (stockDisclosuresOpen && item.closest('.stock-watchlist') ? 'aciklamalar' : '')
    if (!card) byId('stock-name').setAttribute('tabindex','-1')
    selectView(instrumentRoute(item.dataset.stock,card))
    if (!card || card === 'aciklamalar' || pendingStockCard) {
      byId('stock-name').setAttribute('tabindex','-1')
      byId('stock-name').focus()
    }
  } else if (item.dataset.view) {
    event.preventDefault()
    selectView(item.dataset.view)
    const heading = document.querySelector('.view:not([hidden]) h1')
    heading.setAttribute('tabindex','-1')
    heading.focus()
  } else if (item.dataset.watch) {
    changeWatch(item.dataset.watch,true)
  } else {
    const current = readState()
    saveState({...current,articles:current.articles.filter(article => article.id !== item.dataset.retract)})
  }
})
byId('more-nav').addEventListener('keydown',event => {
  if (event.key !== 'Escape' || !event.currentTarget.open) return
  event.currentTarget.open = false
  event.currentTarget.querySelector('summary').focus()
})
function resetFeed() {
  feedLimit = feedPageSize
  renderFeed()
}
byId('feed-query').addEventListener('input',resetFeed)
for (const id of ['feed-market','feed-kind','feed-watched']) byId(id).addEventListener('change',resetFeed)
function focusCompanySearch() {
  if (byId('arastirma').hidden) selectView('arastirma')
  byId('feed-query').focus()
  byId('feed-query').select()
}
byId('app-search').addEventListener('click',focusCompanySearch)
document.addEventListener('keydown',event => {
  if (event.key !== '/' || event.ctrlKey || event.altKey || event.metaKey || byId('workspace').hidden ||
      event.target.closest('input,textarea,select,[contenteditable]')) return
  event.preventDefault()
  focusCompanySearch()
})
byId('watch-form').addEventListener('submit',event => {
  event.preventDefault()
  changeWatch(byId('watch-symbol').value,false)
})
byId('trade-form').addEventListener('submit',submitTrade)
byId('trade-symbol').addEventListener('change',tradeCurrency)
byId('editor-source').addEventListener('change',() => {
  byId('draft-title').value = ''
  byId('draft-summary').value = ''
  updatePrompt()
  invalidateReview()
})
byId('copy-prompt').addEventListener('click',async () => {
  byId('editor-prompt').select()
  try {
    await navigator.clipboard.writeText(byId('editor-prompt').value)
    info('copy-message','Talimat kopyalandı.')
  } catch {
    info('copy-message','Talimat seçildi. ⌘C veya Ctrl+C ile kopyalayabilirsin.')
  }
})
byId('sample-draft').addEventListener('click',() => {
  const source = sourceById[byId('editor-source').value]
  byId('draft-title').value = source.title
  byId('draft-summary').value = source.summary
  invalidateReview()
})
byId('draft-title').addEventListener('input',invalidateReview)
byId('draft-summary').addEventListener('input',invalidateReview)
byId('draft-form').addEventListener('submit',event => {
  event.preventDefault()
  const title = byId('draft-title').value.trim()
  const summary = byId('draft-summary').value.trim()
  if (!title || !summary) return
  invalidateReview()
  draft = {sourceId:byId('editor-source').value,title,summary}
  byId('review-card').innerHTML = cardHtml(articleCard(draft))
  byId('review').hidden = false
  byId('review-confirm').focus()
})
byId('review-confirm').addEventListener('change',() => { byId('publish').disabled = !byId('review-confirm').checked })
byId('publish').addEventListener('click',() => {
  if (!draft || !byId('review-confirm').checked) return
  const current = readState()
  if (current.articles.some(article => article.title === draft.title && article.summary === draft.summary && article.sourceId === draft.sourceId)) {
    info('review-message','Aynı yerel kart zaten yayımlanmış.',true)
    return
  }
  const id = globalThis.crypto?.randomUUID?.() ?? String(Date.now())
  saveState({...current,articles:[...current.articles,{...draft,id}]})
  draft = null
  byId('publish').disabled = true
  byId('review-confirm').checked = false
  info('review-message','Kart yerel araştırma akışına eklendi.')
})
window.addEventListener('storage',event => { if (event.key === key && !session?.invite_mode) { state = {...state,articles:readState().articles}; render() } })
window.addEventListener('hashchange',() => selectView(location.hash.slice(1)))
byId('trade-symbol').innerHTML = stockList.map(stock => `<option value="${stock.symbol}">${stock.symbol} · ${stock.market}</option>`).join('')
byId('manual-symbol').innerHTML = byId('trade-symbol').innerHTML
byId('rating-symbol').innerHTML = byId('trade-symbol').innerHTML
byId('bist-symbol').innerHTML = stockList.filter(stock => stock.market === 'BIST').map(stock =>
  '<option>' + stock.symbol + '</option>').join('')
function updateBistFields() {
  const bank = byId('bist-symbol').value === 'AKBNK'
  byId('bist-company-metrics').hidden = bank
  byId('bist-bank-metrics').hidden = !bank
}
byId('bist-symbol').addEventListener('change',updateBistFields)
updateBistFields()
byId('editor-source').innerHTML = sourceCards.map(card => `<option value="${card.id}">${card.symbol} · ${card.source}</option>`).join('')
state = {...base(),articles:readState().articles}
tradeCurrency()
updatePrompt()
render()

async function api(path, body) {
  if (typeof window.batrendaDemoApi === 'function') return window.batrendaDemoApi(path,body)
  const options = body === undefined ? {} : {method:'POST', headers:{
    'Content-Type':'application/json','X-Batrenda-Local':'1'
  },body:JSON.stringify(body)}
  const response = await fetch('/api/' + path, options)
  const payload = await response.json()
  if (response.status === 403 && session?.invite_mode && session?.role &&
      path !== 'session' && !sessionCheck) {
    sessionCheck = fetch('/api/session').then(result => result.json()).then(current => {
      if (!current.role) location.reload()
    }).catch(() => {}).finally(() => { sessionCheck = null })
  }
  if (!response.ok) throw new Error(payload.error || 'İşlem tamamlanamadı.')
  return payload
}
const selectedLinked = () => inbox.find(item => String(item.id) === byId('linked-item').value)
function linkedButtons() {
  const current = selectedLinked()
  byId('linked-sync').disabled = linkedBusy || !capabilities
  byId('linked-ai').disabled = linkedBusy || !current || !capabilities?.model
  byId('linked-source-draft').disabled = linkedBusy || !current
  byId('linked-save').disabled = linkedBusy || !current
  byId('linked-publish').disabled = linkedBusy || !current || !byId('linked-confirm').checked
  byId('linked-retract').disabled = linkedBusy || current?.status !== 'published'
}
function renderLinkedItem() {
  const current = selectedLinked()
  byId('linked-evidence').innerHTML = current ? '<p class="small">' + escape(current.symbol) + ' · ' +
    escape(current.date) + ' · ' + escape(current.source_headline) + ' · <a href="' + escape(current.url) +
    '" target="_blank" rel="noopener noreferrer">Asıl kaynağı aç ↗</a></p>' : '<p class="small">Kayıt yok. Resmî kaynağı yenileyebilirsin.</p>'
  const nearby = current ? inbox.filter(item => item.id !== current.id && item.date === current.date &&
    item.symbol === current.symbol && item.url !== current.url).slice(0,4) : []
  byId('linked-related').innerHTML = nearby.length ? '<details><summary>Aynı hisse ve tarihteki diğer kaynaklar</summary><ul class="plain">' +
    nearby.map(item => '<li><a href="' + escape(item.url) + '" target="_blank" rel="noopener noreferrer">' +
      escape(item.source + ' · ' + item.source_headline) + ' ↗</a></li>').join('') + '</ul></details>' : ''
  const suggestion = current?.status === 'pending' && current?.draft?.status === 'ready' ? current.draft : null
  const edit = localEdits.get(current?.id) || current?.edit
  byId('linked-title').value = edit?.title ?? current?.title ?? suggestion?.title ?? ''
  byId('linked-summary').value = edit?.summary ?? current?.summary ?? suggestion?.summary ?? ''
  byId('linked-notes').value = edit?.notes ?? ''
  byId('linked-confirm').checked = false
  linkedButtons()
  if (byId('source-history').open) renderHistory().catch(() => {})
}
async function renderHistory() {
  const item = selectedLinked()
  const node = byId('source-revisions')
  if (!item) { node.innerHTML = ''; return }
  const {items} = await api('history?id=' + item.id)
  if (selectedLinked()?.id !== item.id) return
  node.innerHTML = items.length ? items.map(entry => '<li><strong>' +
    (entry.action === 'published' ? 'Yayımlandı' : 'Geri çekildi') +
    '</strong><p class="small">' + escape(new Date(entry.occurred_at).toLocaleString('tr-TR')) + ' · ' +
    escape(entry.actor === 'local' ? 'Yerel editör' : entry.actor) + '</p>' +
    (entry.title ? '<p>' + escape(entry.title) + '</p>' : '') + '</li>').join('') : '<li class="small">Henüz yayın işlemi yok.</li>'
}
byId('source-history').addEventListener('toggle',() => {
  if (byId('source-history').open) renderHistory().catch(error => info('linked-message',error.message,true))
})
function renderLinkedHealth() {
  const provider = byId('linked-provider').value
  const result = capabilities.sync.find(run => run.provider === provider)
  const last = result?.succeeded_at ? new Intl.DateTimeFormat('tr-TR',{dateStyle:'short',timeStyle:'short'}).format(new Date(result.succeeded_at)) : ''
  byId('linked-health').textContent = [
    last ? 'Son başarılı alım: ' + last : 'Kaynak henüz alınmadı.',
    result?.error || '',
    capabilities.model ? 'Yerel model: ' + capabilities.model : (capabilities.configured_model ? 'Yerel model bağlantı bekliyor. Elle taslak açık.' : 'Yerel model kapalı. Elle taslak girebilirsin.')
  ].filter(Boolean).join(' ')
}
function renderInboxOptions(selected = byId('linked-item').value) {
  const filter = byId('linked-filter').value
  const query = normalize(byId('linked-search').value.trim())
  const available = inbox.filter(item =>
    (!filter || item.status === filter || (filter === 'ready' && item.status === 'pending' && item.draft?.status === 'ready')) &&
    (!query || normalize([item.symbol,item.source,item.source_headline].join(' ')).includes(query)))
  byId('linked-item').innerHTML = available.map(item => '<option value="' + item.id + '">' +
    escape(item.date + ' · ' + item.symbol + ' · ' + {pending:'Bekliyor',published:'Yayında',retracted:'Geri çekildi'}[item.status] + ' · ' + item.source_headline +
       (item.draft?.status === 'ready' && item.status === 'pending' ? ' · Taslak hazır' : '')) + '</option>').join('')
  if (available.some(item => String(item.id) === selected)) byId('linked-item').value = selected
  renderLinkedItem()
}
byId('linked-search').addEventListener('input',() => renderInboxOptions())
byId('linked-filter').addEventListener('change',() => renderInboxOptions())
async function loadLinked({editor = true} = {}) {
  const [feed, ratings] = await Promise.all([api('feed'),api('ratings')])
  ratingsFeed = ratings.items.map(ratingCard)
  researchRatings = ratings.items.filter(row => row.scope === 'licensed')
  const display = new Intl.DateTimeFormat('tr-TR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Istanbul'})
  byId('source-freshness').textContent = feed.sources.map(source =>
    source.name + ': ' + (source.last ? 'son alım ' + display.format(new Date(source.last)) : 'henüz alım yok') +
    (source.warning ? ' (son yenilemede eksik)' : '')).join(' · ')
  linkedCards = feed.items.map(item => ({...item,id:'server-' + item.id,kind:'server'}))
  render()
  if (!editor) return
  const [health, queue] = await Promise.all([api('health'),api('inbox')])
  const source = byId('linked-provider').value
  const selected = byId('linked-item').value
  capabilities = health
  inbox = queue.items
  byId('linked-provider').innerHTML = health.providers.map(provider =>
    '<option value="' + escape(provider.id) + '">' + escape(provider.name) + '</option>').join('')
  if (health.providers.some(provider => provider.id === source)) byId('linked-provider').value = source
  renderLinkedHealth()
  renderInboxOptions(selected)
  await Promise.all([loadRatingEditor(),loadMetrics()])
}
const feedbackLabels = {sources:'Şirket açıklamaları ve raporlar',analysts:'Analist görüşleri',
  bulletin:'Yapay zekâ bülteni',portfolio:'Sanal portföy'}
function pilotTiles(stats) {
  return [['Davetini açan okur',stats.enrolled],['Son 7 gün aktif',stats.active_7],
    ['Aktive olan okur',stats.activated],['4. hafta kaynak açan / ölçülebilen',stats.returned_4w + ' / ' + stats.eligible_4w],
    ...stats.price_trials.map(trial => [trial.price + ' TL · ilgi / yanıt / gösterim',
      trial.positive + ' / ' + trial.answered + ' / ' + trial.shown]),
    ...stats.feedback.map(row => [feedbackLabels[row.priority] + ' · tekrar kullanır / yanıt',
      row.use_again + ' / ' + row.answers])]
}
async function loadMetrics() {
  const tiles = pilotTiles(await api('metrics'))
  byId('pilot-metrics').innerHTML = tiles.map(([label,value]) =>
    '<li class="row"><span>' + escape(label) + '</span><strong>' + escape(value) + '</strong></li>').join('')
}
byId('pilot-export').addEventListener('click',async event => {
  const button = event.currentTarget
  button.disabled = true
  try {
    const stats = await api('metrics')
    const lines = ['Batrenda pilot ölçümleri',date.format(new Date()),'',
      ...pilotTiles(stats).map(([label,value]) => label + '\t' + value)]
    downloadText('Batrenda-pilot-ozeti.txt',lines.join('\n') + '\n','text/plain')
    info('pilot-export-message','Özet indirildi.')
  } catch(error) { info('pilot-export-message',error.message,true) }
  finally { button.disabled = false }
})
byId('pilot-panel').addEventListener('toggle',() => {
  if (byId('pilot-panel').open) loadMetrics().catch(error => info('linked-message',error.message,true))
})
const lira = new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'})
async function loadPaidPilot() {
  const {orders} = await api('paid-pilot')
  const labels = {active:'Etkin',closed:'Erişim kapalı',expired:'Süresi doldu'}
  byId('paid-pilot-orders').innerHTML = orders.length ? orders.map(order=>`<li>
    <div class="row"><strong>${escape(order.reference)}</strong><span class="pill">${labels[order.status]}</span></div>
    <p class="small">${escape(lira.format(order.amount_cents/100))} · ${order.allocated}/${order.seats} okur kodu ·
    ${escape(date.format(new Date(order.access_until)))} tarihine kadar</p>
    ${order.status === 'active' ? `<div class="meta">
      <button type="button" class="secondary" data-paid-order="${order.id}" data-paid-action="invite" ${order.allocated >= order.seats ? 'disabled' : ''}>Okur kodu oluştur</button>
      <button type="button" class="secondary" data-paid-order="${order.id}" data-paid-action="close">Pilot erişimini kapat</button>
    </div>` : ''}</li>`).join('') : '<li class="small">Doğrulanmış ödeme kaydı yok.</li>'
}
byId('paid-pilot-admin').addEventListener('toggle',() => {
  if (byId('paid-pilot-admin').open) loadPaidPilot().catch(error=>info('paid-pilot-status',error.message,true))
  else {
    byId('paid-invite-label').hidden = true
    byId('paid-invite-code').value = ''
  }
})
byId('paid-pilot-form').addEventListener('submit',async event => {
  event.preventDefault()
  const form = event.currentTarget
  const button = form.querySelector('button')
  button.disabled = true
  try {
    await api('paid-pilot',{reference:byId('paid-reference').value,amount:byId('paid-amount').value,
      seats:Number(byId('paid-seats').value),days:Number(byId('paid-days').value),confirmed:byId('paid-confirmed').checked})
    form.reset()
    info('paid-pilot-status','Ödeme kaydı eklendi. Okur kodlarını oluşturabilirsin.')
    await loadPaidPilot()
  } catch(error) { info('paid-pilot-status',error.message,true) }
  finally { button.disabled = false }
})
byId('paid-pilot-orders').addEventListener('click',async event => {
  const button = event.target.closest('[data-paid-order]')
  if (!button) return
  const close = button.dataset.paidAction === 'close'
  if (close && !window.confirm('Bu pilotun tüm okur erişimi kapatılsın mı?')) return
  button.disabled = true
  const code = byId('paid-invite-code')
  byId('paid-invite-label').hidden = true
  code.value = ''
  try {
    const result = await api(close ? 'paid-pilot-close' : 'paid-pilot-invite',{id:Number(button.dataset.paidOrder),confirmed:true})
    if (close) info('paid-pilot-status','Pilot erişimi kapatıldı.')
    else {
      code.value = result.token
      byId('paid-invite-label').hidden = false
      code.focus()
      code.select()
      info('paid-pilot-status','Kodu ilgili okura güvenli bir kanaldan ilet.')
    }
    await loadPaidPilot()
  } catch(error) { info('paid-pilot-status',error.message,true) }
  finally { button.disabled = false }
})
async function linkedAction(action) {
  if (linkedBusy) return
  linkedBusy = true
  linkedButtons()
  try { await action() }
  catch (error) { info('linked-message',error.message,true) }
  finally { linkedBusy = false; linkedButtons() }
}
byId('queue-reload').addEventListener('click',() => linkedAction(async () => {
  await loadLinked()
  info('linked-message','Kaynak ve taslak durumu güncellendi.')
}))
byId('linked-provider').addEventListener('change',renderLinkedHealth)
byId('linked-item').addEventListener('change',renderLinkedItem)
byId('linked-confirm').addEventListener('change',linkedButtons)
function editorValues() {
  return {title:byId('linked-title').value,summary:byId('linked-summary').value,notes:byId('linked-notes').value}
}
function cacheEditorValues() {
  const item = selectedLinked()
  if (item) localEdits.set(item.id,editorValues())
}
for (const field of ['linked-title','linked-summary','linked-notes']) byId(field).addEventListener('input',() => {
  cacheEditorValues()
  byId('linked-confirm').checked = false
  linkedButtons()
})
byId('linked-save').addEventListener('click',() => linkedAction(async () => {
  const id = selectedLinked().id
  await api('edit',{id,...editorValues()})
  localEdits.delete(id)
  await loadLinked()
  info('linked-message','Taslak kaydedildi. Henüz yayında değil.')
}))
byId('linked-sync').addEventListener('click',() => linkedAction(async () => {
  info('linked-message','Kaynak getiriliyor…')
  try {
    const result = await api('sync',{provider:byId('linked-provider').value})
    info('linked-message',result.received + ' kaynak kaydı bulundu, ' + result.added +
      ' yeni kayıt eklendi.' + (result.warning ? ' ' + result.warning : ''))
  } finally { await loadLinked() }
}))
byId('linked-source-draft').addEventListener('click',() => {
  const item = selectedLinked()
  if (!item) return
  const notes = byId('linked-notes').value.trim() || item.facts
  if (!notes || notes.length > 650) {
    info('linked-message','Kaynak notunu 650 karaktere kadar kısaltıp tekrar dene.',true)
    return
  }
  byId('linked-title').value = item.symbol + ' · ' + (item.provider === 'sec' ? 'SEC bildirimi' : 'Şirket açıklaması')
  byId('linked-summary').value = notes
  cacheEditorValues()
  byId('linked-confirm').checked = false
  linkedButtons()
  info('linked-message','Kaynak bilgileri taslağa alındı. Yayımlamadan önce kaynağı karşılaştır.')
})
byId('linked-ai').addEventListener('click',() => linkedAction(async () => {
  const id = selectedLinked().id
  info('linked-message','Mac üzerinde taslak hazırlanıyor…')
  const result = await api('draft',{id,notes:byId('linked-notes').value})
  if (selectedLinked()?.id !== id) return
  byId('linked-title').value = result.title
  byId('linked-summary').value = result.summary
  cacheEditorValues()
  byId('linked-confirm').checked = false
  info('linked-message','Taslak eklendi. Yayımlamadan önce kaynağı karşılaştır.')
}))
byId('linked-publish').addEventListener('click',() => linkedAction(async () => {
  const id = selectedLinked().id
  await api('publish',{id,title:byId('linked-title').value,
    summary:byId('linked-summary').value,reviewed:byId('linked-confirm').checked})
  localEdits.delete(id)
  await loadLinked()
  info('linked-message','Kart araştırma akışında yayımlandı.')
}))
byId('linked-retract').addEventListener('click',() => linkedAction(async () => {
  await api('retract',{id:selectedLinked().id})
  await loadLinked()
  info('linked-message','Kart akıştan kaldırıldı. Yayın geçmişi veritabanında duruyor.')
}))
function ratingCard(event) {
  const format = value => value ? unit.format(Number(value)) : '—'
  const targets = event.new_target || event.previous_target ?
    ' · Hedef ' + format(event.previous_target) + ' → ' + format(event.new_target) + ' ' + (event.currency || '') : ''
  const action = event.previous_view ? event.previous_view + ' → ' + event.new_view : event.new_view
  const fixture = event.scope === 'fixture'
  return {
    id:'analyst-' + event.id,kind:fixture ? 'demo' : 'rating',symbol:event.symbol,date:event.source_date,
    title:event.institution + ' · ' + event.symbol,summary:action + targets,
    source:fixture ? 'Sentetik örnek · ' + event.provider : event.provider,
    url:fixture ? null : event.source_url,allowDigest:Boolean(event.allow_digest),
    context:[event.analyst ? 'Analist: ' + event.analyst : '',event.rationale].filter(Boolean).join(' · ')
  }
}
const selectedRating = () => ratingsQueue.find(entry => String(entry.id) === byId('rating-item').value)
function ratingButtons() {
  const item = selectedRating()
  byId('rating-publish').disabled = ratingBusy || !item?.allowed || item?.source_removed ||
    item?.status === 'published' || !byId('rating-confirm').checked
  byId('rating-retract').disabled = ratingBusy || item?.status !== 'published'
}
function renderRatingPreview() {
  const item = selectedRating()
  byId('rating-preview').innerHTML = item ? cardHtml(ratingCard(item)) : '<p class="small">Kuyrukta görüş kartı yok.</p>'
  byId('rating-confirm').checked = false
  ratingButtons()
}
function clearRatingImport() {
  importPreview = null
  byId('rating-import-commit').disabled = true
  byId('rating-import-rows').innerHTML = ''
}
byId('rating-import-file').addEventListener('change',clearRatingImport)
byId('rating-import-license').addEventListener('change',clearRatingImport)
byId('rating-template').addEventListener('click',() => {
  downloadText('Batrenda-analist-sablonu.csv',
    'symbol,url,date,institution,new_view,analyst,previous_view,previous_target,new_target,currency,rationale\r\n','text/csv')
})
byId('rating-import-form').addEventListener('submit',async event => {
  event.preventDefault()
  clearRatingImport()
  const file = byId('rating-import-file').files[0]
  const license = byId('rating-import-license').value
  try {
    if (!file || file.size > 12000) throw new Error('UTF-8 CSV dosyası en fazla 12 KB olmalı.')
    const payload = {license_id:Number(license),csv:await file.text()}
    const result = await api('rating-import',{...payload,preview:true})
    if (file !== byId('rating-import-file').files[0] || license !== byId('rating-import-license').value) return
    importPreview = payload
    byId('rating-import-commit').disabled = !result.added
    byId('rating-import-rows').innerHTML = result.items.map(item => '<li>' + escape(
      item.symbol + ' · ' + item.institution + ' · ' + item.date + (item.added ? ' · Yeni' : ' · Mevcut')) + '</li>').join('')
    info('rating-import-message',result.added + ' yeni kayıt. Aktarım editör kuyruğuna yapılır.')
  } catch (error) { info('rating-import-message',error.message,true) }
})
byId('rating-import-commit').addEventListener('click',async () => {
  if (!importPreview) return
  const payload = importPreview
  clearRatingImport()
  try {
    const result = await api('rating-import',{...payload,preview:false})
    await loadRatingEditor()
    info('rating-import-message',result.added + ' kayıt editör kuyruğuna alındı.')
  } catch (error) { info('rating-import-message',error.message,true) }
})
function ratingFields() {
  const selected = ratingLicenses.find(plan => String(plan.id) === byId('rating-license').value)
  const fixture = selected?.scope === 'fixture'
  for (const field of ['previous_target','new_target','currency','rationale']) {
    const enabled = fixture || Boolean(field === 'rationale' ? selected?.allow_rationale : selected?.allow_targets)
    const node = byId('rating-' + field)
    node.disabled = !enabled
    node.closest('label').hidden = !enabled
    if (!enabled) node.value = ''
  }
}
byId('rating-license').addEventListener('change',ratingFields)
const policyRights = {
  allow_targets:'Hedef fiyat',allow_rationale:'Gerekçe',allow_digest:'İndirme',allow_aggregates:'Toplulaştırma'
}
async function loadPolicies() {
  const {policies} = await api('rating-policies')
  const status = {active:'Etkin',expired:'Süresi doldu',disabled:'Kapalı',scheduled:'Başlangıç bekliyor'}
  byId('policy-list').innerHTML = policies.length ? policies.map(policy => {
    const rights = Object.keys(policyRights).filter(key=>policy[key]).map(key=>policyRights[key])
    return `<li><div class="row"><strong>${escape(policy.provider)}</strong><span class="pill">${status[policy.status]}</span></div>
      <p class="small">${escape(policy.host)} · Bitiş ${escape(policy.valid_until.slice(0,10))}
      ${policy.scope === 'fixture' ? ' · Sentetik' : ''}</p>
      <p class="small">${escape(rights.join(' · ') || 'Temel görüş gösterimi')}<br>İzin referansı · ${escape(policy.evidence)}
      ${policy.status === 'active' ? '<br>Yayında · ' + escape(policy.published_cards) + ' kart' : ''}</p>
      ${policy.status === 'active' || policy.status === 'scheduled' ? `<button type="button" class="secondary"
        data-disable-policy="${policy.id}" data-policy-name="${escape(policy.provider)}">İzni kapat</button>` : ''}</li>`
  }).join('') : '<li class="small">Sağlayıcı izin kaydı yok.</li>'
}
byId('rating-policies').addEventListener('toggle',() => {
  if (byId('rating-policies').open) loadPolicies().catch(error=>info('policy-message',error.message,true))
})
byId('policy-form').addEventListener('submit',async event => {
  event.preventDefault()
  const form = event.currentTarget
  const button = form.querySelector('button')
  button.disabled = true
  try {
    const body = Object.fromEntries(['provider','host','evidence','expires'].map(key=>[key,byId('policy-' + key).value]))
    for (const key of [...Object.keys(policyRights),'confirmed']) body[key] = byId('policy-' + key).checked
    await api('rating-policy',body)
    form.reset()
    info('policy-message','Sağlayıcı izni kaydedildi.')
    await Promise.all([loadPolicies(),loadRatingEditor()])
  } catch(error) { info('policy-message',error.message,true) }
  finally { button.disabled = false }
})
byId('policy-list').addEventListener('click',async event => {
  const button = event.target.closest('[data-disable-policy]')
  if (!button || !window.confirm(button.dataset.policyName + ' izni kapatılsın mı? Okurlar bu kaynağın kartlarını artık göremez.')) return
  button.disabled = true
  try {
    await api('rating-policy-disable',{id:Number(button.dataset.disablePolicy),confirmed:true})
    info('policy-message','İzin kapatıldı. Kartlar okur akışından kaldırıldı.')
    await Promise.all([loadPolicies(),loadLinked()])
  } catch(error) { info('policy-message',error.message,true) }
  finally { button.disabled = false }
})
async function loadRatingEditor() {
  const {licenses,items,supplier_inbox,benzinga} = await api('rating-editor')
  byId('benzinga-panel').hidden = !benzinga
  if (benzinga) {
    const last = benzinga.status
    byId('benzinga-status').textContent = last?.error || (last?.last_success ?
      'Son aktarım ' + date.format(new Date(last.last_success)) + ' · ' + last.added + ' yeni · ' +
        last.revised + ' düzeltme · ' + last.removed + ' geri çekilen · ' + last.rejected + ' alınamayan kayıt' :
      'İlk aktarım bekleniyor.')
  }
  byId('supplier-inbox').hidden = supplier_inbox === null
  byId('supplier-batches').innerHTML = supplier_inbox?.length ? supplier_inbox.map(batch =>
    '<li><strong>' + escape(batch.filename) + '</strong><p class="small">' + escape(batch.error ||
      (batch.added + ' kayıt editör kuyruğuna alındı.')) + '</p></li>').join('') :
    '<li class="small">Otomatik alınan dosya yok.</li>'
  ratingsQueue = items
  ratingLicenses = licenses
  const selected = byId('rating-item').value
  byId('rating-form').hidden = !licenses.length
  byId('rating-policy-message').textContent = licenses.length ?
    'Görüş, açıklama ve hedef fiyat sağlayıcının yayın izni kapsamındaysa ekle.' :
    'Etkin analist yayın sözleşmesi kaydı yok. Gerçek dış analist görüşü ekleme kapalı.'
  byId('rating-license').innerHTML = licenses.map(plan => '<option value="' + plan.id + '">' +
    escape(plan.provider + (plan.scope === 'fixture' ? ' · sentetik' : '')) + '</option>').join('')
  ratingFields()
  const importLicense = byId('rating-import-license')
  const savedLicense = importLicense.value
  importLicense.innerHTML = byId('rating-license').innerHTML
  if (licenses.some(plan => String(plan.id) === savedLicense)) importLicense.value = savedLicense
  else clearRatingImport()
  byId('rating-import-panel').hidden = !licenses.length
  byId('rating-item').innerHTML = items.map(item => '<option value="' + item.id + '">' +
    escape(item.symbol + ' · ' + item.institution + ' · ' +
      (!item.allowed ? 'İzin yok' : {pending:'Bekliyor',published:'Yayında',retracted:'Geri çekildi'}[item.status])) + '</option>').join('')
  if (items.some(item => String(item.id) === selected)) byId('rating-item').value = selected
  renderRatingPreview()
}
byId('benzinga-refresh').addEventListener('click',async event => {
  const button = event.currentTarget
  button.disabled = true
  info('benzinga-status','Görüşler alınıyor…')
  try {
    await api('benzinga-refresh',{})
    await loadLinked()
  } catch(error) { info('benzinga-status',error.message,true) }
  finally { button.disabled = false }
})
byId('rating-item').addEventListener('change',renderRatingPreview)
byId('rating-confirm').addEventListener('change',ratingButtons)
byId('rating-form').addEventListener('submit',async event => {
  event.preventDefault()
  const form = event.currentTarget
  const button = form.querySelector('button')
  button.disabled = true
  try {
    const fields = ['symbol','url','date','institution','analyst','previous_view','new_view',
      'previous_target','new_target','currency','rationale']
    const body = Object.fromEntries(fields.map(field => [field,byId('rating-' + field).value]))
    body.license_id = Number(byId('rating-license').value)
    const result = await api('rating',body)
    await loadRatingEditor()
    byId('rating-item').value = String(result.id)
    renderRatingPreview()
    info('rating-message','Analist kartı inceleme kuyruğunda.')
  } catch (error) { info('rating-message',error.message,true) }
  finally { button.disabled = false }
})
async function reviewRating(publish) {
  const item = selectedRating()
  if (ratingBusy || !item) return
  ratingBusy = true
  ratingButtons()
  try {
    await api('rating-review',{id:item.id,publish,source_revision:item.source_revision,reviewed:byId('rating-confirm').checked})
    await loadLinked()
    info('rating-message',publish ? 'Analist kartı akışta yayımlandı.' : 'Analist kartı akıştan kaldırıldı.')
  } catch (error) { info('rating-message',error.message,true) }
  finally { ratingBusy = false; ratingButtons() }
}
byId('rating-publish').addEventListener('click',() => reviewRating(true))
byId('rating-retract').addEventListener('click',() => reviewRating(false))
byId('bist-form').addEventListener('submit',async event => {
  event.preventDefault()
  const button = event.currentTarget.querySelector('button')
  button.disabled = true
  try {
    const metrics = byId('bist-symbol').value === 'AKBNK' ? ['net_interest','net_fees'] : ['revenue','operating']
    const fields = ['symbol','url','filed','period_end','previous_end','unit','note',
      ...[...metrics,'net'].flatMap(metric => [metric,'prior_' + metric])]
    const body = Object.fromEntries(fields.map(field => [field,byId('bist-' + field).value]))
    body.reviewed = byId('bist-reviewed').checked
    const result = await api('bist-financials',body)
    financialCache.delete(result.document.symbol)
    byId('bist-reviewed').checked = false
    info('bist-message','Çeyrek verisi hisse sayfasına eklendi.')
  } catch (error) { info('bist-message',error.message,true) }
  finally { button.disabled = false }
})
byId('manual-source').addEventListener('submit',async event => {
  event.preventDefault()
  const form = event.currentTarget
  const button = form.querySelector('button')
  button.disabled = true
  try {
    const result = await api('source',{symbol:byId('manual-symbol').value,url:byId('manual-url').value,
      date:byId('manual-date').value,headline:byId('manual-headline').value,facts:byId('manual-facts').value})
    await loadLinked()
    info('manual-message',result.added ? 'Kaynak inceleme kuyruğuna eklendi.' : 'Bu kayıt zaten kuyrukta.')
  } catch (error) { info('manual-message',error.message,true) }
  finally { button.disabled = false }
})
linkedButtons()
async function initialize() {
  session = await api('session')
  if (!session.role) {
    byId('entrance-status').textContent = 'Tek kullanımlık davet veya cihaz kodunu gir.'
    byId('invite-form').hidden = false
    return
  }
  byId('entrance').hidden = true
  byId('workspace').hidden = false
  document.body.classList.add('app-ready')
  document.querySelector('.nav').hidden = false
  document.querySelector('.app-toolbar').hidden = false
  document.querySelector('.nav [data-view="editor"]').hidden = session.role !== 'editor'
  byId('signout').hidden = !session.invite_mode
  byId('pair-panel').hidden = !session.invite_mode
  byId('pricing-trial').hidden = !session.invite_mode || session.role !== 'reader' || Boolean(session.paid_until)
  byId('paid-access').hidden = !session.paid_until
  if (session.paid_until) byId('paid-access-until').textContent = date.format(new Date(session.paid_until)) + ' tarihine kadar etkin.'
  byId('paid-pilot-admin').hidden = !session.invite_mode || session.role !== 'editor'
  byId('pilot-feedback').hidden = !session.invite_mode || session.role !== 'reader'
  byId('legacy-editor').hidden = session.invite_mode
  byId('legacy-publications').hidden = session.invite_mode
  if (session.invite_mode) state = {...state,articles:[]}
  selectView(location.hash.slice(1) || 'arastirma',true)
  await Promise.all([api('profile').then(applyProfile),loadLinked({editor:session.role === 'editor'})])
  await refreshNotices()
}
byId('invite-form').addEventListener('submit',async event => {
  event.preventDefault()
  const form = event.currentTarget
  const button = form.querySelector('button')
  button.disabled = true
  try {
    await api('redeem',{token:byId('invite-code').value.trim()})
    byId('invite-code').value = ''
    await initialize()
  } catch (error) { info('invite-message',error.message,true) }
  finally { button.disabled = false }
})
function showPrice(offer) {
  byId('pricing-prompt').textContent = 'Kaynaklı araştırma ve analist geçmişi aylık ' + offer.price +
    ' TL olsaydı dener miydin? Bu bir ilgi anketi. Para çekilmez veya abonelik açılmaz.'
  byId('pricing-yes').disabled = false
  byId('pricing-no').disabled = false
  byId('pricing-yes').setAttribute('aria-pressed',String(offer.answer === 1))
  byId('pricing-no').setAttribute('aria-pressed',String(offer.answer === 0))
}
const feedbackForm = byId('feedback-form')
const feedbackButton = feedbackForm.querySelector('button')
byId('pilot-feedback').addEventListener('toggle',async () => {
  if (!byId('pilot-feedback').open || !feedbackButton.disabled) return
  try {
    const {answer} = await api('pilot-feedback',{})
    if (answer) {
      byId('feedback-again').value = answer.use_again ? 'yes' : 'no'
      byId('feedback-priority').value = answer.priority
    }
    feedbackButton.disabled = false
  } catch(error) { info('feedback-message',error.message,true) }
})
feedbackForm.addEventListener('submit',async event => {
  event.preventDefault()
  feedbackButton.disabled = true
  try {
    await api('pilot-feedback',{use_again:byId('feedback-again').value === 'yes',priority:byId('feedback-priority').value})
    info('feedback-message','Yanıtın kaydedildi.')
  } catch(error) { info('feedback-message',error.message,true) }
  finally { feedbackButton.disabled = false }
})
byId('pricing-trial').addEventListener('toggle',async () => {
  if (!byId('pricing-trial').open) return
  try { showPrice(await api('price',{})) }
  catch (error) { info('pricing-message',error.message,true) }
})
for (const [id,value] of [['pricing-yes',true],['pricing-no',false]]) {
  byId(id).addEventListener('click',async () => {
    try {
      showPrice(await api('price',{interested:value}))
      info('pricing-message','Yanıtın kaydedildi.')
    } catch (error) { info('pricing-message',error.message,true) }
  })
}
byId('pair-button').addEventListener('click',async () => {
  const button = byId('pair-button')
  byId('pair-code-label').hidden = true
  byId('pair-code').value = ''
  button.disabled = true
  try {
    const result = await api('pair',{})
    byId('pair-code').value = result.token
    byId('pair-code-label').hidden = false
    byId('pair-code').focus()
    byId('pair-code').select()
    info('pair-message','Kodu ikinci tarayıcıdaki giriş alanına yapıştır.')
  } catch (error) { info('pair-message',error.message,true) }
  finally { button.disabled = false }
})
byId('signout').addEventListener('click',async () => {
  if (!window.confirm('Bu tarayıcıda oturumu kapatmak istiyor musun? Yeniden giriş için bağlı cihazdan yeni kod gerekir.')) return
  try {
    await api('signout',{})
    location.hash = ''
    location.reload()
  } catch (error) { window.alert(error.message) }
})
initialize().catch(error => {
  byId('entrance-status').textContent = 'Yerel sunucuya erişilemedi. ' + error.message
  info('storage-message','Yerel sunucuya erişilemedi. ' + error.message,true)
})
window.setInterval(() => {
  if (session?.role && document.visibilityState === 'visible') {
    loadLinked({editor:false}).catch(() => {})
    refreshNotices()
    if (!profileBusy) api('profile').then(record => { if (!profileBusy) applyProfile(record) }).catch(() => {})
  }
}, 30000)

