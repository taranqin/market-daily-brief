"use strict";

const token = new URLSearchParams(location.search).get("token");
let state = null;
let presets = [];

const byId = (id) => document.getElementById(id);

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function setStatus(message, type = "") {
  const element = byId("status");
  element.textContent = message;
  element.className = type;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-Local-Token": token || "",
      ...(options.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.ok === false) {
    throw new Error(payload.error || `HTTP ${response.status}`);
  }
  return payload;
}

function value(id) {
  return byId(id).value.trim();
}

function checked(id) {
  return byId(id).checked;
}

function renderChannels() {
  const channels = state.youtube.channels || [];
  byId("channelList").innerHTML = channels.map((channel, index) => `
    <div class="editor-row" data-channel-index="${index}">
      <label class="row-check" title="启用该频道"><input type="checkbox" class="channel-enabled" ${channel.enabled !== false ? "checked" : ""}></label>
      <input type="text" class="channel-name" value="${escapeHtml(channel.name)}" aria-label="频道名称">
      <input type="url" class="channel-url" value="${escapeHtml(channel.url)}" aria-label="频道网址">
      <button type="button" class="remove-button remove-channel" title="删除频道" aria-label="删除频道">×</button>
    </div>
  `).join("");
  byId("presetChannels").innerHTML = presets.map((preset) => {
    const exists = channels.some((channel) => channel.id === preset.id || channel.url === preset.url);
    return `<button type="button" class="preset-button" data-preset-id="${escapeHtml(preset.id)}" ${exists ? "disabled" : ""}>${exists ? "已添加" : "+ 添加"} ${escapeHtml(preset.name)}</button>`;
  }).join("");
}

function renderHoldings() {
  const holdings = state.portfolio.holdings || [];
  byId("holdingList").innerHTML = holdings.map((holding, index) => `
    <div class="editor-row holding-row" data-holding-index="${index}">
      <input type="text" class="holding-ticker" value="${escapeHtml(holding.ticker)}" aria-label="股票代码" maxlength="15">
      <input type="number" class="holding-shares" value="${escapeHtml(holding.shares)}" aria-label="股数" min="0" step="any">
      <input type="number" class="holding-cost" value="${holding.avgCost ?? ""}" aria-label="平均成本" min="0" step="any">
      <button type="button" class="remove-button remove-holding" title="删除持仓" aria-label="删除持仓">×</button>
    </div>
  `).join("");
}

function render() {
  byId("reportTitle").value = state.report.title || "";
  byId("timeZone").value = state.timeZone || "";
  byId("createPdf").checked = state.report.createPdf !== false;
  byId("openAfterGenerate").checked = state.report.openAfterGenerate !== false;
  byId("showMacroNews").checked = state.market.showMacroNews !== false;

  byId("emailEnabled").checked = Boolean(state.email.enabled);
  byId("emailProvider").value = state.email.provider || "gmail";
  byId("emailUsername").value = state.email.username || "";
  byId("emailTo").value = (state.email.to || []).join(", ");
  byId("subjectPrefix").value = state.email.subjectPrefix || "";
  byId("attachPdf").checked = state.email.attachPdf !== false;
  byId("smtpHost").value = state.email.smtpHost || "";
  byId("smtpPort").value = state.email.smtpPort || 587;
  byId("smtpSecure").checked = Boolean(state.email.secure);
  byId("emailPassword").value = "";
  byId("clearPassword").checked = false;
  byId("passwordStatus").textContent = state.email.passwordConfigured
    ? "已用 Windows 当前用户加密保存"
    : "尚未保存密码";

  byId("youtubeEnabled").checked = Boolean(state.youtube.enabled);
  byId("analysisMode").value = state.youtube.analysis.mode || "basic";
  byId("ollamaModel").value = state.youtube.analysis.ollamaModel || "qwen2.5:7b";
  byId("ollamaUrl").value = state.youtube.analysis.ollamaUrl || "http://127.0.0.1:11434/api/generate";

  byId("portfolioEnabled").checked = Boolean(state.portfolio.enabled);
  renderChannels();
  renderHoldings();
  updateConditionalFields();
}

function syncEditors() {
  state.youtube.channels = [...document.querySelectorAll("[data-channel-index]")].map((row, index) => ({
    id: state.youtube.channels[Number(row.dataset.channelIndex)]?.id || `channel-${index + 1}`,
    name: row.querySelector(".channel-name").value.trim() || `频道 ${index + 1}`,
    url: row.querySelector(".channel-url").value.trim(),
    enabled: row.querySelector(".channel-enabled").checked,
  })).filter((channel) => channel.url);
  state.portfolio.holdings = [...document.querySelectorAll("[data-holding-index]")].map((row) => ({
    ticker: row.querySelector(".holding-ticker").value.trim().toUpperCase(),
    shares: Number(row.querySelector(".holding-shares").value),
    avgCost: row.querySelector(".holding-cost").value === ""
      ? null
      : Number(row.querySelector(".holding-cost").value),
    currency: "USD",
  })).filter((holding) => holding.ticker && holding.shares > 0);
}

