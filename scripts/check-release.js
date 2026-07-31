"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const ignored = new Set([".git", "node_modules", "reports", "cache", "runtime", ".local"]);
const forbiddenNames = [
  /^email\.local\.json$/i,
  /^portfolio.*\.(?:json|csv)$/i,
  /^trade.*\.(?:json|csv)$/i,
  /\.dpapi$/i,
  /\.pem$/i,
  /\.key$/i,
];
const forbiddenText = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i,
  /\bapi[_-]?key\s*[:=]\s*["'][A-Za-z0-9_-]{16,}["']/i,
  /\bsmtp(?:Pass|Password)\s*[:=]\s*["'][^"']{6,}["']/i,
  /portfolio_account_snapshot/i,
  /trade_experiment_log/i,
];
const textExtensions = new Set([
  ".js", ".json", ".md", ".html", ".css", ".ps1", ".cmd", ".yml", ".yaml", ".txt",
]);

function walk(dir) {
  const output = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const filePath = path.join(dir, entry.name);
    if (entry.isDirectory()) output.push(...walk(filePath));
    else output.push(filePath);
  }
  return output;
}

const errors = [];
for (const filePath of walk(root)) {
  const relative = path.relative(root, filePath).replace(/\\/g, "/");
  if (forbiddenNames.some((pattern) => pattern.test(path.basename(filePath)))) {
    errors.push(`禁止发布的文件名：${relative}`);
  }
  if (relative !== "scripts/check-release.js" && textExtensions.has(path.extname(filePath).toLowerCase())) {
    const text = fs.readFileSync(filePath, "utf8");
    for (const pattern of forbiddenText) {
      if (pattern.test(text)) errors.push(`疑似个人或策略内容：${relative} (${pattern})`);
    }
  }
}

const required = [
  "生成日报.cmd",
  "设置日报.cmd",
  "bootstrap.ps1",
  "src/cli.js",
  "public/settings.html",
  "README.md",
  "LICENSE",
];
for (const name of required) {
  if (!fs.existsSync(path.join(root, name))) errors.push(`缺少发布文件：${name}`);
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`Release check OK: ${walk(root).length} files, no known private data or secrets.`);
