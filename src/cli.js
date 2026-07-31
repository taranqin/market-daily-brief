#!/usr/bin/env node
"use strict";

const fs = require("fs");
const { loadConfig } = require("./config");
const { generateReport } = require("./generator");
const { startSettingsServer } = require("./settings-server");
const { demoSnapshot } = require("./demo");

async function main() {
  const command = process.argv[2] || "generate";
  const args = new Set(process.argv.slice(3));
  if (command === "settings") {
    startSettingsServer();
    return;
  }
  if (command === "generate" || command === "demo") {
    const config = loadConfig();
    const result = await generateReport(config, {
      snapshot: command === "demo" ? demoSnapshot() : null,
      open: !args.has("--no-open"),
      sendEmail: command === "demo" ? false : !args.has("--no-email"),
    });
    console.log("");
    console.log("日报已生成");
    console.log(`HTML: ${result.htmlPath}`);
    console.log(`PDF:  ${result.pdfPath || `未生成（${result.pdfWarning || "已关闭"}）`}`);
    if (result.email?.sent) console.log(`邮件: 已发送至 ${result.email.to.join(", ")}`);
    if (result.warnings.length) {
      console.log("");
      console.log("注意：");
      result.warnings.forEach((warning) => console.log(`- ${warning}`));
    }
    return;
  }
  if (command === "paths") {
    const { appHome, configPath, reportsDir } = require("./paths");
    console.log(JSON.stringify({ appHome, configPath, reportsDir }, null, 2));
    return;
  }
  if (command === "help" || args.has("--help")) {
    console.log("用法：node src/cli.js [generate|settings|demo|paths]");
    return;
  }
  throw new Error(`未知命令：${command}`);
}

process.on("unhandledRejection", (error) => {
  console.error(error?.stack || error);
  process.exitCode = 1;
});

main().catch((error) => {
  console.error("");
  console.error(`运行失败：${error.message}`);
  if (process.env.DEBUG) console.error(error.stack);
  process.exit(1);
});
