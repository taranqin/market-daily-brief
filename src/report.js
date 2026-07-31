"use strict";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function number(value, digits = 2) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "-";
  return parsed.toLocaleString("zh-CN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function signed(value, digits = 2) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "-";
  return `${parsed > 0 ? "+" : ""}${number(parsed, digits)}`;
}

function percent(value, digits = 2) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "-";
  return `${parsed > 0 ? "+" : ""}${number(parsed * 100, digits)}%`;
}

function money(value, digits = 2) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "-";
  return `${parsed < 0 ? "-" : ""}$${number(Math.abs(parsed), digits)}`;
}

function tone(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed === 0) return "neutral";
  return parsed > 0 ? "positive" : "negative";
}

function localDateTime(value, timeZone) {
  const date = value ? new Date(value) : new Date();
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function sparkline(points, options = {}) {
  const values = (Array.isArray(points) ? points : []).map(Number).filter(Number.isFinite);
  if (values.length < 2) return '<div class="chart-empty">暂无分时走势</div>';
  const width = 320;
  const height = 74;
  const padding = 4;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coordinates = values.map((value, index) => {
    const x = padding + (index / (values.length - 1)) * (width - padding * 2);
    const y = height - padding - ((value - min) / span) * (height - padding * 2);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  const color = options.color || "#23856d";
  return [
    `<svg class="sparkline" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(options.label || "走势")}">`,
    `<polyline points="${coordinates.join(" ")}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
    "</svg>",
  ].join("");
}

function polar(cx, cy, radius, degrees) {
  const radians = (degrees - 180) * Math.PI / 180;
  return {
    x: cx + radius * Math.cos(radians),
    y: cy + radius * Math.sin(radians),
  };
}

function ringSegment(cx, cy, inner, outer, start, end) {
  const a = polar(cx, cy, outer, start);
  const b = polar(cx, cy, outer, end);
  const c = polar(cx, cy, inner, end);
  const d = polar(cx, cy, inner, start);
  const large = end - start > 180 ? 1 : 0;
  return [
    `M ${a.x.toFixed(2)} ${a.y.toFixed(2)}`,
    `A ${outer} ${outer} 0 ${large} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`,
    `L ${c.x.toFixed(2)} ${c.y.toFixed(2)}`,
    `A ${inner} ${inner} 0 ${large} 0 ${d.x.toFixed(2)} ${d.y.toFixed(2)} Z`,
  ].join(" ");
}

function fearGreedGauge(item) {
  if (!item) return '<div class="chart-empty">指数暂不可用</div>';
  const score = Math.max(0, Math.min(100, Number(item.score) || 0));
  const cx = 180;
  const cy = 164;
  const angle = (score / 100) * 180;
  const tip = polar(cx, cy, 94, angle);
  const left = polar(cx, cy, 9, angle - 90);
  const right = polar(cx, cy, 9, angle + 90);
  const segments = [
    [0, 45, "极度恐慌", "#f4d9dc"],
    [45, 81, "恐慌", "#f7e7d8"],
    [81, 99, "中性", "#e7e9ec"],
    [99, 135, "贪婪", "#dcece5"],
    [135, 180, "极度贪婪", "#cce4d9"],
  ];
  const segmentPaths = segments.map(([start, end, label, fill]) => {
    const middle = (start + end) / 2;
    const textPoint = polar(cx, cy, 126, middle);
    return [
      `<path d="${ringSegment(cx, cy, 102, 154, start + 1, end - 1)}" fill="${fill}" stroke="#fff" stroke-width="2"/>`,
      `<text x="${textPoint.x.toFixed(1)}" y="${textPoint.y.toFixed(1)}" class="gauge-zone" text-anchor="middle">${label}</text>`,
    ].join("");
  }).join("");
  const ticks = Array.from({ length: 11 }, (_, index) => {
    const point = polar(cx, cy, 91, index * 18);
    return `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="2.2" fill="#8b929b"/>`;
  }).join("");
  const labels = [0, 25, 50, 75, 100].map((value) => {
    const point = polar(cx, cy, 73, value * 1.8);
    return `<text x="${point.x.toFixed(1)}" y="${(point.y + 4).toFixed(1)}" class="gauge-tick" text-anchor="middle">${value}</text>`;
  }).join("");
  return [
    '<svg class="fear-gauge" viewBox="0 0 360 190" role="img" aria-label="恐慌贪婪指数">',
    segmentPaths,
    ticks,
    labels,
    `<path d="M ${left.x.toFixed(1)} ${left.y.toFixed(1)} L ${tip.x.toFixed(1)} ${tip.y.toFixed(1)} L ${right.x.toFixed(1)} ${right.y.toFixed(1)} Z" fill="#1e252d"/>`,
    `<circle cx="${cx}" cy="${cy}" r="7" fill="#1e252d"/>`,
    `<text x="${cx}" y="${cy - 12}" class="gauge-score" text-anchor="middle">${number(score, 0)}</text>`,
    "</svg>",
  ].join("");
}

function marketCard(item) {
  return `
    <article class="market-card">
      <div class="market-label">${escapeHtml(item.name)}</div>
      <div class="market-value">${number(item.value, 2)}</div>
      <div class="market-change ${tone(item.changePct)}">
        ${signed(item.change, 2)} <strong>${percent(item.changePct, 2)}</strong>
      </div>
      ${sparkline(item.points, {
        color: item.changePct >= 0 ? "#23856d" : "#b74750",
        label: `${item.name} 常规交易时段走势`,
      })}
      <div class="market-meta">${escapeHtml(item.sessionDate)} · ${item.pointCount} 个 5 分钟点</div>
    </article>
  `;
}

function fearGreedCard(item) {
  return `
    <article class="market-card fear-card">
      <div class="market-label">恐慌贪婪指数</div>
      ${fearGreedGauge(item)}
      <div class="fear-label ${item && item.score >= 55 ? "positive" : item && item.score < 45 ? "negative" : "neutral"}">
        ${escapeHtml(item?.label || "暂无")}
      </div>
    </article>
  `;
}

function macroSection(macro) {
  if (!macro?.items?.length) return "";
  return `
    <section class="report-section">
      <div class="section-heading">
        <span class="section-number">02</span>
        <div><p>MACRO WATCH</p><h2>重要新闻</h2></div>
      </div>
      <div class="news-list">
        ${macro.items.map((item) => `
          <article class="news-row">
            <div class="news-category">${escapeHtml({
              fed: "美联储",
              inflation: "通胀",
              jobs: "就业",
              trade: "贸易",
              geopolitics: "地缘",
            }[item.category] || "宏观")}</div>
            <div>
              <h3><a href="${escapeHtml(item.url)}">${escapeHtml(item.title)}</a></h3>
              <p>${escapeHtml(item.summary)}</p>
              <small>${escapeHtml(item.source)} · ${escapeHtml(localDateTime(item.publishedAt, "America/New_York"))}</small>
            </div>
          </article>
        `).join("")}
      </div>
    </section>
  `;
}

function youtubeSection(digest, sectionNumber) {
  if (!digest?.items?.length) return "";
  return `
    <section class="report-section">
      <div class="section-heading">
        <span class="section-number">${String(sectionNumber).padStart(2, "0")}</span>
        <div><p>CREATOR INTELLIGENCE</p><h2>YouTube 频道观察</h2></div>
      </div>
      <div class="video-list">
        ${digest.items.map((item) => `
          <article class="video-item">
            <div class="video-header">
              <div>
                <div class="video-channel">${escapeHtml(item.channelName)}</div>
                <h3><a href="${escapeHtml(item.url)}">${escapeHtml(item.title)}</a></h3>
              </div>
              <time>${escapeHtml(localDateTime(item.publishedAt, "America/New_York"))}</time>
            </div>
            <p class="video-summary">${escapeHtml(item.analysis.summary)}</p>
            ${item.analysis.tickers?.length ? `
              <div class="ticker-grid">
                ${item.analysis.tickers.map((ticker) => `
                  <div class="ticker-view">
                    <strong>${escapeHtml(ticker.ticker)}</strong>
                    <span>${escapeHtml(ticker.view)}</span>
                    ${ticker.levels?.length ? `<small>价位：${ticker.levels.map((value) => number(value, 2)).join(" / ")}</small>` : ""}
                  </div>
                `).join("")}
              </div>
            ` : ""}
            ${item.analysis.warning ? `<div class="quality-note">${escapeHtml(item.analysis.warning)}</div>` : ""}
          </article>
        `).join("")}
      </div>
    </section>
  `;
}

function portfolioSection(portfolio, sectionNumber) {
  if (!portfolio?.available) return "";
  const totals = portfolio.totals;
  return `
    <section class="report-section">
      <div class="section-heading">
        <span class="section-number">${String(sectionNumber).padStart(2, "0")}</span>
        <div><p>OPTIONAL PORTFOLIO</p><h2>我的持仓</h2></div>
      </div>
      <div class="portfolio-summary">
        <div><span>持仓市值</span><strong>${money(totals.marketValue, 0)}</strong></div>
        <div><span>当日盈亏</span><strong class="${tone(totals.dayPnl)}">${money(totals.dayPnl, 0)}</strong></div>
        <div><span>未实现盈亏</span><strong class="${tone(totals.unrealizedPnl)}">${money(totals.unrealizedPnl, 0)} <small>${percent(totals.unrealizedPnlPct, 1)}</small></strong></div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>标的</th><th>最新价</th><th>当日涨跌</th><th>持股</th><th>平均成本</th><th>市值</th><th>未实现盈亏</th></tr></thead>
          <tbody>
            ${portfolio.rows.map((row) => `
              <tr>
                <td><strong>${escapeHtml(row.ticker)}</strong><small>${escapeHtml(row.name)}</small></td>
                <td>${money(row.price)}</td>
                <td class="${tone(row.changePct)}">${percent(row.changePct)}</td>
                <td>${number(row.shares, 2)}</td>
                <td>${row.avgCost === null ? "-" : money(row.avgCost)}</td>
                <td>${money(row.marketValue, 0)}</td>
                <td class="${tone(row.unrealizedPnl)}">${row.unrealizedPnl === null ? "-" : `${money(row.unrealizedPnl, 0)} ${percent(row.unrealizedPnlPct, 1)}`}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
      <p class="section-footnote">持仓仅在本机配置和计算；本报告不包含策略买卖建议。</p>
    </section>
  `;
}

function freshnessDetails(snapshot) {
  const rows = [];
  for (const item of snapshot.market.indices || []) {
    rows.push([item.name, item.asOf, item.source, item.cache]);
  }
  if (snapshot.market.fearGreed) {
    rows.push(["恐慌贪婪指数", snapshot.market.fearGreed.asOf, "CNN", snapshot.market.fearGreed.cache]);
  }
  if (snapshot.macro?.items?.length) {
    rows.push(["重要新闻", snapshot.generatedAt, snapshot.macro.source, snapshot.macro.cache]);
  }
  if (snapshot.youtube?.items?.length) {
    rows.push(["YouTube", snapshot.generatedAt, "YouTube", "network/cache"]);
  }
  const warnings = snapshot.warnings || [];
  return `
    <details class="freshness">
      <summary>数据来源与新鲜度${warnings.length ? ` · ${warnings.length} 项注意` : " · OK"}</summary>
      <div class="freshness-body">
        <table>
          <thead><tr><th>数据</th><th>时间</th><th>来源</th><th>状态</th></tr></thead>
          <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell || "-")}</td>`).join("")}</tr>`).join("")}</tbody>
        </table>
        ${warnings.length ? `<ul>${warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join("")}</ul>` : ""}
      </div>
    </details>
  `;
}

function buildReportHtml(snapshot, config) {
  const title = config.report.title || "每日市场简报";
  let sectionNumber = 2;
  const macro = macroSection(snapshot.macro);
  if (macro) sectionNumber += 1;
  const youtube = youtubeSection(snapshot.youtube, sectionNumber);
  if (youtube) sectionNumber += 1;
  const portfolio = portfolioSection(snapshot.portfolio, sectionNumber);
  const marketCards = [
    ...(snapshot.market.indices || []).map(marketCard),
    snapshot.market.fearGreed ? fearGreedCard(snapshot.market.fearGreed) : "",
  ].filter(Boolean).join("");
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(title)} · ${escapeHtml(snapshot.market.marketDate || "")}</title>
  <style>
    :root {
      --navy: #12263f;
      --blue: #285d83;
      --ink: #1a2430;
      --muted: #667383;
      --line: #d7dee6;
      --soft: #f3f5f7;
      --green: #23856d;
      --red: #b74750;
      --gold: #b4914b;
      --white: #fff;
    }
    * { box-sizing: border-box; }
    html { background: #e9edf1; }
    body {
      margin: 0;
      color: var(--ink);
      background: #e9edf1;
      font-family: "Segoe UI", "Microsoft YaHei", Arial, sans-serif;
      font-size: 14px;
      line-height: 1.55;
      letter-spacing: 0;
    }
    a { color: inherit; text-decoration: none; }
    a:hover { color: var(--blue); text-decoration: underline; }
    .report {
      width: min(1120px, calc(100% - 32px));
      margin: 24px auto;
      padding: 0 44px 38px;
      background: var(--white);
      box-shadow: 0 8px 28px rgba(18, 38, 63, .08);
    }
    .masthead {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 32px;
      align-items: end;
      margin: 0 -44px 32px;
      padding: 30px 44px 26px;
      color: #fff;
      background: var(--navy);
      border-bottom: 4px solid var(--gold);
    }
    .eyebrow, .section-heading p {
      margin: 0 0 5px;
      color: #aebfd1;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0;
    }
    h1 { margin: 0; font-size: 31px; line-height: 1.2; font-weight: 720; }
    .masthead-meta { text-align: right; font-variant-numeric: tabular-nums; }
    .masthead-meta strong { display: block; font-size: 18px; }
    .masthead-meta span { color: #bac7d4; font-size: 12px; }
    .report-section { margin: 0 0 38px; }
    .section-heading {
      display: flex;
      gap: 14px;
      align-items: center;
      margin-bottom: 16px;
      padding-bottom: 9px;
      border-bottom: 1px solid var(--line);
    }
    .section-number {
      display: grid;
      width: 36px;
      height: 36px;
      place-items: center;
      flex: 0 0 auto;
      color: #fff;
      background: var(--blue);
      font-size: 12px;
      font-weight: 750;
    }
    .section-heading p { color: var(--gold); }
    h2 { margin: 0; color: var(--navy); font-size: 21px; line-height: 1.15; }
    h3 { margin: 0; color: var(--navy); font-size: 15px; line-height: 1.4; }
    .market-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
    }
    .market-card {
      min-width: 0;
      padding: 20px 20px 14px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: var(--soft);
    }
    .market-label { color: var(--muted); font-size: 14px; font-weight: 650; }
    .market-value {
      margin-top: 8px;
      color: var(--ink);
      font-size: 30px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .market-change { margin-top: 1px; font-size: 15px; font-variant-numeric: tabular-nums; }
    .sparkline { display: block; width: 100%; height: 74px; margin: 13px 0 5px; }
    .market-meta { color: var(--muted); font-size: 10px; }
    .positive { color: var(--green) !important; }
    .negative { color: var(--red) !important; }
    .neutral { color: var(--muted) !important; }
    .chart-empty { display: grid; min-height: 110px; place-items: center; color: var(--muted); font-size: 12px; }
    .fear-card { position: relative; text-align: center; }
    .fear-card .market-label { text-align: left; }
    .fear-gauge { display: block; width: 100%; height: 146px; margin: -2px auto -2px; overflow: visible; }
    .gauge-zone { fill: #535b64; font-size: 10px; font-weight: 700; }
    .gauge-tick { fill: #7b838d; font-size: 9px; }
    .gauge-score { fill: var(--ink); font-size: 25px; font-weight: 800; }
    .fear-label { margin-top: -1px; font-size: 13px; font-weight: 750; }
    .news-list { border-top: 1px solid var(--line); }
    .news-row {
      display: grid;
      grid-template-columns: 72px minmax(0, 1fr);
      gap: 16px;
      padding: 15px 0;
      border-bottom: 1px solid var(--line);
    }
    .news-category {
      align-self: start;
      padding: 4px 7px;
      color: var(--navy);
      background: #e8edf2;
      border-left: 3px solid var(--gold);
      font-size: 11px;
      font-weight: 750;
      text-align: center;
    }
    .news-row p { margin: 5px 0 4px; color: #384657; }
    .news-row small, .video-header time, .quality-note, .section-footnote { color: var(--muted); font-size: 11px; }
    .video-list { display: grid; gap: 16px; }
    .video-item {
      padding: 17px 18px;
      border: 1px solid var(--line);
      border-left: 4px solid var(--blue);
      border-radius: 4px;
      break-inside: avoid;
    }
    .video-header {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 16px;
      align-items: start;
    }
    .video-channel { margin-bottom: 3px; color: var(--gold); font-size: 11px; font-weight: 750; }
    .video-summary { margin: 10px 0 12px; color: #334254; }
    .ticker-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .ticker-view {
      display: grid;
      grid-template-columns: 58px minmax(0, 1fr);
      gap: 7px 10px;
      padding: 9px 10px;
      background: var(--soft);
      border-top: 2px solid #c4ced8;
    }
    .ticker-view strong { color: var(--navy); }
    .ticker-view span { min-width: 0; overflow-wrap: anywhere; }
    .ticker-view small { grid-column: 2; color: var(--blue); font-weight: 650; }
    .quality-note { margin-top: 10px; padding-top: 8px; border-top: 1px dotted var(--line); }
    .portfolio-summary {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1px;
      margin-bottom: 12px;
      background: var(--line);
      border: 1px solid var(--line);
    }
    .portfolio-summary div { padding: 12px 14px; background: #fff; }
    .portfolio-summary span { display: block; color: var(--muted); font-size: 11px; }
    .portfolio-summary strong { display: block; margin-top: 4px; color: var(--navy); font-size: 19px; }
    .portfolio-summary small { font-size: 11px; }
    .table-wrap { overflow-x: auto; border: 1px solid var(--line); }
    table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
    th, td { padding: 9px 10px; border-bottom: 1px solid var(--line); text-align: right; white-space: nowrap; }
    th:first-child, td:first-child { text-align: left; }
    th { color: #fff; background: var(--navy); font-size: 11px; }
    tbody tr:nth-child(even) td { background: var(--soft); }
    td small { display: block; max-width: 150px; overflow: hidden; color: var(--muted); font-size: 10px; text-overflow: ellipsis; }
    .section-footnote { margin: 8px 0 0; }
    .freshness { margin: 12px 0 20px; border: 1px solid var(--line); background: #fafbfc; }
    .freshness summary { padding: 9px 12px; color: var(--navy); font-weight: 650; cursor: pointer; }
    .freshness-body { padding: 0 12px 12px; }
    .freshness-body table { font-size: 11px; }
    .freshness-body th { background: #dfe5eb; color: var(--navy); }
    .freshness-body td { text-align: left; white-space: normal; }
    .freshness-body ul { margin: 9px 0 0; color: var(--red); }
    .disclaimer {
      margin: 24px -44px -38px;
      padding: 16px 44px;
      color: #697584;
      background: #eef1f4;
      border-top: 1px solid var(--line);
      font-size: 10px;
    }
    @media (max-width: 820px) {
      .report { width: 100%; margin: 0; padding: 0 18px 28px; box-shadow: none; }
      .masthead { margin: 0 -18px 26px; padding: 24px 18px 21px; }
      h1 { font-size: 26px; }
      .market-grid { grid-template-columns: 1fr; }
      .ticker-grid { grid-template-columns: 1fr; }
      .portfolio-summary { grid-template-columns: 1fr; }
      .disclaimer { margin-right: -18px; margin-left: -18px; padding-right: 18px; padding-left: 18px; }
    }
    @media print {
      @page { size: A4; margin: 10mm; }
      html, body { background: #fff; }
      body { font-size: 10px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .report { width: auto; margin: 0; padding: 0 7mm 12mm; box-shadow: none; }
      .masthead { margin: 0 -7mm 9mm; padding: 9mm 7mm 7mm; }
      h1 { font-size: 23px; }
      .report-section { margin-bottom: 9mm; }
      .market-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 3mm; }
      .market-card { padding: 4mm 4mm 3mm; }
      .market-value { font-size: 22px; }
      .sparkline { height: 55px; }
      .fear-gauge { height: 115px; }
      .ticker-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .portfolio-summary { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .video-item, .news-row, table, .portfolio-summary { break-inside: avoid; }
      .freshness { display: none; }
      .disclaimer {
        position: fixed;
        right: 10mm;
        bottom: 4mm;
        left: 10mm;
        margin: 0;
        padding: 2mm 0 0;
        background: #fff;
        border-top: 1px solid var(--line);
        font-size: 7px;
      }
    }
  </style>
</head>
<body>
  <main class="report">
    <header class="masthead">
      <div><p class="eyebrow">US EQUITIES · MARKET DAILY BRIEF</p><h1>${escapeHtml(title)}</h1></div>
      <div class="masthead-meta"><strong>${escapeHtml(snapshot.market.marketDate || "最新市场")}</strong><span>生成于 ${escapeHtml(localDateTime(snapshot.generatedAt, config.timeZone))}</span></div>
    </header>
    <section class="report-section">
      <div class="section-heading">
        <span class="section-number">01</span>
        <div><p>MARKET OVERVIEW</p><h2>市场概览</h2></div>
      </div>
      <div class="market-grid">${marketCards || '<div class="chart-empty">市场数据暂不可用</div>'}</div>
    </section>
    ${macro}
    ${youtube}
    ${portfolio}
    ${freshnessDetails(snapshot)}
    <footer class="disclaimer">本简报用于信息整理，不构成投资建议。行情可能存在延迟；交易前请以券商报价和原始来源为准。邮箱密码仅由 Windows 当前用户加密保存在本机。</footer>
  </main>
</body>
</html>`;
}

module.exports = {
  buildReportHtml,
  escapeHtml,
  fearGreedGauge,
  money,
  percent,
  sparkline,
};
