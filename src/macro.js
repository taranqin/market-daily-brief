"use strict";

const { cached, fetchText } = require("./net");

const GOOGLE_NEWS_QUERY = [
  '"Federal Reserve"',
  "FOMC",
  "CPI",
  "inflation",
  "unemployment",
  '"jobs report"',
  "tariff",
  "Iran",
].join(" OR ");

function decodeXml(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

function tag(block, name) {
  const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "i"));
  return match ? decodeXml(match[1]).trim() : "";
}

function parseGoogleNewsRss(xml) {
  return [...String(xml || "").matchAll(/<item>([\s\S]*?)<\/item>/gi)]
    .map((match) => {
      const block = match[1];
      const publishedAt = tag(block, "pubDate");
      const sourceMatch = block.match(/<source(?:\s[^>]*)?>([\s\S]*?)<\/source>/i);
      return {
        title: tag(block, "title").replace(/\s+-\s+[^-]+$/, "").trim(),
        url: tag(block, "link"),
        publishedAt: publishedAt ? new Date(publishedAt).toISOString() : null,
        source: sourceMatch ? decodeXml(sourceMatch[1]).trim() : "Google News",
      };
    })
    .filter((item) => item.title && item.url);
}

function classifyMacro(title) {
  const text = String(title || "");
  if (/\b(?:fed|federal reserve|fomc|powell)\b/i.test(text)) return "fed";
  if (/\b(?:cpi|pce|inflation|consumer prices?)\b/i.test(text)) return "inflation";
  if (/\b(?:unemployment|nonfarm|payroll|jobs report|jobless claims|labor market)\b/i.test(text)) return "jobs";
  if (/\b(?:tariff|trade war|trade deal|export control|sanction)\b/i.test(text)) return "trade";
  if (/\b(?:iran|israel|hormuz|middle east)\b/i.test(text)) return "geopolitics";
  return null;
}

function impactSummary(title, category) {
  const text = String(title || "");
  if (category === "fed") {
    if (/\b(?:raise|raises|raised|hike|hikes|hiked)\b/i.test(text)) {
      return "美联储加息相关更新，通常压制估值并收紧金融条件。";
    }
    if (/\b(?:cut|cuts|lower|lowers|lowered)\b/i.test(text)) {
      return "美联储降息相关更新，通常有利于流动性和风险资产估值。";
    }
    if (/\b(?:hold|holds|held|keep|keeps|unchanged|pause)\b/i.test(text)) {
      return "美联储维持利率相关更新，市场影响取决于措辞和后续路径。";
    }
    return "美联储政策线索更新，需关注利率路径与金融条件。";
  }
  if (category === "inflation") {
    if (/\b(?:below|lower than|cool|cools|cooled|eases|slows)\b/i.test(text)) {
      return "通胀数据偏温和，通常有利于降息预期和成长股估值。";
    }
    if (/\b(?:above|higher than|hot|hotter|accelerates|rises)\b/i.test(text)) {
      return "通胀数据偏热，可能推迟降息并抬升利率压力。";
    }
    return "通胀数据出现重要更新，需结合预期差判断市场方向。";
  }
  if (category === "jobs") {
    if (/\b(?:weaker|miss|slows|rises|higher)\b/i.test(text) && /unemployment|jobless/i.test(text)) {
      return "就业市场偏弱，利好降息预期，但也可能增加增长担忧。";
    }
    if (/\b(?:strong|beats|lower|falls)\b/i.test(text)) {
      return "就业数据偏强，支持经济韧性，但可能降低短期降息概率。";
    }
    return "美国就业数据更新，重点关注失业率、非农与预期差。";
  }
  if (category === "trade") {
    return "贸易与关税政策出现更新，重点关注供应链、成本和行业分化。";
  }
  return "中东局势出现更新，重点关注能源价格、航运与整体风险偏好。";
}

