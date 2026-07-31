"use strict";

const { fetchQuote, mapLimit } = require("./market");

async function buildPortfolioSnapshot(config) {
  if (!config.portfolio.enabled || !config.portfolio.holdings.length) {
    return { available: false, rows: [], warnings: [] };
  }
  const results = await mapLimit(config.portfolio.holdings, 4, async (holding) => {
    try {
      const quote = await fetchQuote(holding.ticker);
      const marketValue = holding.shares * quote.price;
      const costValue = Number.isFinite(holding.avgCost)
        ? holding.shares * holding.avgCost
        : null;
      const unrealizedPnl = costValue === null ? null : marketValue - costValue;
      const dayPnl = quote.change === null ? null : holding.shares * quote.change;
      return {
        ok: true,
        ...holding,
        ...quote,
        marketValue,
        costValue,
        unrealizedPnl,
        unrealizedPnlPct: unrealizedPnl === null || !costValue ? null : unrealizedPnl / costValue,
        dayPnl,
      };
    } catch (error) {
      return { ok: false, ...holding, error: error.message };
    }
  });
  const rows = results.filter((row) => row.ok);
  const warnings = results
    .filter((row) => !row.ok)
    .map((row) => `${row.ticker}：${row.error}`);
  const sum = (key) => rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);
  const costValue = sum("costValue");
  const marketValue = sum("marketValue");
  return {
    available: rows.length > 0,
    rows,
    totals: {
      marketValue,
      costValue,
      dayPnl: sum("dayPnl"),
      unrealizedPnl: marketValue - costValue,
      unrealizedPnlPct: costValue ? (marketValue - costValue) / costValue : null,
    },
    warnings,
  };
}

module.exports = { buildPortfolioSnapshot };
