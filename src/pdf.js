"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

function findBrowser() {
  const candidates = [
    path.join(process.env.PROGRAMFILES || "C:\\Program Files", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env.PROGRAMFILES || "C:\\Program Files", "Google", "Chrome", "Application", "chrome.exe"),
    path.join(process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)", "Google", "Chrome", "Application", "chrome.exe"),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

function fileUrl(filePath) {
  return `file:///${path.resolve(filePath).replace(/\\/g, "/").replace(/ /g, "%20")}`;
}

function renderPdf(htmlPath, pdfPath) {
  return new Promise((resolve, reject) => {
    const browser = findBrowser();
    if (!browser) {
      reject(new Error("未找到 Microsoft Edge 或 Google Chrome，已保留 HTML 报告但无法生成 PDF。"));
      return;
    }
    const profileDir = path.join(os.tmpdir(), `market-daily-brief-${process.pid}-${Date.now()}`);
    fs.mkdirSync(profileDir, { recursive: true });
    const child = spawn(browser, [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--disable-extensions",
      `--user-data-dir=${profileDir}`,
      "--no-pdf-header-footer",
      "--print-to-pdf-no-header",
      `--print-to-pdf=${path.resolve(pdfPath)}`,
      fileUrl(htmlPath),
    ], { windowsHide: true });
    let stderr = "";
    child.stderr.on("data", (chunk) => { stderr += chunk.toString("utf8"); });
    child.once("error", reject);
    child.once("close", (code) => {
      fs.rmSync(profileDir, { recursive: true, force: true });
      if (code !== 0) {
        reject(new Error(`浏览器导出 PDF 失败（${code}）：${stderr.trim()}`));
        return;
      }
      if (!fs.existsSync(pdfPath) || fs.statSync(pdfPath).size < 1000) {
        reject(new Error("浏览器没有生成有效 PDF。"));
        return;
      }
      resolve({ browser, pdfPath });
    });
  });
}

module.exports = { findBrowser, renderPdf };