function importanceScore(item) {
  const text = String(item.title || "");
  let score = 1;
  if (/\b(?:decision|raises?|hikes?|cuts?|holds?|unchanged)\b/i.test(text)) score += 4;
  if (/\b(?:actual|unexpected|surprise|beats?|misses?|above|below)\b/i.test(text)) score += 3;
  if (/\b(?:cpi|unemployment|nonfarm|fomc|tariff|iran)\b/i.test(text)) score += 2;
  const ageHours = item.publishedAt
    ? (Date.now() - new Date(item.publishedAt).getTime()) / 3_600_000
    : 100;
  if (ageHours <= 24) score += 2;
  return score;
}

function isRelevantUsMacro(item) {
  const text = String(item?.title || "");
  const category = item?.category;
  if (/\b(?:BOJ|Bank of Japan|ECB|European Central Bank|Bank of England|RBA|Reserve Bank of Australia)\b/i.test(text)) {
    return false;
  }
  if (category === "fed") return /\b(?:Fed|Federal Reserve|FOMC|Powell)\b/i.test(text);
  if (category === "inflation") {
    return /\b(?:U\.?S\.?|United States|American|CPI|PCE)\b/i.test(text)
      && !/\b(?:UK|Eurozone|Japan|Australia|Canada|India|China)\b/i.test(text);
  }
  if (category === "jobs") {
    return /\b(?:U\.?S\.?|United States|American|nonfarm|payroll|jobless claims)\b/i.test(text);
  }
  return category === "trade" || category === "geopolitics";
}

function hasConcreteOutcome(item) {
  const text = String(item?.title || "");
  if (item?.category === "fed") {
    return /\b(?:raises?|raised|hikes?|hiked|cuts?|cut|holds?|held|keeps?|kept|unchanged|votes?|decision)\b[^.]{0,45}\b(?:rates?|rate|policy)\b|\b(?:rates?|rate)\b[^.]{0,35}\b(?:unchanged|higher|lower)\b/i.test(text);
  }
  if (item?.category === "inflation" || item?.category === "jobs") {
    return /\d+(?:\.\d+)?%|\b(?:above|below|beats?|misses?|rose|rises|fell|falls|added|lost|slowed|accelerated)\b/i.test(text);
  }
  if (item?.category === "trade") {
    return /\b(?:announces?|announced|imposes?|imposed|raises?|raised|cuts?|cut|blocks?|blocked|rules?|ruled|deal|agreement|accord)\b/i.test(text);
  }
  return item?.category === "geopolitics";
}

async function fetchMacroNews() {
  const encoded = encodeURIComponent(`${GOOGLE_NEWS_QUERY} when:2d`);
  const url = `https://news.google.com/rss/search?q=${encoded}&hl=en-US&gl=US&ceid=US:en`;
  const result = await cached(
    "macro_news",
    async () => parseGoogleNewsRss(await fetchText(url, { accept: "application/rss+xml,text/xml,*/*" })),
    { ttlMs: 30 * 60 * 1000, maxStaleMs: 3 * 24 * 60 * 60 * 1000 }
  );
  const seen = new Set();
  const seenCategories = new Set();
  const items = result.value
    .map((item) => ({ ...item, category: classifyMacro(item.title) }))
    .filter((item) => item.category && isRelevantUsMacro(item) && hasConcreteOutcome(item))
    .sort((a, b) => importanceScore(b) - importanceScore(a))
    .filter((item) => {
      const key = item.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (seen.has(key) || seenCategories.has(item.category)) return false;
      seen.add(key);
      seenCategories.add(item.category);
      return true;
    })
    .slice(0, 4)
    .map((item) => ({
      ...item,
      summary: impactSummary(item.title, item.category),
    }));
  return {
    items,
    cache: result.cache,
    cacheWarning: result.warning || null,
    source: "Google News RSS",
  };
}

module.exports = {
  classifyMacro,
  fetchMacroNews,
  hasConcreteOutcome,
  impactSummary,
  isRelevantUsMacro,
  parseGoogleNewsRss,
};
