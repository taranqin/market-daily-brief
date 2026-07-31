"use strict";

const fs = require("fs");
const path = require("path");
const { cacheDir, ensureAppDirectories } = require("./paths");

const USER_AGENT = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
  "AppleWebKit/537.36 (KHTML, like Gecko)",
  "Chrome/124.0 Safari/537.36 MarketDailyBrief/0.1",
].join(" ");

async function fetchResponse(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(options.timeoutMs || 18000));
  try {
    const response = await fetch(url, {
      redirect: "follow",
      cache: "no-store",
      ...options,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: options.accept || "*/*",
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
    return response;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchText(url, options = {}) {
  return (await fetchResponse(url, options)).text();
}

async function fetchJson(url, options = {}) {
  return (await fetchResponse(url, {
    ...options,
    accept: "application/json,text/plain,*/*",
  })).json();
}

function cacheFile(key) {
  const safe = String(key).replace(/[^a-z0-9._-]+/gi, "_");
  return path.join(cacheDir, `${safe}.json`);
}

function readCache(key) {
  const filePath = cacheFile(key);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function writeCache(key, value) {
  ensureAppDirectories();
  const filePath = cacheFile(key);
  fs.writeFileSync(filePath, `${JSON.stringify({
    cachedAt: new Date().toISOString(),
    value,
  }, null, 2)}\n`, "utf8");
}

async function cached(key, loader, options = {}) {
  const ttlMs = Number(options.ttlMs || 0);
  const maxStaleMs = Number(options.maxStaleMs || 0);
  const existing = readCache(key);
  const ageMs = existing?.cachedAt
    ? Date.now() - new Date(existing.cachedAt).getTime()
    : Number.POSITIVE_INFINITY;
  if (existing && ageMs <= ttlMs) {
    return { value: existing.value, cache: "fresh", cachedAt: existing.cachedAt };
  }
  try {
    const value = await loader();
    writeCache(key, value);
    return { value, cache: "network", cachedAt: new Date().toISOString() };
  } catch (error) {
    if (existing && ageMs <= maxStaleMs) {
      return {
        value: existing.value,
        cache: "stale",
        cachedAt: existing.cachedAt,
        warning: error.message,
      };
    }
    throw error;
  }
}

module.exports = {
  USER_AGENT,
  cached,
  fetchJson,
  fetchResponse,
  fetchText,
};
