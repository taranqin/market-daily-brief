# Market Daily Brief

![Market Daily Brief sample](docs/sample-report.png)

一个面向 Windows 的轻量美股日报生成器。下载并解压后即可双击使用，不需要把邮箱、持仓或 API 密钥写进项目文件。

## 快速开始

1. 从 GitHub Releases 下载最新版 ZIP，并完整解压。
2. 双击 `设置日报.cmd`，按需填写邮箱、YouTube 频道和持仓。
3. 双击 `生成日报.cmd`。程序会拉取最新市场数据，生成 HTML 与 A4 PDF；若启用了邮件，也会发送给指定收件人。

首次运行时，如果电脑没有 Node.js 22 及以上版本，启动器会从 `nodejs.org` 下载官方 Windows 便携版并核对 SHA-256。运行时、配置、缓存和报告均保存在当前 Windows 用户的：

```text
%LOCALAPPDATA%\MarketDailyBrief
```

## 日报内容

- 纳斯达克综合指数和标普 500：仅使用常规交易时段的 5 分钟数据。
- CNN 恐慌贪婪指数。
- 美联储、通胀、就业、关税和重要地缘事件的简要线索。
- 可选的 YouTube 频道观察。
- 可选的个人持仓市值、当日盈亏和未实现盈亏。
- 可折叠的数据来源、新鲜度与回退说明。

这个分享版**不包含**任何内置选股策略、买卖建议、账户迁移方案或实盘交易记录。

## 邮件设置

### Gmail

选择 `Gmail`，填写发件邮箱、收件邮箱和 Google 生成的应用密码。应用密码不是日常登录密码；Google 账户通常需要先启用两步验证。参见 [Google 官方说明](https://support.google.com/accounts/answer/185833)。

### Outlook 或自定义 SMTP

可以选择 Outlook 预设，也可以填写自定义 SMTP 主机、端口和 TLS 方式。具体授权方式由邮箱服务商决定。

邮箱应用密码由 Windows DPAPI 以“当前 Windows 用户”范围加密，单独保存在本机。设置 API 不会把密码重新返回到浏览器。

## YouTube 分析

设置页可以添加 YouTube 频道网址、`@handle` 或频道 ID。

- `基础字幕摘录`：无需模型。只在公开视频字幕可读时提取观点和价位；没有字幕时明确降级，不根据标题猜测。
- `本地 Ollama 深度分析`：可选。适合需要中文语义归纳的使用者，默认接口为 `http://127.0.0.1:11434/api/generate`。模型和算力由使用者自己准备。

If a watch page does not expose captions, the app downloads the official `yt-dlp.exe`, verifies it against the publisher SHA-256 file, and retries caption metadata only. It does not download video or audio. Missing captions are checked again after six hours.

任意频道的分析质量取决于字幕质量。价位只会在同一标的的局部上下文中提取，但仍应回看原视频确认。

## 隐私与安全

- Web 设置服务只监听 `127.0.0.1`，每次启动都会生成随机会话令牌。
- 配置、缓存、持仓和报告不写入仓库。
- 项目不含遥测，也不会上传本机配置。
- HTML/PDF 报告可能包含使用者主动输入的持仓；分享报告前请自行检查。
- 行情和新闻可能延迟或中断，程序会显示缓存回退状态，不会伪造缺失数据。

## 开发

需要 Node.js 22 及以上版本，无第三方 npm 依赖。

```powershell
npm test
npm run check
npm run demo
```

主要目录：

```text
src/       数据、报告、邮件和本地服务
public/    设置界面
test/      离线测试
scripts/   发布前脱敏检查
```

## 免责声明

本项目用于信息整理和软件演示，不构成投资建议。交易前请核对券商报价、公司披露和原始新闻来源。

## License

MIT
