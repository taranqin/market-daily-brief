"use strict";

const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { spawn } = require("child_process");
const { loadConfig, publicConfig, saveConfig } = require("./config");
const { generateReport } = require("./generator");
const { sendEmail } = require("./email");
const { loadEmailPassword } = require("./security");
const { projectRoot, reportsDir } = require("./paths");

const PUBLIC_DIR = path.join(projectRoot, "public");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("请求内容过大。"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {});
      } catch {
        reject(new Error("请求不是有效 JSON。"));
      }
    });
    req.on("error", reject);
  });
}

function openUrl(url) {
  const child = spawn("explorer.exe", [url], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  child.unref();
}

function serveStatic(reqPath, res) {
  const relative = reqPath === "/" ? "settings.html" : reqPath.replace(/^\/+/, "");
  const filePath = path.resolve(PUBLIC_DIR, relative);
  if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`) || !fs.existsSync(filePath)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  const body = fs.readFileSync(filePath);
  res.writeHead(200, {
    "Content-Type": MIME[path.extname(filePath)] || "application/octet-stream",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
    "Content-Security-Policy": [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
    ].join("; "),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  res.end(body);
}

function startSettingsServer() {
  const token = crypto.randomBytes(24).toString("base64url");
  let origin = null;
  let closing = false;
  const server = http.createServer(async (req, res) => {
    const requestUrl = new URL(req.url, origin || "http://127.0.0.1");
    if (!requestUrl.pathname.startsWith("/api/")) {
      serveStatic(requestUrl.pathname, res);
      return;
    }
    const supplied = req.headers["x-local-token"];
    const requestOrigin = req.headers.origin;
    if (supplied !== token || (requestOrigin && requestOrigin !== origin)) {
      json(res, 403, { ok: false, error: "本地会话验证失败，请重新打开设置入口。" });
      return;
    }
    try {
      if (req.method === "GET" && requestUrl.pathname === "/api/config") {
        json(res, 200, { ok: true, config: publicConfig() });
        return;
      }
      if (req.method === "POST" && requestUrl.pathname === "/api/config") {
        const body = await readBody(req);
        const config = saveConfig(body.config);
        json(res, 200, { ok: true, config: publicConfig(config) });
        return;
      }
      if (req.method === "POST" && requestUrl.pathname === "/api/generate") {
        const result = await generateReport(loadConfig(), {
          open: false,
          sendEmail: false,
        });
        openUrl(result.htmlPath);
        json(res, 200, {
          ok: true,
          htmlPath: result.htmlPath,
          pdfPath: result.pdfPath,
          warnings: result.warnings,
        });
        return;
      }
      if (req.method === "POST" && requestUrl.pathname === "/api/test-email") {
        const config = loadConfig();
        const password = loadEmailPassword();
        const result = await sendEmail(config.email, password, {
          subject: `${config.email.subjectPrefix || "每日市场简报"} · 测试邮件`,
          html: "<!doctype html><html lang=\"zh-CN\"><body style=\"font-family:Segoe UI,Microsoft YaHei,sans-serif;color:#1a2430\"><h2>邮件连接成功</h2><p>Market Daily Brief 已经可以使用这组 SMTP 设置发送日报。</p></body></html>",
        });
        json(res, 200, { ok: true, result });
        return;
      }
      if (req.method === "POST" && requestUrl.pathname === "/api/open-reports") {
        fs.mkdirSync(reportsDir, { recursive: true });
        openUrl(reportsDir);
        json(res, 200, { ok: true });
        return;
      }
      if (req.method === "POST" && requestUrl.pathname === "/api/shutdown") {
        closing = true;
        json(res, 200, { ok: true });
        setTimeout(() => server.close(), 150);
        return;
      }
      json(res, 404, { ok: false, error: "Unknown API" });
    } catch (error) {
      json(res, 500, { ok: false, error: error.message });
    }
  });

  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    origin = `http://127.0.0.1:${address.port}`;
    const url = `${origin}/?token=${encodeURIComponent(token)}`;
    console.log(`设置页面已打开：${url}`);
    if (process.env.MARKET_DAILY_BRIEF_NO_OPEN !== "1") openUrl(url);
  });
  server.on("close", () => {
    if (closing) process.exit(0);
  });
  return server;
}

module.exports = { startSettingsServer };
