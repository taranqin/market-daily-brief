"use strict";

const { cached, fetchJson } = require("./net");

const INDEX_DEFINITIONS = [
  { id: "nasdaq", symbol: "^IXIC", name: "纳斯达克综合指数" },
  { id: "sp500", symbol: "^GSPC", name: "标普 500" },
];

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function dateParts(timestamp, timeZone = "America/New_York") {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(timestamp * 1000));
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    minuteOfDay: Number(map.hour) * 60 + Number(map.minute),
  };
}

function parseIntradayChart(payload, definition) {
  const result = payload?.chart?.result?.[0];
  if (!result) {
    throw new Error(payload?.chart?.error?.description || `Yahoo 未返回 ${definition.symbol} 行情`);
  }
  const timestamps = result.timestamp || [];
  const quote = result.indicators?.quote?.[0] || {};
  const closes = quote.close || [];
  const timeZone = result.meta?.exchangeTimezoneName || "America/New_York";
  const grouped = new Map();

  timestamps.forEach((timestamp, index) => {
    const close = number(closes[index]);
    if (close === null) return;
    const local = dateParts(timestamp, timeZone);
    if (local.minuteOfDay < 570 || local.minuteOfDay > 960) return;
    if (!grouped.has(local.date)) grouped.set(local.date, []);
    grouped.get(local.date).push({ timestamp, close });
  });

  const sessions = [...grouped.entries()]
    .map(([date, points]) => ({
      date,
      points: points.sort((a, b) => a.timestamp - b.timestamp),
    }))
    .filter((session) => session.points.length >= 2)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!sessions.length) throw new Error(`${definition.symbol} 没有可用的常规交易时段数据`);

  const current = sessions.at(-1);
  const previous = sessions.at(-2);
  const last = current.points.at(-1);
  const previousClose = previous?.points?.at(-1)?.close
    ?? number(result.meta?.chartPreviousClose)
    ?? number(result.meta?.previousClose);
  const change = previousClose === null || previousClose === undefined
    ? null
    : last.close - previousClose;
  const changePct = change === null || !previousClose ? null : change / previousClose;

  return {
    ...definition,
    value: last.close,
    previousClose,
    change,
    changePct,
    sessionDate: current.date,
    asOf: new Date(last.timestamp * 1000).toISOString(),
    points: current.points.map((point) => point.close),
    pointCount: current.points.length,
    source: "Yahoo Finance",
  };
}

async function fetchIndex(definition) {
  const symbol = encodeURIComponent(definition.symbol);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?range=5d&interval=5m&includePrePost=false&events=div%2Csplits`;
  const result = await cached(
    `market_index_${definition.id}`,
    async () => parseIntradayChart(await fetchJson(url), definition),
    { ttlMs: 5 * 60 * 1000, maxStaleMs: 3 * 24 * 60 * 60 * 1000 }
  );
  return { ...result.value, cache: result.cache, cacheWarning: result.warning || null };
}

function fearGreedLabel(score) {
  if (!Number.isFinite(score)) return "暂无";
  if (score < 25) return "极度恐慌";
  if (score < 45) return "恐慌";
  if (score <= 55) return "中性";
  if (score <= 75) return "贪婪";
  return "极度贪婪";
}

function parseFearGreed(payload) {
  const current = payload?.fear_and_greed || payload?.fearAndGreed || payload;
  const score = number(current?.score ?? current?.value);
  if (score === null) throw new Error("CNN 恐慌贪婪指数格式发生变化");
  const historySource = payload?.fear_and_greed_historical?.data
    || payload?.fearAndGreedHistorical?.data
    || current?.history
    || [];
  const history = (Array.isArray(historySource) ? historySource : [])
    .map((item) => number(item?.y ?? item?.score ?? item?.value))
    .filter((item) => item !== null)
    .slice(-40);
  return {
    score: Math.max(0, Math.min(100, score)),
    label: fearGreedLabel(score),
    previousClose: number(current?.previous_close ?? current?.previousClose),
    asOf: current?.timestamp || current?.last_update || new Date().toISOString(),
    history,
    source: "CNN",
  };
}

async function fetchFearGreed() {
  const url = "https://production.dataviz.cnn.io/index/fearandgreed/graphdata";
  const result = await cached(
    "cnn_fear_greed",
    async () => parseFearGreed(await fetchJson(url, {
      headers: { Referer: "https://www.cnn.com/markets/fear-and-greed" },
    })),
    { ttlMs: 30 * 60 * 1000, maxStaleMs: 3 * 24 * 60 * 60 * 1000 }
  );
  return { ...result.value, cache: result.cache, cacheWarning: result.warning || null };
}

function parseDailyQuote(payload, ticker) {
  const result = payload?.chart?.result?.[0];
  if (!result) throw new Error(payload?.chart?.error?.description || `${ticker} 行情不可用`);
  const timestamps = result.timestamp || [];
  const quote = result.indicators?.quote?.[0] || {};
  const closes = quote.close || [];
  const rows = timestamps
    .map((timestamp, index) => ({ timestamp, close: number(closes[index]) }))
    .filter((row) => row.close !== null);
  if (!rows.length) throw new Error(`${ticker} 没有可用收盘价`);
  const last = rows.at(-1);
  const previous = rows.at(-2);
  const previousClose = previous?.close ?? number(result.meta?.chartPreviousClose);
  const change = previousClose === null || previousClose === undefined
    ? null
    : last.close - previousClose;
  return {
    ticker,
    name: result.meta?.longName || result.meta?.shortName || ticker,
    price: last.close,
    previousClose,
    change,
    changePct: change === null || !previousClose ? null : change / previousClose,
    currency: result.meta?.currency || "USD",
    asOf: new Date(last.timestamp * 1000).toISOString(),
    source: "Yahoo Finance",
  };
}

async function fetchQuote(ticker) {
  const symbol = encodeURIComponent(String(ticker).toUpperCase());
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?range=10d&interval=1d&includePrePost=false&events=div%2Csplits`;
  const result = await cached(
    `quote_${ticker}`,
    async () => parseDailyQuote(await fetchJson(url), ticker),
    { ttlMs: 15 * 60 * 1000, maxStaleMs: 3 * 24 * 60 * 60 * 1000 }
  );
  return { ...result.value, cache: result.cache, cacheWarning: result.warning || null };
}

async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await mapper(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function fetchMarketSnapshot(config) {
  const definitions = INDEX_DEFINITIONS.filter((item) => (
    (item.id === "nasdaq" && config.market.showNasdaq)
    || (item.id === "sp500" && config.market.showSp500)
  ));
  const tasks = definitions.map((definition) => fetchIndex(definition));
  if (config.market.showFearGreed) tasks.push(fetchFearGreed());
  const settled = await Promise.allSettled(tasks);
  const indices = [];
  let fearGreed = null;
  const warnings = [];
  settled.forEach((item, index) => {
    const isFearGreed = index >= definitions.length;
    if (item.status === "fulfilled") {
      if (isFearGreed) fearGreed = item.value;
      else indices.push(item.value);
    } else {
      warnings.push(`${isFearGreed ? "恐慌贪婪指数" : definitions[index].name}：${item.reason.message}`);
    }
  });
  return {
    indices,
    fearGreed,
    marketDate: indices.map((item) => item.sessionDate).sort().at(-1) || null,
    warnings,
  };
}

module.exports = {
  INDEX_DEFINITIONS,
  fetchFearGreed,
  fetchIndex,
  fetchMarketSnapshot,
  fetchQuote,
  fearGreedLabel,
  mapLimit,
  parseDailyQuote,
  parseFearGreed,
  parseIntradayChart,
};
