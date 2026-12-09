# 私有同步服务（可选，单人单库）

前端可以完全不配置此服务。每个 Worker + D1 对应一个人的学习空间；不要在公开仓库、URL 或前端配置文件中放入口令。服务通过 HTTPS 和 Bearer 口令验证设备，不是端到端加密：Worker 和 D1 能读取学习内容。只填写自己控制的地址。

首次部署（在本目录，需已登录自己的 Cloudflare 账号）：

```powershell
npx --yes wrangler@4 login
npx --yes wrangler@4 whoami
Copy-Item wrangler.example.json wrangler.json
npx --yes wrangler@4 d1 create learning-space-sync --config wrangler.json
# 把刚创建的 database_id 填入 wrangler.json。APP_ORIGIN 保持为学习空间的准确来源。
npx --yes wrangler@4 d1 migrations apply learning-space-sync --remote --config wrangler.json
npx --yes wrangler@4 deploy --config wrangler.json
npx --yes wrangler@4 secret put SYNC_TOKEN --config wrangler.json
```

在 secret put 的提示中输入自选的非空口令。数字口令不限位数，前导零有效；原有长口令仍可用。短数字容易猜到，保护私人日志时建议使用较长的随机口令。未配口令时 Worker 拒绝请求。设备上打开「设置 → 跨设备同步」，输入 Worker 地址和同一口令，确认后才发送数据。口令只在页面内存；刷新、关闭或断开后须重新连接。不要发送口令给开发者。

已连接的前台页面每 30 秒比较本机、云端与上次共同状态，联机时也会重试。活跃或暂停未结束的计时器会推迟同步；首台空云端需要上传，第二台已有不同数据则须明确选择。单方修改（包括删除）同步，双端改变不自动合并；可保留本机并请求下载旧云端副本，或保留云端并创建本机恢复点。相同 revision 条件写防止陈旧设备覆盖新版。每份序列化数据限 1.5 MB；重要资料另行导出 JSON。断开不会删除云端副本。此版本不支持多用户账户、逐条合并或后台唤醒。

测试：复制配置并用本地 D1，`wrangler d1 migrations apply learning-space-sync --local`、`wrangler dev --local --port 8527`，APP_ORIGIN 用 `http://127.0.0.1:4319`，通过忽略的 `.dev.vars` 注入测试口令。使用同一测试口令设置 `LOCAL_SYNC_TEST_TOKEN` 并在上一级目录运行 `node tests/sync-browser.mjs`；不要指向个人数据库。