function collect() {
  syncEditors();
  state.timeZone = value("timeZone");
  state.report.title = value("reportTitle");
  state.report.createPdf = checked("createPdf");
  state.report.openAfterGenerate = checked("openAfterGenerate");
  state.market.showMacroNews = checked("showMacroNews");
  state.email.enabled = checked("emailEnabled");
  state.email.provider = value("emailProvider");
  state.email.username = value("emailUsername");
  state.email.from = state.email.username;
  state.email.to = value("emailTo").split(/[;,]/).map((item) => item.trim()).filter(Boolean);
  state.email.subjectPrefix = value("subjectPrefix");
  state.email.attachPdf = checked("attachPdf");
  state.email.smtpHost = value("smtpHost");
  state.email.smtpPort = Number(value("smtpPort")) || 587;
  state.email.secure = checked("smtpSecure");
  state.email.password = value("emailPassword");
  state.email.clearPassword = checked("clearPassword");
  state.youtube.enabled = checked("youtubeEnabled");
  state.youtube.analysis.mode = value("analysisMode");
  state.youtube.analysis.ollamaModel = value("ollamaModel");
  state.youtube.analysis.ollamaUrl = value("ollamaUrl");
  state.portfolio.enabled = checked("portfolioEnabled");
  return state;
}

function updateConditionalFields() {
  byId("customSmtp").hidden = value("emailProvider") !== "custom";
  const ollama = value("analysisMode") === "ollama";
  document.querySelectorAll(".ollama-field").forEach((element) => {
    element.hidden = !ollama;
  });
}

async function save() {
  setStatus("正在保存…");
  const payload = await api("/api/config", {
    method: "POST",
    body: JSON.stringify({ config: collect() }),
  });
  state = payload.config;
  presets = state.presets || presets;
  delete state.presets;
  render();
  setStatus("设置已安全保存在本机。", "ok");
}

async function busy(button, task) {
  const controls = [...document.querySelectorAll("button")];
  controls.forEach((item) => { item.disabled = true; });
  try {
    await task();
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    controls.forEach((item) => { item.disabled = false; });
    renderChannels();
  }
}

byId("emailProvider").addEventListener("change", updateConditionalFields);
byId("analysisMode").addEventListener("change", updateConditionalFields);
byId("addChannel").addEventListener("click", () => {
  syncEditors();
  state.youtube.channels.push({
    id: `custom-${Date.now()}`,
    name: "自定义频道",
    url: "",
    enabled: true,
  });
  renderChannels();
  document.querySelector(".editor-row:last-child .channel-name")?.focus();
});
byId("addHolding").addEventListener("click", () => {
  syncEditors();
  state.portfolio.holdings.push({ ticker: "", shares: 1, avgCost: null, currency: "USD" });
  renderHoldings();
  document.querySelector(".holding-row:last-child .holding-ticker")?.focus();
});
byId("channelList").addEventListener("click", (event) => {
  const button = event.target.closest(".remove-channel");
  if (!button) return;
  const index = Number(button.closest("[data-channel-index]").dataset.channelIndex);
  syncEditors();
  state.youtube.channels.splice(index, 1);
  renderChannels();
});
byId("holdingList").addEventListener("click", (event) => {
  const button = event.target.closest(".remove-holding");
  if (!button) return;
  const index = Number(button.closest("[data-holding-index]").dataset.holdingIndex);
  syncEditors();
  state.portfolio.holdings.splice(index, 1);
  renderHoldings();
});
byId("presetChannels").addEventListener("click", (event) => {
  const button = event.target.closest("[data-preset-id]");
  if (!button || button.disabled) return;
  syncEditors();
  const preset = presets.find((item) => item.id === button.dataset.presetId);
  if (preset) state.youtube.channels.push({ ...preset, enabled: true });
  renderChannels();
});
byId("saveConfig").addEventListener("click", () => busy(byId("saveConfig"), save));
byId("generatePreview").addEventListener("click", () => busy(byId("generatePreview"), async () => {
  await save();
  setStatus("正在拉取行情并生成日报，首次分析频道可能需要几分钟…");
  const result = await api("/api/generate", { method: "POST", body: "{}" });
  setStatus(`日报已生成并打开${result.pdfPath ? "，PDF 也已保存" : ""}。`, "ok");
}));
byId("testEmail").addEventListener("click", () => busy(byId("testEmail"), async () => {
  await save();
  setStatus("正在连接邮箱服务器…");
  const result = await api("/api/test-email", { method: "POST", body: "{}" });
  setStatus(`测试邮件已发送至 ${result.result.to.join(", ")}。`, "ok");
}));
byId("openReports").addEventListener("click", () => busy(byId("openReports"), async () => {
  await api("/api/open-reports", { method: "POST", body: "{}" });
  setStatus("已打开报告目录。", "ok");
}));
byId("closeServer").addEventListener("click", async () => {
  try {
    await api("/api/shutdown", { method: "POST", body: "{}" });
  } finally {
    document.body.innerHTML = '<main style="max-width:640px;margin:80px auto;padding:28px;font-family:Segoe UI,Microsoft YaHei,sans-serif"><h1>设置服务已关闭</h1><p>可以关闭这个页面；下次双击“设置日报.cmd”会重新打开。</p></main>';
  }
});

(async function init() {
  if (!token) {
    setStatus("缺少本地会话令牌，请从“设置日报.cmd”重新打开。", "error");
    return;
  }
  try {
    const payload = await api("/api/config");
    presets = payload.config.presets || [];
    state = payload.config;
    delete state.presets;
    render();
    setStatus("配置已载入。", "ok");
  } catch (error) {
    setStatus(error.message, "error");
  }
})();
