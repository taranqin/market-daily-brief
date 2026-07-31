"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { ensureAppDirectories, secretsDir } = require("./paths");

const EMAIL_SECRET_PATH = path.join(secretsDir, "email-password.dpapi");

function runPowerShell(script, input = "") {
  if (process.platform !== "win32") {
    throw new Error("安全密码存储目前仅支持 Windows。");
  }
  const command = `Add-Type -AssemblyName System.Security; ${script}`;
  const result = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", command],
    {
      encoding: "utf8",
      input,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    }
  );
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || "Windows DPAPI 调用失败").trim());
  }
  return String(result.stdout || "").trim();
}

function protectText(value) {
  const script = [
    "$plain = [Console]::In.ReadToEnd()",
    "$bytes = [Text.Encoding]::UTF8.GetBytes($plain)",
    "$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser",
    "$sealed = [Security.Cryptography.ProtectedData]::Protect($bytes, $null, $scope)",
    "[Convert]::ToBase64String($sealed)",
  ].join("; ");
  return runPowerShell(script, String(value || ""));
}

function unprotectText(value) {
  const script = [
    "$sealedText = [Console]::In.ReadToEnd()",
    "$sealed = [Convert]::FromBase64String($sealedText)",
    "$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser",
    "$bytes = [Security.Cryptography.ProtectedData]::Unprotect($sealed, $null, $scope)",
    "[Text.Encoding]::UTF8.GetString($bytes)",
  ].join("; ");
  return runPowerShell(script, String(value || ""));
}

function saveEmailPassword(password) {
  ensureAppDirectories();
  const text = String(password || "");
  if (!text) {
    clearEmailPassword();
    return;
  }
  fs.writeFileSync(EMAIL_SECRET_PATH, `${protectText(text)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
}

function loadEmailPassword() {
  if (!fs.existsSync(EMAIL_SECRET_PATH)) return "";
  const sealed = fs.readFileSync(EMAIL_SECRET_PATH, "utf8").trim();
  return sealed ? unprotectText(sealed) : "";
}

function hasEmailPassword() {
  return fs.existsSync(EMAIL_SECRET_PATH) && fs.statSync(EMAIL_SECRET_PATH).size > 10;
}

function clearEmailPassword() {
  if (fs.existsSync(EMAIL_SECRET_PATH)) fs.rmSync(EMAIL_SECRET_PATH, { force: true });
}

module.exports = {
  clearEmailPassword,
  hasEmailPassword,
  loadEmailPassword,
  saveEmailPassword,
};
