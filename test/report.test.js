"use strict";

const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const test = require("node:test");

process.env.MARKET_DAILY_BRIEF_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "market-daily-brief-test-"));

const { defaultConfig, sanitizeConfig } = require("../src/config");
const { demoSnapshot } = require("../src/demo");
const { clearEmailPassword, loadEmailPassword, saveEmailPassword } = require("../src/security");
const { generateReport } = require("../src/generator");
const {
  parseFearGreed,
  parseIntradayChart,
} = require("../src/market");
const { hasConcreteOutcome, isRelevantUsMacro, parseGoogleNewsRss } = require("../src/macro");
const {
  extractPriceLevels,
  parseJson3Transcript,
  parseYoutubeFeed,
} = require("../src/youtube");

test("default configuration is private and optional sections are empty", () => {
  const config = defaultConfig();
  assert.equal(config.email.enabled, false);
  assert.equal(config.email.username, "");
  assert.deepEqual(config.email.to, []);
  assert.equal(config.portfolio.enabled, false);
  assert.deepEqual(config.portfolio.holdings, []);
  assert.equal(config.youtube.enabled, false);
  assert.deepEqual(config.youtube.channels, []);
});

test("Windows DPAPI protects and restores the email app password", { skip: process.platform !== "win32" }, () => {
  clearEmailPassword();
  saveEmailPassword("unit-test-secret");
  assert.equal(loadEmailPassword(), "unit-test-secret");
  clearEmailPassword();
});

test("configuration sanitizer only accepts valid holdings", () => {
  const config = sanitizeConfig({
    portfolio: {
      enabled: true,
      holdings: [
        { ticker: "aapl", shares: 2, avgCost: 100 },
        { ticker: "../secret", shares: 5, avgCost: 1 },
        { ticker: "MSFT", shares: -1, avgCost: 10 },
      ],
    },
  });
  assert.deepEqual(config.portfolio.holdings, [
    { ticker: "AAPL", shares: 2, avgCost: 100, currency: "USD" },
  ]);
});

test("Yahoo intraday parser uses regular-session points and previous session close", () => {
  const payload = {
    chart: {
      result: [{
        meta: { exchangeTimezoneName: "America/New_York" },
        timestamp: [
          Date.parse("2026-07-29T13:30:00Z") / 1000,
          Date.parse("2026-07-29T20:00:00Z") / 1000,
          Date.parse("2026-07-30T13:30:00Z") / 1000,
          Date.parse("2026-07-30T14:00:00Z") / 1000,
          Date.parse("2026-07-30T20:00:00Z") / 1000,
          Date.parse("2026-07-30T22:00:00Z") / 1000,
        ],
        indicators: { quote: [{ close: [100, 102, 103, 104, 105, 999] }] },
      }],
    },
  };
  const parsed = parseIntradayChart(payload, { id: "test", symbol: "^TEST", name: "Test" });
  assert.equal(parsed.value, 105);
  assert.equal(parsed.previousClose, 102);
  assert.equal(parsed.points.includes(999), false);
  assert.equal(parsed.change, 3);
});

test("CNN parser maps score to a Chinese label", () => {
  const parsed = parseFearGreed({ fear_and_greed: { score: 63, previous_close: 60 } });
  assert.equal(parsed.score, 63);
  assert.equal(parsed.label, "贪婪");
});

test("macro filter rejects foreign central-bank stories and keeps US outcomes", () => {
  assert.equal(isRelevantUsMacro({ category: "inflation", title: "BOJ holds rates as Japan inflation rises" }), false);
  assert.equal(isRelevantUsMacro({ category: "inflation", title: "US CPI comes in below expectations" }), true);
  assert.equal(isRelevantUsMacro({ category: "geopolitics", title: "Iran conflict disrupts oil markets" }), true);
  assert.equal(hasConcreteOutcome({ category: "fed", title: "Investors seek clarity on the Fed strategy" }), false);
  assert.equal(hasConcreteOutcome({ category: "fed", title: "Federal Reserve holds rates unchanged" }), true);
  assert.equal(hasConcreteOutcome({ category: "inflation", title: "US CPI rose 2.4%, below expectations" }), true);
});

test("RSS and YouTube parsers retain source links and video ids", () => {
  const news = parseGoogleNewsRss(`<?xml version="1.0"?><rss><channel><item><title>US CPI below expectations - Reuters</title><link>https://example.com/a</link><pubDate>Thu, 30 Jul 2026 12:30:00 GMT</pubDate><source>Reuters</source></item></channel></rss>`);
  assert.equal(news[0].url, "https://example.com/a");
  const videos = parseYoutubeFeed(`<feed><entry><yt:videoId>abc123</yt:videoId><title>MSFT earnings</title><link rel="alternate" href="https://youtube.com/watch?v=abc123"/><published>2026-07-30T00:00:00Z</published></entry></feed>`, {
    channelId: "UCtest",
    name: "Test Channel",
  });
  assert.equal(videos[0].videoId, "abc123");
  assert.equal(videos[0].channelName, "Test Channel");
});

test("transcript and price extraction stay local to provided text", () => {
  const transcript = parseJson3Transcript({
    events: [
      { tStartMs: 0, segs: [{ utf8: "MSFT support is $360" }] },
      { tStartMs: 3000, segs: [{ utf8: " and resistance is 375 dollars." }] },
    ],
  });
  assert.match(transcript, /MSFT support/);
  assert.deepEqual(extractPriceLevels(transcript), [360, 375]);
});

test("demo report renders market, macro, and YouTube without a portfolio section", async () => {
  const config = defaultConfig();
  config.report.createPdf = false;
  config.report.openAfterGenerate = false;
  const result = await generateReport(config, {
    snapshot: demoSnapshot(),
    open: false,
    sendEmail: false,
  });
  const html = fs.readFileSync(result.htmlPath, "utf8");
  assert.match(html, /市场概览/);
  assert.match(html, /重要新闻/);
  assert.match(html, /YouTube 频道观察/);
  assert.doesNotMatch(html, /<h2>我的持仓<\/h2>/);
  assert.doesNotMatch(html, /策略买入|迁移策略|实盘交易记录/);
});
