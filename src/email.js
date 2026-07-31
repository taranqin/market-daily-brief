"use strict";

const fs = require("fs");
const path = require("path");
const net = require("net");
const tls = require("tls");

function normalizeList(value) {
  if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean);
  return String(value || "").split(/[;,]/).map((item) => item.trim()).filter(Boolean);
}

function addressOnly(address) {
  const match = String(address || "").match(/<([^>]+)>/);
  return (match ? match[1] : String(address || "")).trim();
}

function encodeHeader(value) {
  const text = String(value || "");
  return /^[\x20-\x7e]*$/.test(text)
    ? text
    : `=?UTF-8?B?${Buffer.from(text, "utf8").toString("base64")}?=`;
}

function foldBase64(value) {
  return Buffer.from(String(value || ""), "utf8")
    .toString("base64")
    .replace(/.{1,76}/g, "$&\r\n")
    .trim();
}

function attachmentPart(filePath, contentType) {
  const filename = path.basename(filePath);
  const encodedName = encodeURIComponent(filename);
  const content = fs.readFileSync(filePath)
    .toString("base64")
    .replace(/.{1,76}/g, "$&\r\n")
    .trim();
  return [
    `Content-Type: ${contentType}; name="${encodeHeader(filename)}"`,
    "Content-Transfer-Encoding: base64",
    `Content-Disposition: attachment; filename*=UTF-8''${encodedName}`,
    "",
    content,
  ].join("\r\n");
}

function htmlToText(html) {
  return String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<\/(?:p|div|h1|h2|h3|li|tr|section)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildMessage(config, options) {
  const to = normalizeList(config.to);
  const alternative = `brief-alt-${Date.now().toString(36)}`;
  const mixed = `brief-mixed-${Date.now().toString(36)}`;
  const subject = options.subject || config.subjectPrefix || "每日市场简报";
  const text = options.text || htmlToText(options.html);
  const headers = [
    `From: ${config.from || config.username}`,
    `To: ${to.join(", ")}`,
    `Subject: ${encodeHeader(subject)}`,
    "MIME-Version: 1.0",
  ];
  const alternativeBody = [
    `Content-Type: multipart/alternative; boundary="${alternative}"`,
    "",
    `--${alternative}`,
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    foldBase64(text),
    "",
    `--${alternative}`,
    "Content-Type: text/html; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    foldBase64(options.html),
    "",
    `--${alternative}--`,
  ].join("\r\n");
  const attachments = (options.attachments || []).filter((item) => fs.existsSync(item.path));
  if (!attachments.length) {
    return [...headers, alternativeBody].join("\r\n");
  }
  return [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${mixed}"`,
    "",
    `--${mixed}`,
    alternativeBody,
    ...attachments.map((item) => [
      "",
      `--${mixed}`,
      attachmentPart(item.path, item.contentType || "application/octet-stream"),
    ].join("\r\n")),
    "",
    `--${mixed}--`,
    "",
  ].join("\r\n");
}

function smtpClient(config) {
  let socket = null;
  let buffer = "";
  const host = config.smtpHost;
  const port = Number(config.smtpPort || (config.secure ? 465 : 587));
  const timeoutMs = 30_000;

  function attachSocket(nextSocket) {
    socket = nextSocket;
    buffer = "";
    socket.setTimeout(timeoutMs, () => socket.destroy(new Error("SMTP 超时")));
    socket.on("data", (chunk) => { buffer += chunk.toString("utf8"); });
  }

  function connect() {
    return new Promise((resolve, reject) => {
      const onConnect = () => resolve();
      const next = config.secure
        ? tls.connect({ host, port, servername: host, rejectUnauthorized: true }, onConnect)
        : net.connect({ host, port }, onConnect);
      attachSocket(next);
      next.once("error", reject);
    });
  }

  function waitResponse() {
    return new Promise((resolve, reject) => {
      const started = Date.now();
      const check = () => {
        const lines = buffer.split(/\r?\n/).filter(Boolean);
        if (lines.length && /^\d{3} /.test(lines.at(-1))) {
          const response = lines.join("\n");
          buffer = "";
          resolve(response);
          return;
        }
        if (Date.now() - started > timeoutMs) {
          reject(new Error(`SMTP 响应超时：${buffer.slice(-400)}`));
          return;
        }
        setTimeout(check, 25);
      };
      check();
    });
  }

  async function command(line, expected = /^(?:2|3)/) {
    socket.write(`${line}\r\n`);
    const response = await waitResponse();
    if (expected && !expected.test(response)) {
      throw new Error(`SMTP 命令失败：${line}\n${response}`);
    }
    return response;
  }

  async function upgradeTls() {
    if (config.secure) return;
    await command("STARTTLS", /^220/);
    const upgraded = tls.connect({ socket, servername: host, rejectUnauthorized: true });
    attachSocket(upgraded);
    await new Promise((resolve, reject) => {
      upgraded.once("secureConnect", resolve);
      upgraded.once("error", reject);
    });
  }

  async function authenticate() {
    const username = String(config.username || "");
    const password = String(config.password || "");
    if (!username || !password) throw new Error("邮箱用户名或应用密码为空。");
    const plain = Buffer.from(`\u0000${username}\u0000${password}`, "utf8").toString("base64");
    try {
      await command(`AUTH PLAIN ${plain}`, /^235/);
    } catch {
      await command("AUTH LOGIN", /^334/);
      await command(Buffer.from(username).toString("base64"), /^334/);
      await command(Buffer.from(password).toString("base64"), /^235/);
    }
  }

  async function send(message, envelope) {
    try {
      await connect();
      await waitResponse();
      await command("EHLO market-daily-brief.local");
      if (!config.secure) {
        await upgradeTls();
        await command("EHLO market-daily-brief.local");
      }
      await authenticate();
      await command(`MAIL FROM:<${envelope.from}>`);
      for (const recipient of envelope.to) await command(`RCPT TO:<${recipient}>`);
      await command("DATA", /^354/);
      socket.write(`${message.replace(/^\./gm, "..")}\r\n.\r\n`);
      const response = await waitResponse();
      if (!/^250/.test(response)) throw new Error(`SMTP DATA 失败：${response}`);
      await command("QUIT", /^(?:221|2)/).catch(() => {});
    } finally {
      if (socket && !socket.destroyed) socket.end();
    }
  }

  return { send };
}

async function sendEmail(config, password, options) {
  const to = normalizeList(config.to).map(addressOnly);
  const from = addressOnly(config.from || config.username);
  if (!config.smtpHost || !config.smtpPort || !config.username || !password || !to.length) {
    throw new Error("邮件配置不完整，请填写发件邮箱、收件人和应用密码。");
  }
  const message = buildMessage(config, options);
  await smtpClient({ ...config, password }).send(message, { from, to });
  return { sent: true, from, to };
}

module.exports = {
  buildMessage,
  sendEmail,
  smtpClient,
};
