"use strict";

const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { fetchMarketSnapshot } = require("./market");
const { fetchMacroNews } = require("./macro");
const { buildYoutubeDigest } = require("./youtube");
const { buildPortfolioSnapshot } = require("./portfolio");
const { buildReportHtml } = require("./report");
const { renderPdf } = require("./pdf");
const { sendEmail } = require("./email");
const { loadEmailPassword } = require("./security");
const { ensureAppDirectories, reportsDir } = require("./paths");

function dateStamp(value, timeZone) {
  const date = value ? new Date(value) : new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${map.year}${map.month}${map.day}_${map.hour}${map.minute}`;
}

function openFile(filePath) {
  if (process.platform === "win32") {
    const child = spawn("explorer.exe", [path.resolve(filePath)], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.unref();
  }
}

async function settledValue(promise, fallback, label, warnings) {
  try {
    return await promise;
  } catch (error) {
    warnings.push(`${label}：${error.message}`);
    return fallback;
  }
}

async function gatherSnapshot(config) {
  const generatedAt = new Date().toISOString();
  const warnings = [];
  const [market, macro, youtube, portfolio] = await Promise.all([
    settledValue(fetchMarketSnapshot(config), {
      indices: [], fearGreed: null, marketDate: null, warnings: [],
    }, "市场行情", warnings),
    config.market.showMacroNews
      ? settledValue(fetchMacroNews(), { items: [] }, "重要新闻", warnings)
      : Promise.resolve({ items: [] }),
    settledValue(buildYoutubeDigest(config), { items: [], warnings: [] }, "YouTube", warnings),
    settledValue(buildPortfolioSnapshot(config), {
      available: false, rows: [], warnings: [],
    }, "持仓行情", warnings),
  ]);
  warnings.push(...(market.warnings || []), ...(youtube.warnings || []), ...(portfolio.warnings || []));
  return { generatedAt, market, macro, youtube, portfolio, warnings };
}

async function generateReport(config, options = {}) {
  ensureAppDirectories();
  const snapshot = options.snapshot || await gatherSnapshot(config);
  const stamp = dateStamp(snapshot.generatedAt, config.timeZone);
  const base = `market_daily_brief_${stamp}`;
  const htmlPath = path.join(reportsDir, `${base}.html`);
  const jsonPath = path.join(reportsDir, `${base}.json`);
  const pdfPath = path.join(reportsDir, `${base}.pdf`);
  const html = buildReportHtml(snapshot, config);
  fs.writeFileSync(htmlPath, html, "utf8");
  fs.writeFileSync(jsonPath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");

  let pdf = null;
  let pdfWarning = null;
  if (config.report.createPdf !== false) {
    try {
      await renderPdf(htmlPath, pdfPath);
      pdf = pdfPath;
    } catch (error) {
      pdfWarning = error.message;
      snapshot.warnings.push(`PDF：${error.message}`);
    }
  }

  let email = null;
  if (options.sendEmail === true || (options.sendEmail !== false && config.email.enabled)) {
    const password = loadEmailPassword();
    email = await sendEmail(config.email, password, {
      subject: `${config.email.subjectPrefix || config.report.title} ${snapshot.market.marketDate || stamp.slice(0, 8)}`,
      html,
      attachments: config.email.attachPdf && pdf
        ? [{ path: pdf, contentType: "application/pdf" }]
        : [],
    });
  }
  if (options.open !== false && config.report.openAfterGenerate !== false) openFile(htmlPath);
  return {
    generatedAt: snapshot.generatedAt,
    htmlPath,
    jsonPath,
    pdfPath: pdf,
    pdfWarning,
    email,
    warnings: snapshot.warnings,
    snapshot,
  };
}

module.exports = {
  dateStamp,
  gatherSnapshot,
  generateReport,
  openFile,
};
