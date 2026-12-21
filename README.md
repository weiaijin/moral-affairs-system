# 政教处管理系统（榮玲康胶队中小学）

面向学校政教处的一体化桌面管理工具，覆盖德育量化、宿舍与值周安排、班主任与物资台账、师生名册与学籍档案。单机运行，数据保存在本机，不上传。

- 运行框架：Electron 28 + 原生前端（HTML / jQuery / 原生 JS）
- 数据存储：本地数据中心（按学期建项目文件夹，自动备份、可回滚历史快照）
- 当前版本：见 `package.json` 的 `version`

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `index.html` | 登录入口 |
| `pages/` | 各功能页面（德育、宿舍、值周、台账、名册等） |
| `assets/` | 样式、脚本、第三方库与公共逻辑 |
| `electron/main.js` | 桌面外壳主进程（窗口、数据中心、快照、托盘） |
| `electron/preload.js` | 受限原生桥（渲染进程 ↔ 主进程） |
| `electron/electron-builder.json` | 打包配置 |
| `tools/setup/` | 安装器载荷打包与自定义安装程序编译脚本 |
| `tupian/` | 系统图标、文件头、公章等素材 |

## 本地运行

```bash
# 安装依赖（首次）
npm install

# 开发启动（Electron 直接加载项目根 index.html）
npx electron .
```

## 打包成 Windows 安装程序

1. 先用 electron-builder 产出解包目录：
   ```bash
   npm run dist
   ```
   产物在 `electron/dist-electron/win-unpacked/`。
2. 压缩成安装器载荷：
   ```bash
   python tools/setup/make_payload.py
   ```
   生成 `tools/setup/payload.zip`。
3. 编译自定义安装程序：
   ```bash
   node tools/setup/build_setup.js
   ```
   根目录生成 `政教处管理系统安装程序.exe`。

## 版本与更新检查

- 当前版本号取自 `package.json` 的 `version`，显示在「关于应用」弹窗。
- 打开「关于应用」会自动向 GitHub Releases 检查一次更新；有新版时提示版本号、更新说明，并提供「前往下载」按钮（系统浏览器打开 Release 页）。

### 配置更新仓库

打开 `assets/js/legacy-sysmodal.js`，修改 `UPDATE_CFG`：

```js
var UPDATE_CFG = {
    repo: 'OWNER/REPO',   // 改成你的 GitHub 仓库，如 'yourname/zhengjiao-system'
    token: ''             // 公开仓库留空；私有仓库填有 repo 权限的个人访问令牌
};
```

### 发布新版本流程

1. 改动完成后，在 `package.json` 升版本号（如 `1.0.0` → `1.1.0`）。
2. 按上面「打包成 Windows 安装程序」生成最新安装包。
3. 在 GitHub 仓库新建 Release，标签填与版本号一致的 `v1.1.0`（可带 `v` 前缀），把安装包作为附件上传，填写更新说明后发布。
4. 已安装的旧版本打开「关于应用」即可检测到该 Release。

## 数据说明

- 所有师生、评分、台账数据均保存在本机数据中心，不随安装包上传 GitHub。
- 仓库内不包含 `node_modules/`、打包产物、安装包载荷与历史备份（见 `.gitignore`）。
