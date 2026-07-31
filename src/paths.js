"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

const projectRoot = path.resolve(__dirname, "..");
const appHome = path.resolve(
  process.env.MARKET_DAILY_BRIEF_HOME
    || path.join(process.env.LOCALAPPDATA || os.homedir(), "MarketDailyBrief")
);
const configPath = path.join(appHome, "config.json");
const secretsDir = path.join(appHome, "secrets");
const cacheDir = path.join(appHome, "cache");
const reportsDir = path.join(appHome, "reports");
const toolsDir = path.join(appHome, "tools");

function ensureAppDirectories() {
  [appHome, secretsDir, cacheDir, reportsDir, toolsDir].forEach((dir) => {
    fs.mkdirSync(dir, { recursive: true });
  });
}

module.exports = {
  appHome,
  cacheDir,
  configPath,
  ensureAppDirectories,
  projectRoot,
  reportsDir,
  secretsDir,
  toolsDir,
};
