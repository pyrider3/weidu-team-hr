# 维度团队 · 员工与档案系统（DIMENSION OS）

为「维度 Dimension」团队打造的一体化员工入职与个人档案系统，采用 **Node.js + Express + SQLite（`node:sqlite`）+ React + Vite + Three.js** 单体架构，数据私有落盘在本地 `data/` 目录，零外部数据库依赖。

## 核心特性

- **Three.js 3D 交互舞台**：
  - **新成员入职舞台**：面向移动端与桌面端优化的 3D 空间与实时工位通行证预览，支持无系统原生弹窗的自定义下拉选择器。
  - **员工个人空间**：3D 个人桌面工位与可交互工位通行证，集中查看基本档案、项目业绩凭证与月度收入账单。
  - **管理员 3D 总部**：成员悬浮工牌视图、入职邀请链接管理、入职审批铸造递增值班/正式 `WD-xxx` 工号仪式。
- **业绩与整数分薪资结算**：按项目记录业绩与提成比例，支持月度奖金/扣款调整、已发放状态结算及带 UTF-8 BOM 的 CSV 导出。
- **内置 `node:sqlite`**：无需安装 MySQL/PostgreSQL，开箱即用。
- **支持根路径 `/` 与子路径部署**：通过 `VITE_BASE_PATH` 与 `BASE_PATH` 灵活挂载到任意反向代理子路径（如 `/team`）。

## 运行环境

- **Node.js >= 22.5**（需原生 `node:sqlite` 支持）

## 快速启动

```bash
npm install
npm run build
npm start
```

服务默认监听 `http://0.0.0.0:3100`：
- **默认管理员账号**：`admin` / `Weidu@2026`（可通过环境变量 `ADMIN_PASSWORD` 覆盖）
- **示例员工账号**：`13800138001`（林知远 `WD-001`）、`13800138002`（苏念 `WD-002`）、`13800138003`（周叙白 `WD-003`），默认密码均为 `Weidu123!`
- **通用入职链接**：`/onboard/weidu-welcome`

## 子路径挂载示例（如 `/team`）

若需部署到域名子路径（例如 `https://example.com/team`）并配合 Nginx 反向代理：

```bash
VITE_BASE_PATH=/team/ npm run build
BASE_PATH=/team HOST=127.0.0.1 PORT=3100 COOKIE_SECURE=true npm start
```

Nginx `server` 块中配置去前缀转发：

```nginx
location = /team {
    return 301 /team/;
}
location ^~ /team/ {
    client_max_body_size 10m;
    proxy_pass http://127.0.0.1:3100/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

## Docker Compose 部署

```bash
docker compose up -d --build
```

## 清空示例数据与自动化验证

```bash
# 正式使用前清空示例员工与演示数据（仅保留默认管理员与通用入职链接）
npm run db:clean

# 运行服务端 API 自动化验证
npm run verify:api
```
