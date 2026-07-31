"use strict";

function curve(start, count, drift, amplitude) {
  return Array.from({ length: count }, (_, index) => (
    start + drift * index + Math.sin(index / 5) * amplitude + Math.sin(index / 13) * amplitude * 0.45
  ));
}

function demoSnapshot() {
  return {
    generatedAt: "2026-07-31T08:30:00.000Z",
    market: {
      marketDate: "2026-07-30",
      warnings: [],
      indices: [
        {
          id: "nasdaq",
          symbol: "^IXIC",
          name: "纳斯达克综合指数",
          value: 23546.18,
          previousClose: 23342.15,
          change: 204.03,
          changePct: 0.00874,
          sessionDate: "2026-07-30",
          asOf: "2026-07-30T20:00:00.000Z",
          points: curve(23340, 79, 2.35, 38),
          pointCount: 79,
          source: "Yahoo Finance",
          cache: "fixture",
        },
        {
          id: "sp500",
          symbol: "^GSPC",
          name: "标普 500",
          value: 7048.22,
          previousClose: 7015.10,
          change: 33.12,
          changePct: 0.00472,
          sessionDate: "2026-07-30",
          asOf: "2026-07-30T20:00:00.000Z",
          points: curve(7012, 79, 0.42, 9),
          pointCount: 79,
          source: "Yahoo Finance",
          cache: "fixture",
        },
      ],
      fearGreed: {
        score: 63,
        label: "贪婪",
        previousClose: 60,
        asOf: "2026-07-30T20:00:00.000Z",
        source: "CNN",
        cache: "fixture",
      },
    },
    macro: {
      source: "Google News RSS",
      cache: "fixture",
      items: [
        {
          category: "fed",
          title: "Federal Reserve keeps rates unchanged as officials assess inflation",
          summary: "美联储维持利率相关更新，市场影响取决于措辞和后续路径。",
          url: "https://www.federalreserve.gov/",
          source: "Federal Reserve",
          publishedAt: "2026-07-30T18:00:00.000Z",
        },
        {
          category: "inflation",
          title: "US inflation reading comes in below economists' expectations",
          summary: "通胀数据偏温和，通常有利于降息预期和成长股估值。",
          url: "https://www.bls.gov/cpi/",
          source: "BLS",
          publishedAt: "2026-07-30T12:30:00.000Z",
        },
      ],
    },
    youtube: {
      warnings: [],
      items: [
        {
          channelName: "示例频道",
          title: "科技股财报与估值：哪些信号真正重要",
          url: "https://www.youtube.com/",
          publishedAt: "2026-07-30T23:00:00.000Z",
          analysis: {
            summary: "视频认为大型科技公司的盈利质量仍然重要，但买入需要同时考虑估值、增长兑现和价格位置，不能只依赖叙事。",
            tickers: [
              {
                ticker: "MSFT",
                view: "云业务增长仍稳健，作者更关注利润率和资本开支能否形成匹配回报。",
                levels: [],
              },
              {
                ticker: "NVDA",
                view: "需求趋势依然强，但估值对盈利预期变化更敏感，需要结合后续指引复核。",
                levels: [],
              },
            ],
            warning: "这是用于视觉检查的示例内容。",
          },
        },
      ],
    },
    portfolio: { available: false, rows: [], warnings: [] },
    warnings: [],
  };
}

module.exports = { demoSnapshot };
