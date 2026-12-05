<p align="center">
  <img src="docs/media/logo.png" alt="Batrenda logo" width="88">
</p>

<h1 align="center">Batrenda</h1>

<h3 align="center">Research US and Turkish stocks from their own filings: every number links to the report it came from.</h3>

<p align="center">
  <a href="https://biontra.github.io/batrenda-demo/"><img src="https://img.shields.io/badge/Open%20the%20demo-biontra.github.io-163029?style=for-the-badge" alt="Open the demo"></a>
</p>

<p align="center">
  <img src="docs/media/batrenda-demo.gif" alt="Batrenda: the market feed, a quarterly revenue chart for NVIDIA, the company scan sorted by yearly change, and the watchlist" width="900">
</p>

<table align="center">
  <tr>
    <td align="center" valign="top" width="200"><h1>25</h1><b>Assets</b><br><sub>20 stocks (US and Borsa İstanbul) and 5 funds</sub></td>
    <td align="center" valign="top" width="200"><h1>2</h1><b>Official sources</b><br><sub>SEC XBRL filings for US, KAP disclosures for Turkey</sub></td>
    <td align="center" valign="top" width="200"><h1>6</h1><b>Quarters charted</b><br><sub>revenue, operating and net profit; 15 of 20 stocks have all 6</sub></td>
    <td align="center" valign="top" width="200"><h1>0</h1><b>Accounts</b><br><sub>static site; your watchlist stays in your browser</sub></td>
  </tr>
</table>

## What it does

- **Feed:** latest company announcements and results (newsroom, SEC 8-K, KAP), each with a link to the source.
- **Chart:** quarterly revenue and profit for one company, with the filing behind every point.
- **Scan:** all companies sorted by how much revenue or profit grew against the same quarter last year.
- **Watchlist and portfolio:** follow stocks and funds, add practice trades and download a short summary.
- **Funds:** KAP fund profiles with risk level, category and strategy.

The interface is in Turkish.

## Be aware

This is a prototype, not an investment tool.

- No live prices and no licensed analyst feed. The sample analyst views are made up.
- Financial reports are a snapshot taken for the demo (30 November to 1 December 2026), not updated automatically.
- Practice trades never place a real order.

## Run locally

No build step. Serve the folder and open http://localhost:8470:

```bash
python3 -m http.server 8470
```

## Files

- `index.html`, `app.js`, `app.css`: the app
- `financial-data.json`, `company-feed.json`, `companies.js`: the data snapshot (companies, funds, filings, feed)
- `research/`: one plain-text research file per company, with source links
