"use strict";

const fs = require("fs");
const {
  configPath,
  ensureAppDirectories,
} = require("./paths");
const {
  clearEmailPassword,
  hasEmailPassword,
  saveEmailPassword,
} = require("./security");

const PRESET_CHANNELS = [
  {
    id: "rhino-global-finance",
    name: "视野环球财经",
    url: "https://www.youtube.com/channel/UCFQsi7WaF5X41tcuOryDk8w",
  },
  {
    id: "shepherd-capital-markets",
    name: "Shepherd Capital Markets",
    url: "https://www.youtube.com/channel/UCkvZ2usiWOy1sfYmNfY9Pdw",
  },
  {
    id: "the-investor-channel",
    name: "The Investor Channel",
    url: "https://www.youtube.com/channel/UC7r4-nZ4icT8SIcnisXFSHQ",
  },
];

function systemTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Shanghai";
  } catch {
    return "Asia/Shanghai";
  }
}

function defaultConfig() {
  return {
    schemaVersion: 1,
    locale: "zh-CN",
    timeZone: systemTimeZone(),
    report: {
      title: "每日市场简报",
      openAfterGenerate: true,
      createPdf: true,
    },
    market: {
      showNasdaq: true,
      showSp500: true,
      showFearGreed: true,
      showMacroNews: true,
    },
    youtube: {
      enabled: false,
      maxVideosPerChannel: 1,
      channels: [],
      analysis: {
        mode: "basic",
        ollamaUrl: "http://127.0.0.1:11434/api/generate",
        ollamaModel: "qwen2.5:7b",
      },
    },
    portfolio: {
      enabled: false,
      holdings: [],
    },
    email: {
      enabled: false,
      provider: "gmail",
      smtpHost: "smtp.gmail.com",
      smtpPort: 465,
      secure: true,
      username: "",
      from: "",
      to: [],
      subjectPrefix: "每日市场简报",
      attachPdf: true,
    },
  };
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function mergeKnown(base, incoming) {
  if (!isPlainObject(incoming)) return structuredClone(base);
  const output = structuredClone(base);
  for (const [key, value] of Object.entries(incoming)) {
    if (!(key in base)) continue;
    if (isPlainObject(base[key]) && isPlainObject(value)) {
      output[key] = mergeKnown(base[key], value);
    } else {
      output[key] = value;
    }
  }
  return output;
}

function normalizeChannel(channel, index) {
  const url = String(channel?.url || "").trim();
  if (!url) return null;
  return {
    id: String(channel?.id || `channel-${index + 1}`).trim(),
    name: String(channel?.name || `频道 ${index + 1}`).trim(),
    url,
    enabled: channel?.enabled !== false,
  };
}

function normalizeHolding(holding) {
  const ticker = String(holding?.ticker || "").trim().toUpperCase();
  const shares = Number(holding?.shares);
  const avgCost = Number(holding?.avgCost);
  if (!/^[A-Z0-9.^=-]{1,15}$/.test(ticker) || !Number.isFinite(shares) || shares <= 0) {
    return null;
  }
  return {
    ticker,
    shares,
    avgCost: Number.isFinite(avgCost) && avgCost >= 0 ? avgCost : null,
    currency: "USD",
  };
}

function sanitizeConfig(value) {
  const merged = mergeKnown(defaultConfig(), value);
  merged.schemaVersion = 1;
  merged.locale = "zh-CN";
  merged.timeZone = String(merged.timeZone || systemTimeZone()).trim();
  merged.report.title = String(merged.report.title || "每日市场简报").trim().slice(0, 60);
  merged.youtube.channels = (Array.isArray(merged.youtube.channels) ? merged.youtube.channels : [])
    .map(normalizeChannel)
    .filter(Boolean)
    .slice(0, 12);
  merged.youtube.maxVideosPerChannel = Math.max(
    1,
    Math.min(3, Number(merged.youtube.maxVideosPerChannel) || 1)
  );
  merged.youtube.analysis.mode = ["basic", "ollama"].includes(merged.youtube.analysis.mode)
    ? merged.youtube.analysis.mode
    : "basic";
  merged.youtube.analysis.ollamaUrl = String(
    merged.youtube.analysis.ollamaUrl || "http://127.0.0.1:11434/api/generate"
  ).trim();
  merged.youtube.analysis.ollamaModel = String(
    merged.youtube.analysis.ollamaModel || "qwen2.5:7b"
  ).trim();
  merged.portfolio.holdings = (Array.isArray(merged.portfolio.holdings)
    ? merged.portfolio.holdings
    : [])
    .map(normalizeHolding)
    .filter(Boolean)
    .slice(0, 80);
  merged.email.provider = ["gmail", "outlook", "custom"].includes(merged.email.provider)
    ? merged.email.provider
    : "gmail";
  if (merged.email.provider === "gmail") {
    merged.email.smtpHost = "smtp.gmail.com";
    merged.email.smtpPort = 465;
    merged.email.secure = true;
  } else if (merged.email.provider === "outlook") {
    merged.email.smtpHost = "smtp-mail.outlook.com";
    merged.email.smtpPort = 587;
    merged.email.secure = false;
  } else {
    merged.email.smtpHost = String(merged.email.smtpHost || "").trim();
    merged.email.smtpPort = Number(merged.email.smtpPort) || 587;
    merged.email.secure = Boolean(merged.email.secure);
  }
  merged.email.username = String(merged.email.username || "").trim();
  merged.email.from = String(merged.email.from || merged.email.username).trim();
  merged.email.to = (Array.isArray(merged.email.to)
    ? merged.email.to
    : String(merged.email.to || "").split(/[;,]/))
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .slice(0, 10);
  merged.email.subjectPrefix = String(
    merged.email.subjectPrefix || "每日市场简报"
  ).trim().slice(0, 80);
  return merged;
}

function loadConfig() {
  ensureAppDirectories();
  if (!fs.existsSync(configPath)) {
    const config = defaultConfig();
    fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
    return config;
  }
  try {
    return sanitizeConfig(JSON.parse(fs.readFileSync(configPath, "utf8")));
  } catch (error) {
    throw new Error(`配置文件无法读取：${error.message}`);
  }
}

function saveConfig(value) {
  ensureAppDirectories();
  const incoming = structuredClone(value || {});
  const newPassword = String(incoming?.email?.password || "");
  const clearPassword = Boolean(incoming?.email?.clearPassword);
  if (incoming.email) {
    delete incoming.email.password;
    delete incoming.email.clearPassword;
  }
  const config = sanitizeConfig(incoming);
  fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
  if (clearPassword) clearEmailPassword();
  if (newPassword) saveEmailPassword(newPassword);
  return config;
}

function publicConfig(config = loadConfig()) {
  return {
    ...structuredClone(config),
    email: {
      ...structuredClone(config.email),
      passwordConfigured: hasEmailPassword(),
    },
    presets: PRESET_CHANNELS,
  };
}

module.exports = {
  PRESET_CHANNELS,
  defaultConfig,
  loadConfig,
  publicConfig,
  sanitizeConfig,
  saveConfig,
};
