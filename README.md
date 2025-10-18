# Echomelon 自动签到 Cloudflare Worker

这是一个 Cloudflare Worker 脚本，用于自动完成 echomelon.com 网站的每日签到。

## 功能特性

- ✅ 自动发送签到请求
- ✅ 支持定时触发（Cron Triggers）
- ✅ 支持手动触发（通过 HTTP 请求）
- ✅ 详细的日志记录
- ✅ 签到前后状态检查
- ✅ 灵活的 Cookie 配置选项
- ✅ 错误处理和友好的错误信息
- ✅ 支持自定义 User-Agent 和请求载荷

## 快速开始

### 1. 安装 Wrangler CLI

```bash
npm install -g wrangler
```

### 2. 登录 Cloudflare

```bash
wrangler login
```

### 3. 获取 Session Token

1. 登录 [echomelon.com](https://echomelon.com)
2. 打开浏览器开发者工具（F12）
3. 进入 **Application/存储** > **Cookies** > `https://echomelon.com`
4. 找到 `__Secure-authjs.session-token` 并复制其值

### 4. 配置环境变量

通过 Wrangler 命令设置：

```bash
wrangler secret put SESSION_TOKEN
# 粘贴你的 session token 值，然后按回车
```

或者在 Cloudflare Dashboard 中设置：
1. 进入 **Workers & Pages** > 你的 Worker
2. **Settings** > **Variables**
3. 添加环境变量 `SESSION_TOKEN`，值为你复制的 token

### 5. 部署 Worker

```bash
wrangler deploy
```

部署成功后，你会得到一个 Worker URL，例如：
```
https://echomelon-checkin.your-subdomain.workers.dev
```

## 环境变量配置

### 必需变量（选择其一）

| 变量名 | 说明 | 示例 |
|--------|------|------|
| `SESSION_TOKEN` | `__Secure-authjs.session-token` cookie 的值 | `eyJhbGci...` |
| `COOKIE` | 完整的 Cookie 头字符串 | `__Secure-authjs.session-token=xxx; other=yyy` |

### 可选变量

| 变量名 | 说明 | 示例 |
|--------|------|------|
| `CALLBACK_URL` | `authjs.callback-url` cookie 的值 | `https://echomelon.com` |
| `EXTRA_COOKIES` | 其他额外的 cookie 键值对（用分号分隔） | `cookie1=value1; cookie2=value2` |
| `USER_AGENT` | 自定义 User-Agent 头 | `Mozilla/5.0 ...` |
| `CHECKIN_PAYLOAD` | 签到请求的 POST body（如果需要） | `action=checkin` |

### 配置示例

**方式 1：使用 SESSION_TOKEN（推荐）**

```bash
wrangler secret put SESSION_TOKEN
# 输入: eyJhbGciOiJkaXIiLCJlbmMiOiJBM...
```

**方式 2：使用完整的 COOKIE**

```bash
wrangler secret put COOKIE
# 输入: __Secure-authjs.session-token=xxx; authjs.callback-url=https://echomelon.com
```

**方式 3：组合使用（灵活配置）**

```bash
wrangler secret put SESSION_TOKEN
wrangler secret put CALLBACK_URL
# CALLBACK_URL 输入: https://echomelon.com
```

## 配置定时任务

### 方法一：修改 wrangler.toml

编辑 `wrangler.toml` 文件，添加 cron triggers 配置：

```toml
name = "echomelon-checkin"
main = "worker.js"
compatibility_date = "2023-10-18"

[triggers]
crons = ["0 0 * * *"]
```

### 常用 Cron 表达式

| 表达式 | UTC 时间 | 北京时间 (UTC+8) | 说明 |
|--------|----------|-----------------|------|
| `0 0 * * *` | 00:00 | 08:00 | 每天早上 8 点 |
| `0 16 * * *` | 16:00 | 00:00 | 每天凌晨 12 点 |
| `30 8 * * *` | 08:30 | 16:30 | 每天下午 4 点半 |
| `0 1 * * *` | 01:00 | 09:00 | 每天早上 9 点 |

> **注意**：Cloudflare Workers Cron 使用 UTC 时区。中国时区为 UTC+8，需要减 8 小时。

修改后重新部署：

```bash
wrangler deploy
```

### 方法二：在 Cloudflare Dashboard 中配置

1. 进入 **Workers & Pages** > `echomelon-checkin`
2. 点击 **Triggers** 标签
3. 在 **Cron Triggers** 部分点击 **Add Cron Trigger**
4. 输入 Cron 表达式（例如 `0 0 * * *`）
5. 点击 **Add Trigger**

## 使用方法

### 手动触发

访问 Worker URL 即可手动触发签到：

```bash
curl https://echomelon-checkin.your-subdomain.workers.dev
```

或者在浏览器中直接访问该 URL。

### 响应示例

**成功签到：**

```json
{
  "success": true,
  "timestamp": "2024-01-01T00:00:00.000Z",
  "message": "Check-in successful!",
  "checkIn": {
    "httpStatus": 200,
    "ok": true,
    "data": {
      "type": "success",
      "message": "签到成功"
    }
  },
  "status": {
    "before": {
      "httpStatus": 200,
      "ok": true,
      "data": { ... }
    },
    "after": {
      "httpStatus": 200,
      "ok": true,
      "data": { ... }
    }
  },
  "logs": [
    "Starting Echomelon check-in workflow",
    "Added __Secure-authjs.session-token from SESSION_TOKEN",
    "Fetching status (before check-in)",
    "Status check (before check-in) responded with 200",
    "Dispatching check-in POST request",
    "Check-in response status: 200",
    "Fetching status (after check-in)",
    "Status check (after check-in) responded with 200",
    "Check-in result: Check-in successful!"
  ]
}
```

**已签到：**

```json
{
  "success": true,
  "timestamp": "2024-01-01T12:00:00.000Z",
  "message": "Already checked in today",
  "checkIn": {
    "httpStatus": 200,
    "ok": true,
    "raw": "already checked in"
  },
  "logs": [ ... ]
}
```

**认证失败：**

```json
{
  "success": false,
  "timestamp": "2024-01-01T00:00:00.000Z",
  "message": "Authentication failed - please verify SESSION_TOKEN / COOKIE values",
  "checkIn": null,
  "status": {
    "before": {
      "httpStatus": 401,
      "ok": false
    },
    "after": null
  },
  "logs": [ ... ]
}
```

## 查看日志

### 实时日志（Cloudflare Dashboard）

1. 进入 **Workers & Pages** > `echomelon-checkin`
2. 点击 **Logs** 标签
3. 点击 **Real-time Logs**
4. 查看实时执行日志

### 使用 Wrangler 查看日志

```bash
wrangler tail
```

## 故障排查

### 问题 1：认证失败（401/403）

**原因：**
- `SESSION_TOKEN` 未设置或不正确
- Session Token 已过期
- Cookie 值包含多余的空格或字符

**解决方法：**
1. 重新登录 echomelon.com
2. 获取最新的 `__Secure-authjs.session-token`
3. 更新环境变量：
   ```bash
   wrangler secret put SESSION_TOKEN
   ```

### 问题 2：已签到提示

这是正常的！echomelon.com 限制每天只能签到一次。Worker 会返回 `success: true` 和 `message: "Already checked in today"`。

### 问题 3：Cron 没有执行

**检查项：**
1. 确认 `wrangler.toml` 中配置了 `[triggers]` 和 `crons`
2. 确认已经重新部署：`wrangler deploy`
3. 在 Dashboard 的 Cron Triggers 中查看是否有配置
4. 查看日志确认是否有执行记录

### 问题 4：本地测试

使用 `wrangler dev` 在本地测试：

```bash
# 创建 .dev.vars 文件存储环境变量（本地开发）
echo "SESSION_TOKEN=your_token_here" > .dev.vars

# 启动本地开发服务器
wrangler dev

# 在另一个终端测试
curl http://localhost:8787
```

### 问题 5：查看详细日志

Worker 响应中包含 `logs` 数组，记录了整个签到流程：

```bash
curl https://echomelon-checkin.your-subdomain.workers.dev | jq '.logs'
```

## 项目结构

```
.
├── worker.js              # 主 Worker 脚本
├── wrangler.toml          # Wrangler 配置文件（不要提交敏感信息）
├── wrangler.toml.example  # 配置示例文件
├── package.json           # Node.js 项目配置
├── .env.example           # 环境变量示例
├── .gitignore             # Git 忽略文件
└── README.md              # 项目文档
```

## 技术细节

### 签到流程

1. **构建 Cookie**：从环境变量组装 Cookie 字符串
2. **状态检查（前）**：获取签到前的用户状态
3. **发送签到请求**：POST 到 `https://echomelon.com/app/checkin?/checkIn`
4. **状态检查（后）**：获取签到后的用户状态
5. **解析响应**：判断签到结果并生成响应

### 请求头

```
cookie: __Secure-authjs.session-token=xxx
content-type: application/x-www-form-urlencoded
accept: application/json
origin: https://echomelon.com
referer: https://echomelon.com/app/checkin
x-sveltekit-action: true
user-agent: Mozilla/5.0 ...
```

### API 端点

| 端点 | 方法 | 用途 |
|------|------|------|
| `/app/checkin?/checkIn` | POST | 执行签到 |
| `/app/checkin/__data.json?x-sveltekit-invalidated=11` | GET | 获取签到状态 |

## 安全建议

1. **不要提交敏感信息**：`wrangler.toml`、`.env` 等包含真实 token 的文件不应提交到 Git
2. **使用 Secrets**：通过 `wrangler secret put` 设置敏感环境变量
3. **定期更新 Token**：Session Token 可能会过期，需要定期更新
4. **限制访问**：可以考虑添加简单的认证保护 Worker URL

## 高级配置

### 添加通知功能

你可以在 Worker 中添加通知功能，例如发送到 Telegram、Discord 等：

```javascript
// 在 performCheckIn 函数结束前添加
if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
  await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: env.TELEGRAM_CHAT_ID,
      text: `Echomelon 签到结果：${message}`,
    }),
  });
}
```

### 多账号支持

如果需要支持多个账号，可以创建多个 Worker 或修改代码支持多 token：

```bash
# 部署多个 Worker
wrangler deploy --name echomelon-checkin-account1
wrangler deploy --name echomelon-checkin-account2
```

## 常见问题

**Q: Worker 会消耗多少免费额度？**  
A: Cloudflare Workers 免费套餐包含每天 100,000 次请求。每次签到只消耗 1 次请求（加上状态检查可能 3 次），远低于限制。

**Q: 可以更改签到时间吗？**  
A: 是的，修改 `wrangler.toml` 中的 `crons` 配置即可。

**Q: Session Token 多久过期？**  
A: 这取决于 echomelon.com 的设置。一般来说，session token 可能在几天到几周后过期。

**Q: 支持其他网站吗？**  
A: 这个脚本专为 echomelon.com 设计。如需支持其他网站，需要修改 URL 和请求头。

## 更新日志

### v1.0.0 (2024-01-01)
- ✨ 初始版本
- ✅ 支持自动签到
- ✅ 支持定时执行
- ✅ 详细日志记录
- ✅ 签到前后状态检查
- ✅ 灵活的 Cookie 配置

## 许可证

MIT License

## 贡献

欢迎提交 Issue 和 Pull Request！

如果这个项目对你有帮助，请给它一个 ⭐️！
