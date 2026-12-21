# -*- coding: utf-8 -*-
"""旧子系统外壳层：登录/激活页、顶部模块栏、数据中心目录、导出归类。

业务页面代码仍来自主系统；本模块只恢复旧版的外壳行为与原生存储规范。
"""

import json
import re
from pathlib import Path

OLD_SINGLE = Path(r"D:\3 政教处管理系统\网页版正式源\政教处管理系统（独立）.html")

PROJECT_FOLDERS_JS = r"""
var PROJECT_FOLDERS = {
    '政教管理':   ['表格', '下载模板', '文档'],
    '宿舍管理':   ['表格', '下载模板'],
    '值周登记':   ['表格', '下载模板'],
    '值周安排':   ['文档', '下载模板'],
    '班主任管理': ['表格', '下载模板'],
    '台账管理':   ['表格', '下载模板'],
    '学生名册':   ['表格', '下载模板', '文档'],
    '教职工名册': ['表格', '下载模板'],
    '数据备份':   ['历史快照'],
    '证件照':     ['学生', '教职工']
};
var EXPORT_PROJECTS = {
    moral: '政教管理', moralManagement: '政教管理',
    moralLedger: '台账管理', ledger: '台账管理',
    dorm: '宿舍管理', dormitory: '宿舍管理',
    eval: '值周登记', evalMoral: '值周登记',
    weekduty: '值周安排',
    headteacher: '班主任管理',
    rosterStudent: '学生名册', studentDetail: '学生名册',
    rosterTeacher: '教职工名册', teacherDetail: '教职工名册',
    backup: '数据备份', databackup: '数据备份'
};
"""

MAIN_JS = r'''/**
 * electron/main.js  政教处管理系统桌面外壳（旧子系统行为兼容版）
 * - 数据中心：如旧版一样在数据中心根下按学期自动建项目文件夹
 * - 导出归类：页面导出的表格/文档/模板自动进入对应项目子目录
 * - 托盘菜单：打开数据目录
 * - 安全：关闭 nodeIntegration，页面只通过 NativeBridge 访问受限能力
 */
var { app, BrowserWindow, Menu, ipcMain, dialog, shell, screen, Tray, nativeImage } = require('electron');
var path = require('path');
var fs = require('fs');

var gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) { app.quit(); } else {
    app.on('second-instance', function () {
        if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); }
    });
}
var mainWindow = null;
var tray = null;

// Windows 任务栏/托盘图标身份：不设置时系统会把窗口并到 electron 默认身份上，
// 表现为任务栏图标空白或显示默认图标。
if (process.platform === 'win32') {
    try { app.setAppUserModelId('com.school.moral'); } catch (e) {}
}

// 图标只在打包产物里保证存在：优先用 政教处.ico（多尺寸帧，系统各处都清晰），
// 找不到时退回 icon.png。此前托盘写死读 icon.png，而打包 files 未包含该文件，
// 读到空图 → 托盘区留一个空白格子（悬停有提示、但看不见图标）。
function appIconPath() {
    var ico = path.join(__dirname, '..', '政教处.ico');
    try { if (fs.existsSync(ico)) return ico; } catch (e) {}
    return path.join(__dirname, '..', 'icon.png');
}
function loadAppIcon() {
    var p = appIconPath();
    var img = nativeImage.createFromPath(p);
    if (!img.isEmpty()) return img;
    var alt = /\.ico$/i.test(p) ? path.join(__dirname, '..', 'icon.png') : path.join(__dirname, '..', '政教处.ico');
    try { img = nativeImage.createFromPath(alt); } catch (e) {}
    return img && !img.isEmpty() ? img : nativeImage.createEmpty();
}
function trayIcon() {
    var img = loadAppIcon();
    if (img.isEmpty()) return img;
    // 托盘按 16/32 逻辑像素绘制，先给一个标准尺寸的小图，避免被系统粗暴缩放
    if (img.getSize().width > 64) img = img.resize({ width: 32, height: 32 });
    return img;
}

''' + PROJECT_FOLDERS_JS + r'''
function exeDir() {
    return process.env.NODE_ENV === 'legacy-dev' ? path.resolve(__dirname, '..') : path.dirname(process.execPath);
}
function configPath() { return path.join(exeDir(), 'storage.cfg'); }

function readConfig(key) {
    try {
        var text = fs.readFileSync(configPath(), 'utf8');
        var lines = text.split(/\r?\n/);
        for (var i = 0; i < lines.length; i++) {
            var p = lines[i].indexOf('=');
            if (p > 0 && lines[i].slice(0, p).trim().toLowerCase() === key.toLowerCase()) {
                return lines[i].slice(p + 1).trim();
            }
        }
    } catch (e) {}
    return '';
}
function saveConfig(center) {
    try { fs.writeFileSync(configPath(), 'dataCenter=' + center + '\r\n', 'utf8'); } catch (e) {}
}
function pickDataDrive() {
    var sysRoot = path.parse(process.env.SystemRoot || 'C:\\').root;
    var letters = 'DEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    for (var i = 0; i < letters.length; i++) {
        var root = letters[i] + ':\\';
        try {
            if (root.toLowerCase() === sysRoot.toLowerCase()) continue;
            if (!fs.existsSync(root)) continue;
            if (typeof fs.statfsSync !== 'function') return root;
            var st = fs.statfsSync(root);
            if (st.bsize * st.bavail >= 10 * 1024 * 1024 * 1024) return root;
        } catch (e) {}
    }
    return path.parse(exeDir()).root;
}
function dataCenter() {
    var configured = readConfig('dataCenter');
    var fallback = path.join(pickDataDrive(), '01 政教处管理系统数据中心');
    var center = configured || fallback;
    try { fs.mkdirSync(center, { recursive: true }); } catch (e) {}
    if (!configured) saveConfig(center);
    return center;
}
function systemDataDir() {
    var p = path.join(dataCenter(), '.系统数据');
    try { fs.mkdirSync(p, { recursive: true }); } catch (e) {}
    return p;
}
function localTerm() {
    var d = new Date(), y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
    if ((m === 8 && day >= 26) || m >= 9) return y + '-' + (y + 1) + '学年第一学期';
    return (y - 1) + '-' + y + '学年第二学期';
}
function normalizeTerm(t) {
    t = String(t || '').trim();
    if (!t) return localTerm();
    return t.replace(/(\d{4}-\d{4})第一学期/, '$1学年第一学期')
            .replace(/(\d{4}-\d{4})第二学期/, '$1学年第二学期');
}
function termDir(term) { return path.join(dataCenter(), normalizeTerm(term)); }
function ensureTermFolders(term) {
    var root = termDir(term);
    try {
        fs.mkdirSync(root, { recursive: true });
        Object.keys(PROJECT_FOLDERS).forEach(function (project) {
            var p = path.join(root, project);
            fs.mkdirSync(p, { recursive: true });
            PROJECT_FOLDERS[project].forEach(function (sub) {
                fs.mkdirSync(path.join(p, sub), { recursive: true });
            });
        });
    } catch (e) { console.warn('[数据中心] 建目录失败:', e); }
    return root;
}
function dataPaths(term) {
    var t = normalizeTerm(term || localTerm());
    return {
        dataCenter: dataCenter(),
        systemData: systemDataDir(),
        currentTerm: t,
        termDir: termDir(t),
        backupFile: path.join(systemDataDir(), 'backup.json')
    };
}

/**
 * 证件照自动查找：照片由用户/主系统放进数据中心对应学期目录，
 * 系统按「姓名」自动调用，不需要在任何页面手动导入。
 * 现行约定：数据中心\{学年学期}\证件照\学生|教职工\{姓名}.jpg
 * 兼容旧约定：学生证件照\、教师证件照\、证件照\ 根下、以及再套一层子目录。
 */
var PHOTO_EXTS = ['jpg', 'jpeg', 'png', 'bmp', 'webp', 'JPG', 'JPEG', 'PNG', 'BMP', 'WEBP'];
function photoFile(kind, name, term) {
    var nm = String(name || '').trim().replace(/[\\/:*?"<>|\r\n\t]/g, '');
    if (!nm) return '';
    var isStu = (kind === 'student');
    var t = normalizeTerm(term || localTerm());
    var roots = [];
    function push(d) { if (d && roots.indexOf(d) < 0) roots.push(d); }
    push(path.join(dataCenter(), t, '证件照', isStu ? '学生' : '教职工'));
    push(path.join(dataCenter(), t, '证件照'));
    push(path.join(dataCenter(), t, isStu ? '学生证件照' : '教师证件照'));
    push(path.join(dataCenter(), t, isStu ? '学生证件照' : '教职工证件照'));
    push(path.join(dataCenter(), '证件照', isStu ? '学生' : '教职工'));
    function tryIn(dir, depth) {
        for (var i = 0; i < PHOTO_EXTS.length; i++) {
            var f = path.join(dir, nm + '.' + PHOTO_EXTS[i]);
            try { if (fs.existsSync(f) && fs.statSync(f).isFile()) return f; } catch (e) {}
        }
        if (depth > 0) {
            var ents = [];
            try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return ''; }
            for (var k = 0; k < ents.length; k++) {
                if (!ents[k].isDirectory()) continue;
                var hit = tryIn(path.join(dir, ents[k].name), depth - 1);
                if (hit) return hit;
            }
        }
        return '';
    }
    for (var r = 0; r < roots.length; r++) {
        var found = tryIn(roots[r], 1);
        if (found) return found;
    }
    return '';
}

/* ===== IPC ===== */
ipcMain.on('native:find-photo', function (evt, kind, name, term) {
    try { evt.returnValue = photoFile(kind, name, term); } catch (e) { evt.returnValue = ''; }
});
ipcMain.handle('native:save-file', async function (_evt, fileName, arrayBuffer) {
    try {
        var name = String(fileName || 'file').replace(/[\\/:*?"<>|]/g, '_');
        var ext = name.split('.').pop() || 'bin';
        var win = BrowserWindow.getFocusedWindow() || mainWindow;
        var res = await dialog.showSaveDialog(win, { title: '保存文件', defaultPath: name, filters: [{ name: '文件', extensions: [ext] }] });
        if (res.canceled || !res.filePath) return false;
        await fs.promises.writeFile(res.filePath, Buffer.from(new Uint8Array(arrayBuffer)));
        return true;
    } catch (e) { return false; }
});

ipcMain.on('native:get-data-paths', function (evt, term) { evt.returnValue = dataPaths(term); });
ipcMain.handle('native:ensure-term-folders', function (_evt, term) { return ensureTermFolders(term); });
ipcMain.handle('native:open-data-dir', function () { return shell.openPath(dataCenter()); });
ipcMain.handle('native:save-export', function (_evt, fileName, arrayBuffer, moduleKey) {
    try {
        var name = String(fileName || '导出文件').replace(/[\\/:*?"<>|]/g, '_');
        var term = dataPaths().currentTerm;
        var root = ensureTermFolders(term);
        var project = EXPORT_PROJECTS[String(moduleKey || '')] || '政教管理';
        var isTemplate = /模板|模版/.test(name);
        var sub;
        if (isTemplate) sub = '下载模板';
        else if (/\.(docx?|pdf)$/i.test(name)) sub = '文档';
        else sub = '表格';
        var dir = path.join(root, project, sub);
        fs.mkdirSync(dir, { recursive: true });
        var target = path.join(dir, name);
        if (fs.existsSync(target) && !isTemplate) {
            var d = new Date();
            var stamp = d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) +
                '-' + ('0' + d.getHours()).slice(-2) + ('0' + d.getMinutes()).slice(-2) + ('0' + d.getSeconds()).slice(-2);
            var dot = name.lastIndexOf('.');
            target = path.join(dir, dot > 0 ? name.slice(0, dot) + '_' + stamp + name.slice(dot) : name + '_' + stamp);
        }
        fs.writeFileSync(target, Buffer.from(new Uint8Array(arrayBuffer)));
        return target;
    } catch (e) { console.warn('[导出] 写入数据中心失败:', e); return ''; }
});
ipcMain.handle('native:list-banner-images', function () {
    try {
        var dir = path.resolve(__dirname, '..', '首页图片');
        var out = [];
        if (fs.existsSync(dir)) {
            fs.readdirSync(dir, { withFileTypes: true }).forEach(function (en) {
                if (!en.isFile()) return;
                var ext = String(en.name).split('.').pop().toLowerCase();
                if (['png','jpg','jpeg','gif','webp','bmp'].indexOf(ext) < 0) return;
                var st = fs.statSync(path.join(dir, en.name));
                out.push({ name: en.name, size: st.size, mtime: st.mtime ? st.mtime.toISOString() : null });
            });
        }
        out.sort(function (a, b) { return String(b.mtime || '').localeCompare(String(a.mtime || '')); });
        return { dir: dir, files: out };
    } catch (e) { return { dir: '', files: [] }; }
});

function windowStateFile() { return path.join(app.getPath('userData'), 'window-state.json'); }
function loadWindowState() {
    try {
        var s = JSON.parse(fs.readFileSync(windowStateFile(), 'utf8'));
        if (s && typeof s.width === 'number' && typeof s.height === 'number') return s;
    } catch (e) {}
    return null;
}
function saveWindowState() {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try {
        var b = mainWindow.getNormalBounds ? mainWindow.getNormalBounds() : mainWindow.getBounds();
        fs.writeFileSync(windowStateFile(), JSON.stringify({ width: b.width, height: b.height, x: b.x, y: b.y }));
    } catch (e) {}
}

function createWindow() {
    var wa = screen.getPrimaryDisplay().workAreaSize;
    var saved = loadWindowState();
    var w = saved && saved.width ? saved.width : Math.round(wa.width * 0.86);
    var h = saved && saved.height ? saved.height : Math.round(wa.height * 0.88);
    w = Math.max(1024, Math.min(w, wa.width));
    h = Math.max(640, Math.min(h, wa.height));
    mainWindow = new BrowserWindow({
        width: w, height: h,
        x: saved && typeof saved.x === 'number' ? saved.x : undefined,
        y: saved && typeof saved.y === 'number' ? saved.y : undefined,
        minWidth: 1024, minHeight: 640, show: false, backgroundColor: themeBgColor(),
        title: '政教处管理系统', frame: false,
        icon: loadAppIcon(),
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false, contextIsolation: true, sandbox: false, webSecurity: true
        }
    });
    mainWindow.loadFile(path.join(__dirname, '..', 'index.html'));
    mainWindow.once('ready-to-show', function () {
        // 启动即满屏：先最大化再显示，避免"先小窗再撑开"的跳动
        try { mainWindow.maximize(); } catch (e) {}
        mainWindow.show();
    });
    var timer = null;
    function schedule() { if (timer) clearTimeout(timer); timer = setTimeout(saveWindowState, 600); }
    mainWindow.on('resize', schedule);
    mainWindow.on('move', schedule);
    mainWindow.on('close', saveWindowState);
    mainWindow.on('closed', function () { mainWindow = null; });
    mainWindow.webContents.setWindowOpenHandler(function () { return { action: 'deny' }; });
    mainWindow.webContents.on('will-navigate', function (e, url) { if (url.indexOf('file://') !== 0) e.preventDefault(); });
    Menu.setApplicationMenu(null);
}

/* ===== 旧版系统标题栏（设置 / 关于应用）与系统弹窗 ===== */
// 旧版「关于应用 / 数据中心设置 / 数据恢复」由原生窗口承载；
// 这里改为在主窗口内发消息显示卡片弹层，避免无边框子窗口渲染挂起导致空白。
function openSysDialog(kind) {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('sys:dialog', kind);
}
function snapshotList() {
    var out = [];
    var term = normalizeTerm(localTerm());
    var backupDir = path.join(dataCenter(), term, '数据备份');
    var cur = path.join(backupDir, '数据备份.json');
    if (fs.existsSync(cur)) out.push({ path: cur, name: path.basename(cur), kind: '当前最新' });
    var snap = path.join(backupDir, '历史快照');
    try {
        fs.readdirSync(snap).filter(function (n) { return /\.json$/i.test(n); }).forEach(function (n) {
            var full = path.join(snap, n);
            var kind = /^误删前_/.test(n) ? '误删前保护点' : /^恢复前_/.test(n) ? '恢复前存档'
                : /^退出前_/.test(n) ? '上次退出' : /^每日_/.test(n) ? '每日存档' : '自动快照';
            var st = fs.statSync(full);
            var count = '';
            try { var j = JSON.parse(fs.readFileSync(full, 'utf8')); count = String(Object.keys(j.data || j || {}).length); } catch (e) {}
            out.push({ path: full, name: n, kind: kind, size: st.size, mtime: st.mtime.toISOString(), count: count });
        });
    } catch (e) {}
    out.sort(function (a, b) { return String(b.mtime || '').localeCompare(String(a.mtime || '')); });
    return out;
}

ipcMain.handle('sys:window', function (evt, act) {
    var win = BrowserWindow.fromWebContents(evt.sender) || mainWindow;
    if (!win || win.isDestroyed()) return false;
    try {
        if (act === 'min') win.minimize();
        else if (act === 'max') { if (win.isMaximized()) win.unmaximize(); else win.maximize(); }
        else if (act === 'close') win.close();
    } catch (e) { return false; }
    return true;
});
// 窗口底色跟随主题：翻页时新页面首帧尚未绘制，露出的就是窗口背景色，
// 原来是写死的浅灰 #f5f6fa，深色主题下每次点模块都会白闪一下。
function themeBgFile() { return path.join(app.getPath('userData'), 'theme-bg.json'); }
function themeBgColor() {
    try {
        var j = JSON.parse(fs.readFileSync(themeBgFile(), 'utf8'));
        if (/^#[0-9a-fA-F]{6}$/.test(String(j.bg || ''))) return j.bg;
    } catch (e) {}
    return '#fafafa';
}
ipcMain.on('theme:bg', function (_evt, color) {
    color = String(color || '');
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return;
    try { fs.writeFileSync(themeBgFile(), JSON.stringify({ bg: color })); } catch (e) {}
    if (mainWindow && !mainWindow.isDestroyed()) {
        try { mainWindow.setBackgroundColor(color); } catch (e) {}
    }
});
ipcMain.handle('sys:settings-menu', function (evt) {
    var win = BrowserWindow.fromWebContents(evt.sender) || mainWindow;
    Menu.buildFromTemplate([
        { label: '数据与导出位置…', click: function () { openSysDialog('settings'); } },
        { label: '数据恢复…', click: function () { openSysDialog('restore'); } },
        { type: 'separator' },
        { label: '打开数据目录', click: function () { shell.openPath(dataCenter()); } }
    ]).popup({ window: win });
    return true;
});
ipcMain.handle('sys:open', function (_evt, kind) { openSysDialog(kind); return true; });
ipcMain.handle('sys:get-center', function () { return { center: dataCenter(), term: normalizeTerm(localTerm()) }; });
ipcMain.handle('sys:pick-folder', async function (evt) {
    var win = BrowserWindow.fromWebContents(evt.sender);
    var r = await dialog.showOpenDialog(win, { title: '选择数据中心位置', properties: ['openDirectory'], defaultPath: dataCenter() });
    return (!r.canceled && r.filePaths && r.filePaths[0]) ? r.filePaths[0] : '';
});
ipcMain.handle('sys:set-center', function (_evt, dir) {
    try {
        if (!dir || !fs.existsSync(dir)) return { ok: false, msg: '目录不存在' };
        saveConfig(dir);
        ensureTermFolders(normalizeTerm(localTerm()));
        return { ok: true, center: dataCenter() };
    } catch (e) { return { ok: false, msg: String(e.message || e) }; }
});
ipcMain.handle('sys:snapshots', function () { return snapshotList(); });
ipcMain.handle('sys:restore', function (_evt, file) {
    try {
        if (!file || !fs.existsSync(file)) return { ok: false, msg: '快照文件不存在' };
        var sys = systemDataDir();
        var cur = path.join(sys, 'backup.json');
        var snap = path.join(dataCenter(), normalizeTerm(localTerm()), '数据备份', '历史快照');
        fs.mkdirSync(snap, { recursive: true });
        if (fs.existsSync(cur)) {
            var d = new Date(), stamp = d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2)
                + '-' + ('0' + d.getHours()).slice(-2) + ('0' + d.getMinutes()).slice(-2) + ('0' + d.getSeconds()).slice(-2);
            fs.copyFileSync(cur, path.join(snap, '恢复前_' + stamp + '.json'));
        }
        var text = fs.readFileSync(file, 'utf8');
        var obj = JSON.parse(text);
        fs.writeFileSync(cur, JSON.stringify(obj), 'utf8');
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.reload();
        return { ok: true };
    } catch (e) { return { ok: false, msg: String(e.message || e) }; }
});
ipcMain.handle('sys:open-folder', function (_evt, p) { try { return shell.openPath(p || dataCenter()); } catch (e) { return false; } });
ipcMain.handle('sys:close', function (evt) { var w = BrowserWindow.fromWebContents(evt.sender); if (w) w.close(); return true; });

function createTray() {
    try {
        var img = trayIcon();
        if (img.isEmpty()) { console.warn('[托盘] 图标加载失败:', appIconPath()); return; }
        tray = new Tray(img);
        tray.setToolTip('政教处管理系统');
        tray.setContextMenu(Menu.buildFromTemplate([
            { label: '打开主界面', click: function () { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } else createWindow(); } },
            { label: '打开数据目录', click: function () { shell.openPath(dataCenter()); } },
            { type: 'separator' },
            { label: '退出', click: function () { app.quit(); } }
        ]));
    } catch (e) { console.warn('[托盘] 初始化失败:', e); }
}

app.whenReady().then(function () {
    ensureTermFolders(localTerm());
    createWindow();
    createTray();
    app.on('activate', function () { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', function () { if (process.platform !== 'darwin') app.quit(); });
'''

PRELOAD_JS = r'''/** electron/preload.js  受限原生桥（含数据中心能力） */
var { contextBridge, ipcRenderer } = require('electron');
var fs = require('fs');
var path = require('path');
var https = require('https');
var http = require('http');

function projectRoot() { return path.resolve(__dirname, '..'); }
function backupPath() {
    try { return ipcRenderer.sendSync('native:get-data-paths').backupFile; }
    catch (e) { return path.join(projectRoot(), 'backup.json'); }
}
function safeProjectPath(relPath) {
    if (typeof relPath !== 'string' || !relPath) return null;
    var normalized = relPath.replace(/\\/g, '/');
    if (normalized.indexOf('\0') >= 0 || normalized.indexOf('..') >= 0) return null;
    if (/^[a-zA-Z]:/.test(normalized) || normalized.charAt(0) === '/') return null;
    var abs = path.resolve(projectRoot(), normalized);
    if (abs.indexOf(projectRoot()) !== 0) return null;
    return abs;
}
function isBackupFile(p) {
    try {
        var abs = path.resolve(String(p));
        var dir = path.dirname(path.resolve(backupPath()));
        if (abs.indexOf(dir + path.sep) !== 0) return false;
        var n = path.basename(abs);
        // backup.json 主备份 + backup-blobs.json 附件旁路包，均限制在 .系统数据 目录内
        return n === 'backup.json' || n === 'backup-blobs.json';
    } catch (e) { return false; }
}
function backupDir() { try { return path.dirname(path.resolve(backupPath())); } catch (e) { return ''; } }
var MIME = { png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', gif:'image/gif', webp:'image/webp', bmp:'image/bmp' };
var __photoCache = {};   /* 证件照 dataURL 缓存：列表里反复渲染同一张图不重复读盘 */
function httpGetText(rawUrl, timeoutMs, depth) {
    depth = depth || 0;
    return new Promise(function (resolve, reject) {
        if (depth > 3) return reject(new Error('重定向过多'));
        var target;
        try { target = new URL(String(rawUrl)); } catch (e) { return reject(new Error('无效网址')); }
        if (target.protocol !== 'http:' && target.protocol !== 'https:') return reject(new Error('仅支持 http/https'));
        var lib = target.protocol === 'https:' ? https : http;
        var req = lib.get({
            protocol: target.protocol, hostname: target.hostname, port: target.port || (target.protocol === 'https:' ? 443 : 80),
            path: target.pathname + (target.search || ''),
            headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'zh-CN,zh;q=0.9' }
        }, function (res) {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                var next;
                try { next = new URL(res.headers.location, target).toString(); } catch (e) { return reject(new Error('重定向地址无效')); }
                httpGetText(next, timeoutMs, depth + 1).then(resolve, reject);
                return;
            }
            var chunks = [];
            res.on('data', function (c) { chunks.push(c); });
            res.on('end', function () { resolve(Buffer.concat(chunks).toString('utf8')); });
        });
        req.setTimeout(timeoutMs || 5000, function () { req.destroy(new Error('请求超时')); });
        req.on('error', reject);
    });
}

contextBridge.exposeInMainWorld('NativeBridge', {
    isElectron: true,
    saveFile: function (fileName, arrayBuffer) { return ipcRenderer.invoke('native:save-file', fileName, arrayBuffer); },
    readImageDataUrl: function (relPath) {
        try {
            var abs = safeProjectPath(relPath);
            if (!abs || !fs.existsSync(abs)) return '';
            var ext = path.extname(abs).slice(1).toLowerCase();
            return 'data:' + (MIME[ext] || ('image/' + ext)) + ';base64,' + fs.readFileSync(abs).toString('base64');
        } catch (e) { return ''; }
    },
    /** 证件照：数据中心按姓名自动查找，命中返回 dataURL（找不到返回空串） */
    findPhoto: function (kind, name, term) {
        try {
            var key = String(kind || '') + '|' + String(name || '') + '|' + String(term || '');
            if (Object.prototype.hasOwnProperty.call(__photoCache, key)) return __photoCache[key];
            var abs = ipcRenderer.sendSync('native:find-photo', kind, name, term);
            var url = '';
            if (abs && fs.existsSync(abs)) {
                var ext = path.extname(abs).slice(1).toLowerCase();
                url = 'data:' + (MIME[ext] || ('image/' + ext)) + ';base64,' + fs.readFileSync(abs).toString('base64');
            }
            __photoCache[key] = url;
            return url;
        } catch (e) { return ''; }
    },
    photoDir: function (term, kind) {
        try { return ipcRenderer.sendSync('native:get-data-paths', term).termDir; } catch (e) { return ''; }
    },
    getBackupPath: backupPath,
    getBackupDir: backupDir,
    readTextFile: function (filePath) {
        try { if (!isBackupFile(filePath) || !fs.existsSync(filePath)) return null; return fs.readFileSync(filePath, 'utf8'); }
        catch (e) { return null; }
    },
    writeTextFile: function (filePath, text) {
        try { if (!isBackupFile(filePath)) return false; fs.writeFileSync(filePath, String(text), 'utf8'); return true; }
        catch (e) { return false; }
    },
    fileInfo: function (filePath) {
        try {
            if (!isBackupFile(filePath) || !fs.existsSync(filePath)) return { exists:false, size:0, mtime:null };
            var st = fs.statSync(filePath);
            return { exists:true, size:st.size, mtime:st.mtime ? st.mtime.toISOString() : null };
        } catch (e) { return { exists:false, size:0, mtime:null }; }
    },
    httpGet: function (url, timeoutMs) { return httpGetText(url, timeoutMs, 0); },
    listBannerImages: function () { return ipcRenderer.invoke('native:list-banner-images'); },
    readBannerImage: function (name) {
        try {
            var safe = String(name || '').replace(/[\\/:*?"<>|]/g, '_');
            if (!safe) return '';
            var abs = path.join(projectRoot(), '首页图片', safe);
            if (!fs.existsSync(abs)) return '';
            var ext = path.extname(abs).slice(1).toLowerCase();
            return 'data:' + (MIME[ext] || ('image/' + ext)) + ';base64,' + fs.readFileSync(abs).toString('base64');
        } catch (e) { return ''; }
    },
    getDataPaths: function (term) { return ipcRenderer.sendSync('native:get-data-paths', term); },
    ensureTermFolders: function (term) { return ipcRenderer.invoke('native:ensure-term-folders', term); },
    openDataDir: function () { return ipcRenderer.invoke('native:open-data-dir'); },
    saveExport: function (fileName, arrayBuffer, moduleKey) { return ipcRenderer.invoke('native:save-export', fileName, arrayBuffer, moduleKey); },
    // 旧版系统标题栏（设置 / 关于应用）能力
    winControl: function (act) { return ipcRenderer.invoke('sys:window', act); },
    settingsMenu: function () { return ipcRenderer.invoke('sys:settings-menu'); },
    openSys: function (kind) { return ipcRenderer.invoke('sys:open', kind); },
    getCenter: function () { return ipcRenderer.invoke('sys:get-center'); },
    pickFolder: function () { return ipcRenderer.invoke('sys:pick-folder'); },
    setCenter: function (dir) { return ipcRenderer.invoke('sys:set-center', dir); },
    snapshots: function () { return ipcRenderer.invoke('sys:snapshots'); },
    restore: function (file) { return ipcRenderer.invoke('sys:restore', file); },
    openFolder: function (p) { return ipcRenderer.invoke('sys:open-folder', p); },
    onSysDialog: function (cb) { ipcRenderer.on('sys:dialog', function (_e, kind) { cb(kind); }); },
    // 「设置」菜单里的「系统设置…」：主进程通知渲染进程跳转
    onSysNav: function (cb) { ipcRenderer.on('sys:navigate', function (_e, page) { cb(page); }); },
    // 让窗口底色跟随当前主题，翻页不留白闪
    setThemeBg: function (color) { try { ipcRenderer.send('theme:bg', color); } catch (e) { } }
});
'''

LOGIN_HTML = '''<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>登录 - 政教处管理系统</title>
<script src="assets/js/theme-boot.js"></script>
<link href="assets/lib/bootstrap.min.css" rel="stylesheet">
<link href="assets/lib/bootstrap-icons.css" rel="stylesheet">
<link href="assets/css/legacy-shell.css" rel="stylesheet">
<link rel="icon" type="image/png" href="tupian/xuexiaoLOGO.png">
</head>
<body>
<div id="app-loading" style="position:fixed;inset:0;background:#f5f6fa;display:flex;align-items:center;justify-content:center;z-index:99999;font-size:16px;color:#888;">加载中…</div>
<div id="app"></div>
<script src="assets/lib/jquery.min.js"></script>
<script src="assets/lib/bootstrap.bundle.min.js"></script>
<script src="assets/js/common.js"></script>
<script src="assets/js/legacy-auth.js"></script>
<script src="assets/js/pages/login.js"></script>
<script src="assets/js/legacy-boot.js"></script>
<script src="assets/js/legacy-sysmodal.js"></script>
</body>
</html>
'''

# 旧版 C# 外壳自绘的 32px 标题栏：左「设置 / 关于应用」，右「— □ ✕」
# 标题栏 DOM 与样式已在构建时静态写入页面（首帧就有，翻页不再闪一下），
# 这里只负责绑事件；万一某页没带静态 DOM，再按老逻辑补一个兜底。
TITLEBAR_JS = r'''(function () {
    'use strict';
    var B = window.NativeBridge || {};
    var bar = document.getElementById('sjTitleBar');
    if (!B.winControl) {
        // 非 Electron 环境（浏览器预览）不显示这条自绘栏
        if (bar) bar.parentNode.removeChild(bar);
        document.documentElement.classList.remove('sj-shell');
        return;
    }
    if (!bar) {
        var logo = location.pathname.indexOf('/pages/') > -1 ? '../政教处.ico' : '政教处.ico';
        var box = document.createElement('div');
        box.innerHTML = __TITLEBAR_DOM__.replace('__LOGO__', logo);
        bar = box.firstElementChild;
        document.body.insertBefore(bar, document.body.firstChild);
        document.body.classList.add('sj-has-titlebar');
    }
    if (bar.getAttribute('data-bound')) return;
    bar.setAttribute('data-bound', '1');
    // 「设置」：页面内卡片菜单（和「关于应用」同一风格），不用系统原生右键菜单
    var menu = null;
    function closeMenu() {
        if (!menu) return;
        if (menu.parentNode) menu.parentNode.removeChild(menu);
        menu = null;
        document.removeEventListener('mousedown', onDocDown, true);
        document.removeEventListener('keydown', onDocKey, true);
    }
    function onDocDown(e) { if (menu && !menu.contains(e.target)) closeMenu(); }
    function onDocKey(e) { if (e.key === 'Escape') closeMenu(); }
    function openSettings(anchor) {
        if (menu) { closeMenu(); return; }
        menu = document.createElement('div');
        menu.className = 'sj-set-menu';
        menu.innerHTML =
            '<button type="button" class="sj-set-item" data-mi="center">数据与导出位置…</button>'
            + '<button type="button" class="sj-set-item" data-mi="restore">数据恢复…</button>'
            + '<i class="sj-set-sep"></i>'
            + '<button type="button" class="sj-set-item" data-mi="open">打开数据目录</button>';
        document.body.appendChild(menu);
        var r = anchor.getBoundingClientRect();
        var w = menu.offsetWidth || 198;
        var left = Math.min(r.left, Math.max(8, window.innerWidth - w - 8));
        menu.style.left = Math.round(left) + 'px';
        menu.style.top = Math.round(r.bottom + 4) + 'px';
        menu.addEventListener('click', function (e) {
            var it = e.target.closest('[data-mi]'); if (!it) return;
            var k = it.getAttribute('data-mi');
            closeMenu();
            if (k === 'center') B.openSys('settings');
            else if (k === 'restore') B.openSys('restore');
            else if (k === 'open') {
                if (B.getCenter) B.getCenter().then(function (d) { if (d && d.center) B.openFolder(d.center); });
                else if (B.openDataDir) B.openDataDir();
            }
        });
        setTimeout(function () {
            document.addEventListener('mousedown', onDocDown, true);
            document.addEventListener('keydown', onDocKey, true);
        }, 0);
    }
    bar.addEventListener('click', function (e) {
        var b = e.target.closest('[data-act]'); if (!b) return;
        var a = b.getAttribute('data-act');
        if (a === 'settings') openSettings(b);
        else if (a === 'about') { closeMenu(); B.openSys('about'); }
        else { closeMenu(); B.winControl(a); }
    });
    bar.addEventListener('dblclick', function (e) {
        if (!e.target.closest('[data-act]')) B.winControl('max');
    });
    // 「设置」菜单 →「系统设置…」：主进程发过页面名，这里做站内跳转
    if (B.onSysNav) {
        B.onSysNav(function (page) {
            if (!page) return;
            var inPages = location.pathname.indexOf('/pages/') > -1;
            location.href = (inPages ? '' : 'pages/') + page;
        });
    }
})();
'''

# 首帧显隐控制：页面带 html.sj-hiding 时 body 不可见，等外壳（顶栏/登录卡片）
# 真正渲染好再摘掉，避免翻页时先闪一帧「只有标题栏、内容空白」。
# 旧系统把全局 _sysAlert / askConfirm 写在一个 <script src="xlsx.bundle.js"> 标签的内联体里；
# 按 HTML 规范，带 src 的 script 会忽略内联内容，所以这两个函数其实从未定义。
# 名册批量删除、通知删除等都 await askConfirm(...)，于是抛 ReferenceError，表现为「点了没反应」。
GLOBAL_CONFIRM_JS = r'''
/* 全局提示/确认（补回旧版被忽略的内联定义） */
(function () {
    'use strict';
    if (typeof window._sysAlert !== 'function') {
        window._sysAlert = function (msg) {
            try { if (window.SJ && SJ.Utils && SJ.Utils.alert) { SJ.Utils.alert(msg, 'error'); return; } } catch (e) { }
            window.alert(msg);
        };
    }
    if (typeof window.askConfirm !== 'function') {
        window.askConfirm = function (msg, title) {
            try {
                if (window.SJ && SJ.Utils && SJ.Utils.confirm) {
                    return new Promise(function (resolve) {
                        SJ.Utils.confirm(msg, function () { resolve(true); }, function () { resolve(false); }, title);
                    });
                }
            } catch (e) { }
            return Promise.resolve(window.confirm(msg));
        };
    }
})();
'''

SHELL_BOOT_JS = r'''/* 页面切换反馈：点击站内链接立刻出现顶部细进度条。
   切页是多文档跳转，新页面要 200~300ms 才绘制，这段时间没有视觉反馈，
   看起来像"点了没反应"。这里只做提示，不拦截跳转。 */
(function () {
    var ID = 'sjNavHint';
    function ensure() {
        var el = document.getElementById(ID);
        if (el) return el;
        var st = document.createElement('style');
        st.textContent = '#' + ID + '{position:fixed;left:0;right:0;top:32px;height:2px;z-index:2147483000;pointer-events:none;opacity:0;transition:opacity .1s linear}'
            + '#' + ID + '.on{opacity:1}'
            + '#' + ID + ' i{display:block;height:100%;width:35%;background:var(--ds-accent,#b08d57);border-radius:2px;animation:sjNavRun .9s ease-in-out infinite}'
            + '@keyframes sjNavRun{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}';
        (document.head || document.documentElement).appendChild(st);
        el = document.createElement('div');
        el.id = ID;
        el.innerHTML = '<i></i>';
        (document.body || document.documentElement).appendChild(el);
        return el;
    }
    document.addEventListener('click', function (e) {
        var t = e.target;
        var a = (t && t.closest) ? t.closest('a[href]') : null;
        if (!a) return;
        if (a.target === '_blank' || a.hasAttribute('download')) return;
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
        var href = a.getAttribute('href') || '';
        if (!/\.html(\?|#|$)/i.test(href)) return;
        if (/^(https?:|mailto:|javascript:)/i.test(href)) return;
        try { ensure().classList.add('on'); } catch (err) { }
    }, true);
    window.addEventListener('pageshow', function () {
        var el = document.getElementById(ID);
        if (el) el.classList.remove('on');
    });
})();

(function () {
    'use strict';
    var d = document.documentElement;
    if (!d.classList.contains('sj-hiding')) return;
    var done = false, mo = null;
    function ready() {
        if (document.querySelector('.page-topbar')) return true;
        var app = document.getElementById('app');
        return !!(app && (app.querySelector('.login-wrap') || app.querySelector('.admin-layout')));
    }
    function show() {
        if (done) return;
        done = true;
        d.classList.remove('sj-hiding');
        if (mo) { try { mo.disconnect(); } catch (e) { } }
    }
    // 用 DOM 变更监听（不依赖 rAF：窗口被遮挡/后台时 rAF 会被暂停，导致一直不显示）
    mo = new MutationObserver(function () { if (ready()) setTimeout(show, 0); });
    mo.observe(document.documentElement, { childList: true, subtree: true });
    if (document.readyState !== 'loading' && ready()) setTimeout(show, 0);
    setTimeout(show, 500);   // 兜底：脚本异常也放出来
})();
'''

# 系统弹窗：关于应用 / 数据中心设置 / 数据恢复（旧版 NiceHost 卡片风格）
SYS_MODAL_JS = r'''(function () {
    'use strict';
    var B = window.NativeBridge || {};
    if (!B.onSysDialog) return;
    var CSS = '.sjsys-mask{position:fixed;inset:0;background:rgba(6,10,18,.55);z-index:2147483000;display:flex;align-items:center;justify-content:center;}'
        + '.sjsys-card{width:620px;max-width:92vw;height:480px;max-height:88vh;background:var(--ds-bg-elev-1,#fff);border:1px solid var(--ds-line,#e6ebf2);border-radius:12px;overflow:hidden;'
        + 'box-shadow:var(--ds-sh-3,0 24px 70px rgba(0,0,0,.32));display:flex;flex-direction:column;font-family:"Microsoft YaHei",sans-serif;font-size:13px;color:var(--ds-text,#3c485a);}'
        + '.sjsys-bar{height:40px;background:var(--ds-accent,#2f6fbb);color:var(--ds-accent-ink,#fff);display:flex;align-items:center;padding:0 14px;font-size:14px;font-weight:600;flex:none;}'
        + '.sjsys-bar span{flex:1;}.sjsys-bar button{border:0;background:transparent;color:inherit;font-size:18px;cursor:pointer;width:34px;height:34px;border-radius:6px;}'
        + '.sjsys-bar button:hover{background:rgba(255,255,255,.2);}'
        + '.sjsys-body{padding:18px 26px 12px;flex:1;overflow:auto;}'
        + '.sjsys-body h1{font-size:22px;color:var(--ds-text,#1e406e);margin:0 0 4px;}'
        + '.sjsys-sub{color:var(--ds-text-3,#788494);font-size:12px;margin-bottom:12px;}'
        + '.sjsys-desc{line-height:1.8;margin-bottom:10px;}.sjsys-body hr{border:0;border-top:1px solid var(--ds-divider,#e8edf4);margin:12px 0;}'
        + '.sjsys-row{display:flex;margin:10px 0;line-height:1.7;}.sjsys-row b{color:var(--ds-accent-text,#2f6fbb);width:100px;flex:none;}.sjsys-row span{flex:1;}'
        + '.sjsys-muted{color:var(--ds-text-3,#96a0af);font-size:11px;margin-top:6px;}'
        + '.sjsys-foot{height:56px;border-top:1px solid var(--ds-line,#eef1f6);display:flex;align-items:center;justify-content:flex-end;gap:10px;padding:0 22px;flex:none;}'
        + '.sjsys-btn{border:1px solid var(--ds-line-2,#d8e0ea);background:var(--ds-bg-elev-2,#f3f6fa);color:var(--ds-text-2,#46525e);font:12px "Microsoft YaHei";padding:7px 18px;border-radius:6px;cursor:pointer;}'
        + '.sjsys-btn:hover{background:var(--ds-bg-hover,#e6edf6);}.sjsys-btn.pri{background:var(--ds-accent,#2f6fbb);border-color:var(--ds-accent,#2f6fbb);color:var(--ds-accent-ink,#fff);}.sjsys-btn.pri:hover{filter:brightness(1.08);}'
        + '.sjsys-input{width:100%;padding:8px 10px;border:1px solid var(--ds-input-border,#d8e0ea);border-radius:6px;background:var(--ds-input-bg,#f8fafd);font:12px "Microsoft YaHei";color:var(--ds-text,#3c485a);box-sizing:border-box;}'
        + '.sjsys-table{width:100%;border-collapse:collapse;font-size:12px;}'
        + '.sjsys-table th,.sjsys-table td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--ds-line,#eef1f6);}'
        + '.sjsys-table th{color:var(--ds-text-3,#788494);font-weight:600;background:var(--ds-table-head-bg,#fafbfd);}'
        + '.sjsys-table tr.sel td{background:var(--ds-accent-wash,#eaf3ff);}.sjsys-table tr:hover td{background:var(--ds-bg-hover,#f4f8ff);cursor:pointer;}'
        + '.sjsys-tip{color:var(--ds-text-3,#788494);font-size:12px;margin-bottom:8px;}.sjsys-empty{color:var(--ds-text-3,#96a0af);padding:24px;text-align:center;}';
    var TITLES = { about: '关于应用', settings: '数据中心设置', restore: '数据恢复' };
    var mask = null, body = null, foot = null, barTitle = null;
    function btn(text, pri, fn) {
        var b = document.createElement('button'); b.className = 'sjsys-btn' + (pri ? ' pri' : ''); b.textContent = text;
        b.onclick = fn; foot.appendChild(b); return b;
    }
    function close() { if (mask && mask.parentNode) mask.parentNode.removeChild(mask); mask = null; }
    function show(kind) {
        close();
        var st = document.getElementById('sjsys-css');
        if (!st) { st = document.createElement('style'); st.id = 'sjsys-css'; st.textContent = CSS; document.head.appendChild(st); }
        mask = document.createElement('div'); mask.className = 'sjsys-mask';
        mask.innerHTML = '<div class="sjsys-card"><div class="sjsys-bar"><span id="sjsys-title"></span>'
            + '<button type="button" id="sjsys-x">✕</button></div><div class="sjsys-body"></div><div class="sjsys-foot"></div></div>';
        document.body.appendChild(mask);
        body = mask.querySelector('.sjsys-body'); foot = mask.querySelector('.sjsys-foot');
        barTitle = document.getElementById('sjsys-title');
        barTitle.textContent = TITLES[kind] || '政教处管理系统';
        document.getElementById('sjsys-x').onclick = close;
        mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
        if (kind === 'about') renderAbout();
        else if (kind === 'settings') renderSettings();
        else renderRestore();
    }
    function renderAbout() {
        body.innerHTML = '<h1>政教处管理系统</h1><div class="sjsys-sub">德育与政教管理 · 单机桌面版</div>'
            + '<div class="sjsys-desc">面向学校政教处的一体化管理工具，覆盖德育量化、宿舍、值周、班主任与物资台账。<br>本机运行，数据不上传，打开即用。</div><hr>'
            + '<div class="sjsys-row"><b>功能涵盖</b><span>德育量化与政教管理、宿舍与值周安排、<br>班主任与台账、师生名册与学籍档案。</span></div>'
            + '<div class="sjsys-row"><b>数据与文件</b><span>按学期自动建项目文件夹；导出自动归类，模板覆盖下载；<br>数据自动备份，误删可回滚到历史时点。</span></div>'
            + '<div class="sjsys-muted" id="sjsys-center">数据位置：</div><div class="sjsys-muted">政教处管理系统 · 本地版</div>';
        btn('知道了', true, close);
        if (B.getCenter) B.getCenter().then(function (r) {
            var el = document.getElementById('sjsys-center');
            if (r && el) el.textContent = '数据位置：' + r.center;
        });
    }
    function renderSettings() {
        body.innerHTML = '<div style="font-size:13px;font-weight:700;color:var(--ds-text,#374252);margin-bottom:8px;">数据中心位置</div>'
            + '<div style="display:flex;gap:8px;"><input type="text" class="sjsys-input" id="sjsys-input" readonly>'
            + '<button class="sjsys-btn" id="sjsys-pick" style="flex:none;">更改…</button></div>'
            + '<div class="sjsys-muted" style="margin-top:12px;line-height:1.8;">系统数据、学期项目文件夹、导出文件与历史快照均存放于此。<br>更改后新数据写入新位置，原位置文件不会移动。</div>';
        var pending = '';
        if (B.getCenter) B.getCenter().then(function (r) {
            if (r) { pending = r.center; document.getElementById('sjsys-input').value = r.center; }
        });
        document.getElementById('sjsys-pick').onclick = function () {
            if (!B.pickFolder) return;
            B.pickFolder().then(function (p) { if (p) { pending = p; document.getElementById('sjsys-input').value = p; } });
        };
        btn('取消', false, close);
        btn('保存', true, function () {
            if (!B.setCenter || !pending) { close(); return; }
            B.setCenter(pending).then(function (r) { if (r && !r.ok) alert(r.msg || '保存失败'); else close(); });
        });
    }
    function renderRestore() {
        body.innerHTML = '<div class="sjsys-tip">选择一个时间点，把系统数据恢复到那一刻。恢复前当前状态会自动另存。</div>'
            + '<table class="sjsys-table"><thead><tr><th>时间</th><th>类型</th><th>数据条数</th><th>大小</th></tr></thead><tbody id="sjsys-list"></tbody></table>'
            + '<div class="sjsys-empty" id="sjsys-empty" style="display:none;">暂无历史快照，系统运行一会儿后会自动生成。</div>'
            + '<div class="sjsys-muted">红色为数据大幅减少时自动保留的恢复点，不会被自动清理。</div>';
        var selected = null, rows = [];
        function render(items) {
            var tb = document.getElementById('sjsys-list'); if (!tb) return;
            tb.innerHTML = ''; rows = [];
            document.getElementById('sjsys-empty').style.display = items.length ? 'none' : 'block';
            items.forEach(function (it) {
                var tr = document.createElement('tr');
                var t = String(it.mtime || '').replace('T', ' ').slice(0, 19);
                tr.innerHTML = '<td>' + t + '</td><td>' + it.kind + '</td><td>' + (it.count || '—') + '</td><td>'
                    + (it.size ? (it.size / 1024).toFixed(1) + ' KB' : '—') + '</td>';
                if (it.kind === '误删前保护点') tr.style.color = 'var(--ds-danger,#c84637)';
                tr.onclick = function () { rows.forEach(function (x) { x.classList.remove('sel'); }); tr.classList.add('sel'); selected = it; };
                rows.push(tr); tb.appendChild(tr);
            });
        }
        if (B.snapshots) B.snapshots().then(render); else render([]);
        btn('打开所在文件夹', false, function () { if (B.openFolder) B.openFolder(''); });
        btn('取消', false, close);
        btn('恢复到此时', true, function () {
            if (!selected) { alert('请先选择一个时间点'); return; }
            if (!confirm('确定把系统数据恢复到所选时间点吗？')) return;
            if (!B.restore) return;
            B.restore(selected.path).then(function (r) { if (r && !r.ok) alert(r.msg || '恢复失败'); else close(); });
        });
    }
    B.onSysDialog(show);
})();
'''


# 旧单文件里「独立版适配」启动脚本负责调用 LoginPage.render()；
# 拆分为多文件后必须显式补回，否则 index.html 会一直停在 #app-loading 遮罩。
LOGIN_BOOT_JS = r'''(function () {
    'use strict';
    function boot() {
        try {
            // 已登录：登录后 LoginPage 会 reload 本页面，这里负责进入系统首页
            if (window.SJ && SJ.Auth) {
                try { SJ.Auth.ensureDefaultAdmin(); } catch (e) {}
                if (SJ.Auth.isLogin()) { location.replace('pages/dashboard.html'); return; }
            }
            if (window.LoginPage) window.LoginPage.render();
        } catch (e) { console.warn('[政教处] 登录页渲染失败', e); }
    }
    // 不等 SJ.onReady：登录页只依赖同步的 Store/Auth，避免 IndexedDB 初始化卡住时白屏
    if (window.jQuery) jQuery(boot);
    else document.addEventListener('DOMContentLoaded', boot);
    // 兜底：DOM 事件异常时再试一次
    setTimeout(function () {
        if (!document.querySelector('.login-wrap')) boot();
    }, 1200);
    // 存储层就绪后补做默认管理员与数据迁移（失败不影响登录页显示）
    try {
        SJ.onReady(function () {
            try { SJ.Auth.ensureDefaultAdmin(); } catch (e) {}
        });
    } catch (e) {}
})();
'''

FILESAVER_PATCH = r'''        save: function (blob, fileName) {
            // 政教处独立版：导出文件自动归入数据中心对应学期/项目文件夹
            if (ENV.isElectron && global.NativeBridge && typeof global.NativeBridge.saveExport === 'function' && global.__SJ_MODULE_KEY__) {
                return new Promise(function (resolve) {
                    try {
                        var reader = new FileReader();
                        reader.onload = function () {
                            Promise.resolve(global.NativeBridge.saveExport(fileName, reader.result, global.__SJ_MODULE_KEY__))
                                .then(function (savedPath) { resolve(!!savedPath); })
                                .catch(function () { resolve(false); });
                        };
                        reader.onerror = function () { resolve(false); };
                        reader.readAsArrayBuffer(blob);
                    } catch (e) { resolve(false); }
                });
            }
            var self = this;'''

DATA_DIR_BINDING = r'''
/* 数据中心快捷入口：顶栏「数据目录」按钮 */
$(document).on('click', '#btn-open-data-dir', function () {
    try {
        if (window.NativeBridge && typeof NativeBridge.openDataDir === 'function') NativeBridge.openDataDir();
        else if (window.SJ && SJ.Utils && SJ.Utils.toast) SJ.Utils.toast('请在桌面版中使用数据目录功能', 'info');
    } catch (e) {}
});
'''


# --------------------------------------------------------------- 外壳样式主题化
# 旧版 style.css 是浅色硬编码（#fff 卡片、#333 文字、#f0f2f5 底色）。
# 原样搬进子系统会盖住 theme.css 的令牌：切到深色/其它预设后，工作台、表格、
# 面板还是白的。生成 legacy-shell.css 时把常见色值换成 --ds-* 变量：
#   · 深色预设自动变暗，浅色预设仍是原来的浅色；
#   · 主色/激活态改跟随「强调色」，与主系统一致。
# 登录 / 注册 / 找回密码沿用旧版白卡片 + 背景图，整段跳过不改。
_SKIP_SEL = re.compile(r'login|register|forgot', re.I)

_BG_MAP = {
    '#fff': 'var(--ds-bg-elev-1)', '#ffffff': 'var(--ds-bg-elev-1)',
    '#fafafa': 'var(--ds-bg-elev-2)', '#fbfbfb': 'var(--ds-bg-elev-2)',
    '#f5f5f5': 'var(--ds-bg-elev-2)', '#f7f7f7': 'var(--ds-bg-elev-2)',
    '#f8f9fa': 'var(--ds-bg-elev-2)', '#f7f8fa': 'var(--ds-bg-elev-2)',
    '#f8fafc': 'var(--ds-bg-elev-2)', '#f5f8ff': 'var(--ds-bg-elev-2)',
    '#f7faff': 'var(--ds-bg-elev-2)', '#f5f9ff': 'var(--ds-bg-elev-2)',
    '#f2f6ff': 'var(--ds-bg-elev-2)', '#f0f7ff': 'var(--ds-bg-elev-2)',
    '#f4f8ff': 'var(--ds-bg-elev-2)', '#eef1f5': 'var(--ds-bg-elev-2)',
    '#f0f1f3': 'var(--ds-bg-elev-2)', '#f2f3f5': 'var(--ds-bg-elev-2)',
    '#ececf0': 'var(--ds-bg-elev-2)', '#f9fafb': 'var(--ds-bg-elev-2)',
    '#f0f2f5': 'var(--ds-bg)', '#f5f6fa': 'var(--ds-bg)', '#f2f4f7': 'var(--ds-bg)',
    '#eef0f3': 'var(--ds-bg-elev-3)', '#eef0f5': 'var(--ds-bg-elev-3)',
    '#e8edf3': 'var(--ds-bg-elev-3)', '#e8ecf2': 'var(--ds-bg-elev-3)',
    '#e3e8ef': 'var(--ds-bg-elev-3)', '#e3e7ee': 'var(--ds-bg-elev-3)',
    '#e5e6e9': 'var(--ds-bg-elev-3)', '#e9eef5': 'var(--ds-bg-elev-3)',
    '#001529': 'var(--ds-bg-sunken)', '#002140': 'var(--ds-bg-elev-1)',
    '#003a70': 'var(--ds-bg-hover)', '#000': 'var(--ds-bg-sunken)',
    '#1f3d6e': 'var(--ds-accent)', '#1e3c72': 'var(--ds-accent)',
    '#2a5298': 'var(--ds-accent)', '#4b6cb7': 'var(--ds-accent)',
    '#1890ff': 'var(--ds-accent)', '#1677ff': 'var(--ds-accent)',
    '#eef4ff': 'color-mix(in srgb, var(--ds-accent) 14%, var(--ds-bg-elev-1))',
    '#e6f4ff': 'color-mix(in srgb, var(--ds-accent) 15%, var(--ds-bg-elev-1))',
    '#bae0ff': 'color-mix(in srgb, var(--ds-accent) 20%, var(--ds-bg-elev-1))',
    '#c7d7fe': 'color-mix(in srgb, var(--ds-accent) 20%, var(--ds-bg-elev-1))',
    '#d6e4ff': 'color-mix(in srgb, var(--ds-accent) 18%, var(--ds-bg-elev-1))',
    '#e6ffed': 'color-mix(in srgb, var(--ds-ok) 16%, var(--ds-bg-elev-1))',
    '#fff8e1': 'color-mix(in srgb, var(--ds-warn) 18%, var(--ds-bg-elev-1))',
    '#ffd54f': 'color-mix(in srgb, var(--ds-warn) 45%, var(--ds-bg-elev-1))',
    '#ffe082': 'color-mix(in srgb, var(--ds-warn) 32%, var(--ds-bg-elev-1))',
    '#fff1f0': 'color-mix(in srgb, var(--ds-danger) 14%, var(--ds-bg-elev-1))',
    '#fff2f0': 'color-mix(in srgb, var(--ds-danger) 14%, var(--ds-bg-elev-1))',
    '#fff8f8': 'color-mix(in srgb, var(--ds-danger) 10%, var(--ds-bg-elev-1))',
    '#ffe4e4': 'color-mix(in srgb, var(--ds-danger) 20%, var(--ds-bg-elev-1))',
    '#ffe0e0': 'color-mix(in srgb, var(--ds-danger) 20%, var(--ds-bg-elev-1))',
    '#ffccc7': 'color-mix(in srgb, var(--ds-danger) 22%, var(--ds-bg-elev-1))',
}

_FG_MAP = {
    '#333': 'var(--ds-text)', '#262626': 'var(--ds-text)', '#1f1f1f': 'var(--ds-text)',
    '#000': 'var(--ds-text)', '#222': 'var(--ds-text)', '#1f2937': 'var(--ds-text)',
    '#555': 'var(--ds-text-2)', '#666': 'var(--ds-text-2)', '#444': 'var(--ds-text-2)',
    '#595959': 'var(--ds-text-2)', '#5a6e8a': 'var(--ds-text-2)',
    '#6b7280': 'var(--ds-text-2)', '#8a6d3b': 'var(--ds-text-2)',
    '#5a4100': 'var(--ds-text-2)', '#bfcbd9': 'var(--ds-text-2)',
    '#999': 'var(--ds-text-3)', '#888': 'var(--ds-text-3)', '#8c8c8c': 'var(--ds-text-3)',
    '#bfbfbf': 'var(--ds-text-3)', '#bbb': 'var(--ds-text-3)',
    '#9aa1ae': 'var(--ds-text-3)', '#adb5bd': 'var(--ds-text-3)',
    '#b8bdc9': 'var(--ds-text-3)',
    '#1890ff': 'var(--ds-accent-text)', '#1677ff': 'var(--ds-accent-text)',
    '#1677c8': 'var(--ds-accent-text)', '#40a9ff': 'var(--ds-accent-text)',
    '#0d6efd': 'var(--ds-accent-text)', '#4a90d9': 'var(--ds-accent-text)',
    '#0f5f9e': 'var(--ds-accent-text)', '#0958d9': 'var(--ds-accent-text)',
    '#0050b3': 'var(--ds-accent-text)', '#12558a': 'var(--ds-accent-text)',
    '#1f4e79': 'var(--ds-accent-text)', '#1f3d6e': 'var(--ds-accent-text)',
    '#52c41a': 'var(--ds-ok)', '#389e0d': 'var(--ds-ok)', '#15803d': 'var(--ds-ok)',
    '#ff4d4f': 'var(--ds-danger)', '#f5222d': 'var(--ds-danger)',
    '#d32f2f': 'var(--ds-danger)', '#c62828': 'var(--ds-danger)',
    '#d9363e': 'var(--ds-danger)', '#cf1322': 'var(--ds-danger)',
    '#b71c1c': 'var(--ds-danger)', '#8c1c1c': 'var(--ds-danger)',
    '#d4380d': 'var(--ds-danger)', '#fa8c16': 'var(--ds-warn)',
    '#d46b08': 'var(--ds-warn)', '#ad4e00': 'var(--ds-warn)',
    '#9a4b00': 'var(--ds-warn)', '#f0b400': 'var(--ds-warn)',
    '#722ed1': 'var(--ds-info)', '#531dab': 'var(--ds-info)',
}

_LINE_MAP = {
    '#e5e5e5': 'var(--ds-line)', '#d9d9d9': 'var(--ds-line)',
    '#e8e8e8': 'var(--ds-line)', '#f0f0f0': 'var(--ds-line)',
    '#ddd': 'var(--ds-line)', '#bfbfbf': 'var(--ds-line)',
    '#dee2e6': 'var(--ds-line)', '#e3e8ef': 'var(--ds-line)',
    '#e5e6e9': 'var(--ds-line)', '#e8edf3': 'var(--ds-line)',
    '#e8edf4': 'var(--ds-line)', '#eef1f6': 'var(--ds-line)',
    '#eef1f5': 'var(--ds-line)', '#eef0f3': 'var(--ds-line)',
    '#d8e0ea': 'var(--ds-line)', '#e0e0e0': 'var(--ds-line)',
    '#dadfe7': 'var(--ds-line)', '#cfd8e3': 'var(--ds-line-2)',
    '#d5dae4': 'var(--ds-line-2)', '#b9c8dc': 'var(--ds-line-2)',
    '#adb5bd': 'var(--ds-line-2)', '#1f2d3d': 'var(--ds-line)',
    '#001529': 'var(--ds-bg-sunken)',
    '#1f3d6e': 'var(--ds-accent)', '#1890ff': 'var(--ds-accent)',
    '#1677ff': 'var(--ds-accent)', '#0d6efd': 'var(--ds-accent)',
    '#4a90d9': 'var(--ds-accent)', '#40a9ff': 'var(--ds-accent)',
    '#1677c8': 'var(--ds-accent)', '#86b7fe': 'var(--ds-accent)',
    '#ff4d4f': 'var(--ds-danger)', '#d32f2f': 'var(--ds-danger)',
    '#52c41a': 'var(--ds-ok)',
}

# 主题化之后的收尾补丁：旧版把「值周安排」的公文纸面写死白底黑字（为了导出/打印），
# 深色主题下整块发白。沿用主题层对打印纸的做法，仅屏幕降亮度，不影响打印与导出。
# 固定外壳（32px 标题栏）样式：必须写进 legacy-shell.css 并在 HTML 里静态存在。
# 原来由 legacy-titlebar.js 在 DOMContentLoaded 时才插入 <style> + <div>，
# 每次翻页首帧都是「没有标题栏、内容顶到 0」→ 之后补上 32px，看起来就是整条顶部闪一下。
TITLEBAR_CSS = '''
/* ===== 外壳：固定标题栏（静态，首屏即生效，翻页不闪） ===== */
html.sj-shell, html.sj-shell body { overflow: hidden; }
/* 翻页首帧：外壳（顶栏 + 内容）还没渲染完，先别把半成品画出来，否则会看到
   「标题栏在、下面一片空白」闪一下。渲染完由 legacy-shell-boot.js 摘掉 sj-hiding；
   万一脚本没跑起来，CSS 动画兜底 0.6s 自动显示。 */
html.sj-hiding body { visibility: hidden; animation: sjShellShow 0s linear 600ms forwards; }
@keyframes sjShellShow { to { visibility: visible; } }
html.sj-shell body, body.sj-has-titlebar { padding-top: 32px !important; }
html.sj-shell body .admin-layout, body.sj-has-titlebar .admin-layout { height: calc(100vh - 32px) !important; }
html.sj-shell body .login-wrap, body.sj-has-titlebar .login-wrap { top: 32px; }
#sjTitleBar { position: fixed; top: 0; left: 0; right: 0; height: 32px;
  background: var(--ds-bg-elev-1, #f3f3f3); border-bottom: 1px solid var(--ds-line, #dadfe7);
  display: flex; align-items: center; z-index: 2147483647;
  -webkit-app-region: drag; user-select: none; font-family: "Microsoft YaHei", sans-serif; }
#sjTitleBar .sj-tb-logo { width: 20px; height: 20px; object-fit: contain; margin-left: 10px; margin-right: 6px; }
#sjTitleBar .sj-tb-brand { font-size: 13px; font-weight: 700; color: var(--ds-text, #283e58); padding: 0 16px 0 6px; white-space: nowrap; }
/* 按钮不能写死 32px：标题栏是 height:32px 且全局 border-box，内容盒实际只有 31px，
   按钮 32px 会向下溢出 1px，把标题栏那 1px 下边框盖成「断续的虚线」。
   用 align-self:stretch 让它严格等于内容盒高度，下边框在任何缩放比例下都是完整的一条。 */
#sjTitleBar .sj-tb-btn { -webkit-app-region: no-drag; align-self: stretch; height: auto; min-width: 74px; padding: 0 10px; border: 0;
  background: var(--ds-bg-elev-1, #f3f3f3); color: var(--ds-text-2, #2d3e55);
  font: 12px "Microsoft YaHei", sans-serif; cursor: pointer; }
#sjTitleBar .sj-tb-btn:hover { background: var(--ds-bg-hover, #e2e9f3); }
#sjTitleBar .sj-tb-spacer { flex: 1; }
#sjTitleBar .sj-tb-win { min-width: 46px; font-size: 14px; }
/* 「设置」下拉：用页面内卡片菜单，跟「关于应用」同一套主题样式，不用系统原生菜单 */
.sj-set-menu { position: fixed; min-width: 198px; padding: 6px; z-index: 2147483647;
  background: var(--ds-bg-elev-1, #fff); border: 1px solid var(--ds-line, #dfe4ec); border-radius: 10px;
  box-shadow: var(--ds-sh-3, 0 14px 36px rgba(0, 0, 0, .18)); font-family: "Microsoft YaHei", sans-serif; }
.sj-set-menu .sj-set-item { display: block; width: 100%; text-align: left; border: 0; background: transparent;
  color: var(--ds-text, #2c3a4b); font: 13px/1.4 "Microsoft YaHei", sans-serif; padding: 8px 12px;
  border-radius: 6px; cursor: pointer; }
.sj-set-menu .sj-set-item:hover { background: var(--ds-bg-hover, #eef2f8); }
.sj-set-menu .sj-set-sep { display: block; height: 1px; margin: 5px 8px; background: var(--ds-divider, #e8edf4); }
'''

# 静态标题栏 DOM：构建时写进每个页面 <body> 开头，首帧就有，不靠 JS 事后补
TITLEBAR_DOM = ('<div id="sjTitleBar">'
                '<img class="sj-tb-logo" src="__LOGO__" alt="">'
                '<span class="sj-tb-brand">政教处管理系统</span>'
                '<button type="button" class="sj-tb-btn" data-act="settings">设置</button>'
                '<button type="button" class="sj-tb-btn" data-act="about" style="min-width:90px">关于应用</button>'
                '<span class="sj-tb-spacer"></span>'
                '<button type="button" class="sj-tb-btn sj-tb-win" data-act="min">—</button>'
                '<button type="button" class="sj-tb-btn sj-tb-win" data-act="max">□</button>'
                '<button type="button" class="sj-tb-btn sj-tb-win" data-act="close">✕</button>'
                '</div>')

# 一次性主题迁移：早期构建把 ink 当默认值，一旦被写进 localStorage，
# 之后改 DEFAULTS 对老用户不生效（打开还是深色）。这里用一个版本标记，
# 首次运行清掉旧偏好（含按账号隔离的副本），回落到现在 DEFAULTS 的「白色」。
_THEME_MIGRATE_JS = r'''    /* __sjThemeMigrate：一次性把旧默认深色复位为默认（白色） */
    (function () {
        var MIG = 'sj_theme_pref_v2';
        try { if (localStorage.getItem(MIG)) return; } catch (e) { return; }
        try { localStorage.setItem(MIG, '1'); } catch (e) { }
        try {
            var kill = [], i, k;
            for (i = 0; i < localStorage.length; i++) {
                k = localStorage.key(i);
                if (k === KEY || (k && k.indexOf(KEY + ':') === 0)) kill.push(k);
            }
            for (i = 0; i < kill.length; i++) localStorage.removeItem(kill[i]);
        } catch (e) { }
        try { document.cookie = KEY + '=;path=/;max-age=0'; } catch (e) { }
    })();
'''

# 主题 → 窗口底色同步（追加到 theme-boot.js 末尾）。# 翻页时新文档的首次绘制之前，Electron 会先露窗口自身的背景色；
# 把它跟当前主题对齐，切换模块时就不会整屏白闪。
_BG_SYNC_JS = r'''

/* __sjBgSync：把当前主题底色同步给主进程（窗口背景色），避免翻页白闪 */
(function () {
    'use strict';
    var BG = {
        ink: '#0e1116', graphite: '#121416', navy: '#0b1017', wine: '#120e10',
        forest: '#0d1211', amber: '#13100c', light: '#fafafa', paper: '#fafafa'
    };
    function push() {
        try {
            if (!window.NativeBridge || !NativeBridge.setThemeBg) return;
            var t = document.documentElement.getAttribute('data-theme') || 'light';
            NativeBridge.setThemeBg(BG[t] || '#fafafa');
        } catch (e) { }
    }
    push();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', push);
    else push();
    if (window.SJThemeBoot && SJThemeBoot.apply) {
        var orig = SJThemeBoot.apply;
        SJThemeBoot.apply = function (p) { var r = orig.apply(this, arguments); push(); return r; };
    }
})();
'''

_SHELL_TAIL_CSS = '''
/* ===== 深色主题：公文纸面（值周安排等）降亮度，仅屏幕生效 ===== */@media screen {
  :root:not([data-theme="light"]):not([data-theme="paper"]) .wd-paper {
    filter: brightness(.72) contrast(.98);
  }
}

/* ===== 登录 / 注册 / 找回密码：旧版浅色卡片不随主题（保留背景图 + 白卡片） =====
 * 主题层会给 <html> 设 color-scheme:dark，原生 checkbox/select 会跟着渲染成
 * 深色实心块（登录页「记住账号」变成一块死黑）。登录体强制回退浅色原生控件，
 * checkbox 再显式画出旧版的蓝框白底 + 白勾。 */
.login-wrap, .login-wrap * { color-scheme: light; }
.login-row label { color: #555; }
.login-row input[type="checkbox"] {
  -webkit-appearance: none; appearance: none;
  width: 14px; height: 14px; flex: none; margin: 0;
  border: 1px solid #b6c2d1; border-radius: 3px;
  background: #fff; position: relative; cursor: pointer;
  transition: background .15s, border-color .15s;
}
.login-row input[type="checkbox"]:hover { border-color: #1677ff; }
.login-row input[type="checkbox"]:checked { background: #1677ff; border-color: #1677ff; }
.login-row input[type="checkbox"]:checked::after {
  content: ""; position: absolute; left: 4px; top: 1px;
  width: 4px; height: 8px; border: solid #fff; border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
.login-row input[type="checkbox"]:focus-visible { outline: 2px solid #1677ff; outline-offset: 1px; }

/* ===== 左侧导航栏（.app-sidebar 复用 ds.css 的配色与排版，这里补容器宽度/收起/折叠） =====
 * 主系统是 .app-shell 的 grid 布局，本子系统沿用 .admin-layout 的 flex 布局，
 * 所以 ds.css 里 .app-shell.is-rail 那组收起规则不会命中，需要在 .admin-layout 下重写一份。 */
.admin-layout > .app-sidebar {
    width: var(--ds-sidebar-w);
    flex: 0 0 var(--ds-sidebar-w);
    grid-column: auto;
    transition: width .16s ease, flex-basis .16s ease;
}
.admin-layout.is-rail > .app-sidebar {
    width: var(--ds-rail-w);
    flex: 0 0 var(--ds-rail-w);
}
.admin-layout.is-rail .app-sidebar-brand-text,
.admin-layout.is-rail .app-nav-label,
.admin-layout.is-rail .app-nav-group-label,
.admin-layout.is-rail .app-nav-group-arrow,
.admin-layout.is-rail .app-sidebar-footer span { display: none; }
.admin-layout.is-rail .app-nav-group-title { padding: 8px 0; justify-content: center; }
.admin-layout.is-rail .app-nav-group-title .bi { display: none; }
.admin-layout.is-rail .app-nav-link { justify-content: center; padding: 0; }
.admin-layout.is-rail .app-nav-group { margin: 0 0 4px; }
.admin-layout.is-rail .app-sidebar-brand { justify-content: center; padding: 0; }
.admin-layout.is-rail .app-sidebar-footer { justify-content: center; }
.admin-layout.is-rail .app-sidebar-nav { padding-left: 6px; padding-right: 6px; }
.admin-layout.is-rail .app-nav-group .app-nav-group-items { display: block; }

/* 分组折叠：默认收起，点标题展开（与主系统一致） */
.app-nav-group .app-nav-group-items { display: none; }
.app-nav-group.is-open .app-nav-group-items { display: block; }
.app-nav-group-title { cursor: pointer; }
.app-nav-group-arrow {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    font-size: 11px;
    color: var(--ds-text-3);
    transition: transform .16s ease;
}
.app-nav-group.is-open .app-nav-group-arrow { transform: rotate(90deg); }

/* 顶栏左侧：菜单折叠按钮 + 面包屑 */
.page-topbar .topbar-left {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: 1 1 auto;
    margin-right: 16px;
}
.page-topbar .topbar-title { min-width: 0; overflow: hidden; }
.page-topbar .app-crumb {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: var(--ds-text-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.page-topbar .ds-crumb-link { color: var(--ds-text-2); text-decoration: none; }
.page-topbar .ds-crumb-link:hover { color: var(--ds-accent-text); }
.page-topbar .ds-crumb-sep { color: var(--ds-text-3); opacity: .55; }
.page-topbar .ds-crumb-item.is-current { color: var(--ds-text); font-weight: 600; }

/* 窄屏：侧栏转抽屉 */
.app-sidebar-overlay { display: none; }
@media (max-width: 900px) {
    .admin-layout > .app-sidebar,
    .admin-layout.is-rail > .app-sidebar {
        position: fixed;
        top: 32px;
        left: 0;
        bottom: 0;
        z-index: 1200;
        width: var(--ds-sidebar-w);
        flex-basis: var(--ds-sidebar-w);
        transform: translateX(-100%);
        transition: transform .2s ease;
        box-shadow: 0 8px 30px rgba(0, 0, 0, .18);
    }
    body.sidebar-mobile-open .admin-layout > .app-sidebar { transform: none; }
    body.sidebar-mobile-open .app-sidebar-overlay {
        display: block;
        position: fixed;
        inset: 32px 0 0 0;
        z-index: 1190;
        background: rgba(15, 23, 42, .35);
    }
    .admin-layout.is-rail .app-sidebar-brand-text,
    .admin-layout.is-rail .app-nav-label,
    .admin-layout.is-rail .app-nav-group-label { display: block; }
    .admin-layout.is-rail .app-nav-link { justify-content: flex-start; padding: 0 10px; }
}

/* ===== 工具条响应式：控件按内容宽度排布，挤不下时整组换行，绝不互相覆盖 ===== */
body .panel-toolbar > .search-box,
body .panel-toolbar > .ds-toolbar-main,
body .ds-toolbar > .ds-toolbar-main {
    flex: 1 1 auto;
    flex-wrap: wrap;
    row-gap: 6px;
    max-width: 100%;
    min-width: 0;
}
body .panel-toolbar > .btn-group-action,
body .panel-toolbar > .ds-toolbar-actions,
body .ds-toolbar > .ds-toolbar-actions {
    flex: 0 1 auto;
    flex-wrap: wrap;
    justify-content: flex-start;
    margin-left: auto;
    max-width: 100%;
    min-width: 0;
}
/* Bootstrap .form-select 默认 width:100%：在按钮组里会被撑到整组宽度，把前面的按钮挤到容器外 */
body .panel-toolbar .form-select,
body .panel-toolbar .btn-group-action .form-select {
    flex: 0 0 auto;
    width: auto;
    min-width: 96px;
    max-width: 240px;
}
body .panel-toolbar .btn,
body .panel-toolbar .form-label,
body .panel-toolbar .search-box > * {
    flex: 0 0 auto;
    white-space: nowrap;
}

/* ===== 自绘标题栏 32px：抽屉/遮罩/全屏面板从内容区顶部开始，不能盖住标题栏 ===== */
html.sj-shell body .ds-drawer, html.sj-shell body .edit-drawer, html.sj-shell body .dh-drawer, html.sj-shell body .doc-drawer, html.sj-shell body .tdh-drawer,
body.sj-has-titlebar .ds-drawer, body.sj-has-titlebar .edit-drawer, body.sj-has-titlebar .dh-drawer, body.sj-has-titlebar .doc-drawer, body.sj-has-titlebar .tdh-drawer {
    top: 32px !important;
    bottom: auto !important;
    height: calc(100vh - 32px) !important;
}
html.sj-shell body .drawer-mask, html.sj-shell body .doc-mask, html.sj-shell body .tdh-modal-mask, html.sj-shell body .cr-dialog-mask,
body.sj-has-titlebar .drawer-mask, body.sj-has-titlebar .doc-mask, body.sj-has-titlebar .tdh-modal-mask, body.sj-has-titlebar .cr-dialog-mask {
    inset: 32px 0 0 0 !important;
    height: auto !important;
}
/* 教职工违纪处置「登记」面板：.tdh-modal 是 top:0/height:100vh 的全屏面板，
   原来没扣标题栏，面板自己的标题行（登记表头/保存/关闭）被窗口标题栏压住 */
html.sj-shell body .tdh-modal, body.sj-has-titlebar .tdh-modal {
    top: 32px !important;
    height: calc(100vh - 32px) !important;
}
/* 其余整屏遮罩层：顶部让出标题栏，保证窗口按钮始终可点 */
html.sj-shell body .print-preview-overlay, body.sj-has-titlebar .print-preview-overlay,
html.sj-shell body #import-review-overlay, body.sj-has-titlebar #import-review-overlay {
    top: 32px !important;
    bottom: 0 !important;
}
'''

_HEX = re.compile(r'#[0-9a-fA-F]{3,8}\b')
_DECL = re.compile(r'([-A-Za-z]+)\s*:\s*([^;{}]+)')
_RULE = re.compile(r'([^{}]+)\{([^{}]*)\}')

# 白字放在强调色/深色底上时不跟着变深，只在浅色卡片上才需要反转
_WHITE = {'#fff', '#ffffff', 'white'}


def _swap_colors(value, table):
    def one(m):
        tok = m.group(0)
        return table.get(tok.lower(), tok)
    return _HEX.sub(one, value)


def _theme_decls(body):
    """把一条规则里的浅色硬编码换成主题令牌。"""
    # 先看这条规则自己有没有铺底色：铺了 accent 就配 accent-ink，铺了表面色就配正文色
    bg_values = [m.group(2) for m in _DECL.finditer(body) if m.group(1).lower().startswith('background')]
    accent_bg = any('var(--ds-accent)' in _swap_colors(v, _BG_MAP) for v in bg_values)
    surface_bg = any('var(--ds-bg' in _swap_colors(v, _BG_MAP) for v in bg_values)

    def one(m):
        prop, val = m.group(1), m.group(2)
        low = prop.lower()
        if low.startswith('box-shadow') or low.startswith('text-shadow'):
            return m.group(0)
        if low.startswith('background'):
            new = _swap_colors(val, _BG_MAP)
            new = re.sub(r'\bwhite\b', 'var(--ds-bg-elev-1)', new, flags=re.I)
            return prop + ': ' + new
        if low in ('color', 'fill', 'stroke', 'caret-color', 'outline-color'):
            if val.strip().lower() in _WHITE:
                if accent_bg:
                    return prop + ': var(--ds-accent-ink)'
                if surface_bg:
                    return prop + ': var(--ds-text)'
            return prop + ': ' + _swap_colors(val, _FG_MAP)
        if low.startswith('border') or low == 'outline':
            return prop + ': ' + _swap_colors(val, _LINE_MAP)
        return m.group(0)

    return _DECL.sub(one, body)


def theme_tokenize(css):
    """legacy-shell.css 主题化：只改颜色，不动布局。"""
    def one(m):
        sel, body = m.group(1), m.group(2)
        if _SKIP_SEL.search(sel):
            return m.group(0)
        out = _theme_decls(body)
        # 旧版把政教管理表头刷成深蓝（#1f3d6e）。那是「表头」语义，不是强调色，
        # 统一交给表头令牌，深色/浅色下都与主系统表格一致；打印纸面保持原样。
        if re.search(r'thead\s+th', sel) and 'print' not in sel:
            out = re.sub(r'background(-color)?\s*:\s*[^;}]+', 'background: var(--ds-table-head-bg)', out)
            out = re.sub(r'(?<![-a-z])color\s*:\s*[^;}]+', 'color: var(--ds-table-head-text)', out)
        return sel + '{' + out + '}'
    return _RULE.sub(one, css)


def _write(dst, rel, text):
    p = dst / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding='utf-8')


def _scripts(old):
    return list(re.finditer(r'<script([^>]*)>(.*?)</script>', old, re.S | re.I))


def _pick_script(scripts, predicate, start=0):
    for m in scripts:
        if m.start() >= start and predicate(m.group(1), m.group(2)):
            return m.group(2)
    raise RuntimeError('未找到所需旧版脚本')


def _modal_block(old, marker):
    """从旧单文件中按 div 配对提取一个静态弹窗的完整 HTML。"""
    i = old.find(marker)
    if i < 0:
        raise RuntimeError('未找到旧版弹窗: ' + marker)
    depth = 0
    for m in re.finditer(r'<(/?)div\b[^>]*>', old[i:], re.I):
        depth += -1 if m.group(1) else 1
        if depth == 0:
            return old[i:i + m.end()]
    raise RuntimeError('弹窗 HTML 标签不配对: ' + marker)


# ===== 子系统补丁：多页结构下「数据导入提示」弹窗的两处失效 =====
# 1) 弹窗由 legacy-modals.js 在 DOMContentLoaded 才注入，而 legacy-import.js 的 onReady 更早，
#    原来那套「点 × / 稍后导入 先解锁」的监听挂在 el 上，el 为空就直接 return → 全部没绑定，
#    于是点「稍后导入」后 importSticky 仍为 true，1 秒兜底定时器又把弹窗弹回来（重复弹出）。
# 2) 「导入」按钮走的是旧版单文件 hash 路由（location.hash = '#rosterStudent' 后再点 #btn-import），
#    拆成多页后当前页根本没有这些按钮 → 点击毫无反应。改为跳到对应模块页并高亮该页导入按钮。
_ENTRY_IMPORT_OLD_UNLOCK = """        // 用户自己的关闭动作（× / 稍后导入）先解锁，再交给 Bootstrap 关闭
        (function () {
            var el = document.getElementById('entryImportModal');
            if (!el || el.__sjStickyBound) return;
            el.__sjStickyBound = true;
            el.addEventListener('click', function (e) {
                if (e.target && e.target.closest && e.target.closest('[data-bs-dismiss="modal"]')) setImportSticky(false);
            }, true);
            el.addEventListener('hide.bs.modal', function (e) {
                if (!importSticky) return;
                if (e && e.preventDefault) e.preventDefault();
                if (e && e.stopPropagation) e.stopPropagation();
                ensureModalOverlay();
            });"""

_ENTRY_IMPORT_NEW_UNLOCK = """        // 用户自己的关闭动作（× / 稍后导入）先解锁，再交给 Bootstrap 关闭
        // 【子系统补丁】弹窗在 DOMContentLoaded 才注入，onReady 时还取不到元素，
        // 原来挂在 el 上的监听一个都没绑上 → 点「稍后导入」后又被兜底定时器弹回来。
        // 改成 document 上的事件委托，彻底不依赖弹窗是否已经注入。
        (function () {
            document.addEventListener('click', function (e) {
                if (e.target && e.target.closest && e.target.closest('#entryImportModal [data-bs-dismiss="modal"]')) setImportSticky(false);
            }, true);
            $(document).on('hide.bs.modal.entryImport', '#entryImportModal', function (e) {
                if (importSticky) {
                    if (e && e.preventDefault) e.preventDefault();
                    if (e && e.stopPropagation) e.stopPropagation();
                    ensureModalOverlay();
                    return;
                }
                // 本次导入过数据：关闭弹窗后先落盘再整页重载，让当前页看到新数据
                if (window.__sjEntryImportDirty) {
                    window.__sjEntryImportDirty = 0;
                    setTimeout(function () {
                        try {
                            if (SJ.Store && typeof SJ.Store.flush === 'function') {
                                SJ.Store.flush().then(function () { location.reload(); }, function () { location.reload(); });
                                return;
                            }
                        } catch (x) { }
                        location.reload();
                    }, 250);
                }
            });"""

# 「导入」点击：多页跳转表（键沿用弹窗里的 data-hash）
ENTRY_IMPORT_PAGES_JS = """
                // 【子系统补丁】拆成多页后没法再借着 hash 去点别的页面的按钮，
                // 改为在当前页直接弹文件选择框，解析后写库（SJ.QuickImport），全程不跳页。
                var SJ_ENTRY_KIND = {
                    '#rosterStudent': 'student',
                    '#rosterTeacher': 'teacher',
                    '#headteacher': 'headteacher',
                    '#scheduleView': 'course'
                };
                var sjKind = SJ_ENTRY_KIND[String(hash)];
                if (!sjKind) return;
                if (window.SJ && SJ.QuickImport && typeof SJ.QuickImport.pick === 'function') {
                    SJ.QuickImport.pick(sjKind, function () {
                        try { refreshEntryImportStatus(); } catch (e) { }
                        window.__sjEntryImportDirty = 1;
                    });
                } else {
                    // 兜底：当前页缺 Excel 组件（理论上不会走到），退回「跳到模块页」
                    var SJ_ENTRY_PAGES = {
                        '#rosterStudent': 'roster.html?type=student&focusImport=1',
                        '#rosterTeacher': 'roster.html?type=teacher&focusImport=1',
                        '#headteacher': 'head-teacher-management.html?focusImport=1',
                        '#scheduleView': 'course-management.html?focusImport=1'
                    };
                    var sjDest = SJ_ENTRY_PAGES[String(hash)];
                    if (sjDest) { location.href = sjDest; }
                }
"""

# 落地页：定位 + 闪烁高亮导入按钮，并提示用户点哪里
IMPORT_FOCUS_JS = r'''
/* focusImport=1：从顶栏「数据导入」跳过来的落地页，定位并高亮本页的「导入 Excel」按钮 */
(function () {
    if (!/[?&]focusImport=1/.test(location.search || '')) return;
    var MAP = {
        'roster.html': '#btn-import',
        'head-teacher-management.html': '#ht-import',
        'course-management.html': '#btn-import-course'
    };
    var page = (location.pathname.split('/').pop() || '').toLowerCase();
    var sel = MAP[page];
    if (!sel) return;
    var st = document.createElement('style');
    st.textContent = '.sj-import-pulse{animation:sjImportPulse 1s ease-in-out 4;box-shadow:0 0 0 3px rgba(217,119,6,.55)!important;}' +
        '@keyframes sjImportPulse{0%,100%{box-shadow:0 0 0 3px rgba(217,119,6,.15);}50%{box-shadow:0 0 0 6px rgba(217,119,6,.55);}}';
    document.head.appendChild(st);
    var tries = 0;
    (function tick() {
        var b = document.querySelector(sel);
        // 名册页的「Excel导入」按钮按类型动态显示，等它可见再去高亮
        if (!b || b.offsetParent === null) {
            if (++tries < 60) return setTimeout(tick, 150);
            return;
        }
        try { b.scrollIntoView({ block: 'center' }); } catch (e) { }
        b.classList.add('sj-import-pulse');
        setTimeout(function () { b.classList.remove('sj-import-pulse'); }, 4200);
        try {
            if (window.SJ && SJ.Utils && SJ.Utils.toast) SJ.Utils.toast('已定位到「导入 Excel」按钮，点它选择文件', 'info');
            else if (window.SJ && SJ.Utils && SJ.Utils.alert) SJ.Utils.alert('已定位到「导入 Excel」按钮，点它选择文件', 'info');
        } catch (e) { }
    })();
})();
'''


def _patch_entry_import(js):
    """把旧版单文件版的「数据导入提示」改造成多页可用版本。"""
    if _ENTRY_IMPORT_OLD_UNLOCK not in js:
        raise SystemExit('legacy-import 补丁失配：解锁监听片段未找到（源文件写法变了？）')
    js = js.replace(_ENTRY_IMPORT_OLD_UNLOCK, _ENTRY_IMPORT_NEW_UNLOCK)
    if '\n                openModuleImport(hash, btn);' not in js:
        raise SystemExit('legacy-import 补丁失配：openModuleImport 调用未找到')
    js = js.replace('\n                openModuleImport(hash, btn);', '\n' + ENTRY_IMPORT_PAGES_JS.rstrip('\n'))

    # 课程一行：本子系统「课程表」页导入的是教师授课课程（COURSES），旧课表在 SCHEDULE_TIMETABLE，
    # 只数后者会导致「刚导入完仍显示尚未导入」；清除时也要两处一起清。
    course_count_old = ("            var courses = SJ.Dao.listByTerm(SJ.KEYS.SCHEDULE_TIMETABLE, term) || [];\n"
                        "            setRowStatus('course', courses.length, '条');")
    course_count_new = ("            var courses = (SJ.Dao.listByTerm(SJ.KEYS.SCHEDULE_TIMETABLE, term) || []).length\n"
                        "                + (SJ.Dao.listByTerm(SJ.KEYS.COURSES, term) || []).filter(function (c) {\n"
                        "                    // 课程表页会留一条空占位行，没有教师/学科的空行不算已导入\n"
                        "                    return !!(c && (c.teacherId || c.teacherNo || c.teacherName || c.subjectName || c.subjectId));\n"
                        "                }).length;\n"
                        "            setRowStatus('course', courses, '条');")
    if course_count_old not in js:
        raise SystemExit('legacy-import 补丁失配：课程计数片段未找到')
    js = js.replace(course_count_old, course_count_new)

    course_clear_old = """                    } else if (key === 'course') {
                        // 课程表数据主要存于 SCHEDULE_TIMETABLE；导入时也会同步生成 COURSES / SCHEDULE_HOURS，需一并清除
                        var allTT = SJ.Dao.list(SJ.KEYS.SCHEDULE_TIMETABLE) || [];
                        var termTT = allTT.filter(function (t) { return isCurTerm(t && t.term); });
                        if (!termTT.length) { SJ.Utils.alert('当前学期暂无可清除的课程表数据', 'info'); return; }
                        SJ.Utils.confirm('确定清除当前学期（' + term + '）的 ' + termTT.length + ' 条课程表数据吗？清除后不可恢复。', function () {
                            SJ.Dao.save(SJ.KEYS.SCHEDULE_TIMETABLE, allTT.filter(function (t) { return !isCurTerm(t && t.term); }));
                            // 同步清理导入时生成的课程安排与课时设置
                            var allCourse = SJ.Dao.list(SJ.KEYS.COURSES) || [];
                            if (allCourse.some(function (c) { return isCurTerm(c && c.term); })) {
                                SJ.Dao.save(SJ.KEYS.COURSES, allCourse.filter(function (c) { return !isCurTerm(c && c.term); }));
                            }"""
    course_clear_new = """                    } else if (key === 'course') {
                        // 【子系统补丁】「课程表」页导入写的是 COURSES（教师授课课程），旧课表在 SCHEDULE_TIMETABLE，
                        // 两处都要算、都要清，否则会出现「有数据却说没有可清除」
                        var allTT = SJ.Dao.list(SJ.KEYS.SCHEDULE_TIMETABLE) || [];
                        var allCourse = SJ.Dao.list(SJ.KEYS.COURSES) || [];
                        var termTT = allTT.filter(function (t) { return isCurTerm(t && t.term); });
                        var termCourse = allCourse.filter(function (c) { return isCurTerm(c && c.term); });
                        var courseTotal = termTT.length + termCourse.length;
                        if (!courseTotal) { SJ.Utils.alert('当前学期暂无可清除的课程数据', 'info'); return; }
                        SJ.Utils.confirm('确定清除当前学期（' + term + '）的 ' + courseTotal + ' 条课程数据吗？清除后不可恢复。', function () {
                            if (termTT.length) SJ.Dao.save(SJ.KEYS.SCHEDULE_TIMETABLE, allTT.filter(function (t) { return !isCurTerm(t && t.term); }));
                            if (termCourse.length) SJ.Dao.save(SJ.KEYS.COURSES, allCourse.filter(function (c) { return !isCurTerm(c && c.term); }));"""
    if course_clear_old not in js:
        raise SystemExit('legacy-import 补丁失配：课程清除片段未找到')
    js = js.replace(course_clear_old, course_clear_new)

    # 「验证框挂着不收」的兜底定时器认的是旧版属性名（_showing / _queue），
    # 而主系统 AdminGuard 用 _authShowing / _authQueue → 两个判断全部落空，
    # 于是验证框刚弹出来就被这个定时器关掉（用户来不及输密码）。两套名字都认。
    auth_guard_old = ("                var g = SJ.AdminGuard;\n"
                      "                if (!g) return;\n"
                      "                if (g._showing) return;\n"
                      "                if (g._queue && g._queue.length) return;\n"
                      "                $('#sj-admin-auth-wrap').hide();")
    auth_guard_new = ("                var g = SJ.AdminGuard;\n"
                      "                if (!g) return;\n"
                      "                // 【子系统补丁】主系统用 _authShowing/_authQueue，旧版用 _showing/_queue，两套都要认，\n"
                      "                // 否则正在等待输入的验证窗会被这里每 1.5 秒关一次。\n"
                      "                if (g._authShowing || g._showing) return;\n"
                      "                if ((g._authQueue && g._authQueue.length) || (g._queue && g._queue.length)) return;\n"
                      "                $('#sj-admin-auth-wrap').hide();")
    if auth_guard_old not in js:
        raise SystemExit('legacy-import 补丁失配：验证框兜底定时器片段未找到')
    js = js.replace(auth_guard_old, auth_guard_new)
    # 原来的清理提示引用了 termTT.length，改为总数
    js = js.replace("                            SJ.Utils.alert('已清除 ' + termTT.length + ' 条课程表数据', 'success');",
                    "                            SJ.Utils.alert('已清除 ' + courseTotal + ' 条课程数据', 'success');")
    return js


# ===== 子系统补丁：名册页去掉「导入证件照 / 绑定证件照目录」 =====
# 子系统里证件照统一放在数据中心的「证件照/学生、证件照/教职工」目录，由系统自动取用，
# 不需要用户再手动选文件夹授权（那两个按钮是多页/浏览器时代的临时办法）。
ROSTER_PHOTO_BTNS = [
    '''                  '<button class="btn btn-outline-secondary btn-sm" id="btn-import-photo" data-keep="1" title="选择证件照文件夹，按文件名（姓名）自动匹配写入档案"><i class="bi bi-images"></i><span class="btn-lbl"> 导入证件照</span></button>' +
''',
    '''                  '<button class="btn btn-outline-secondary btn-sm" id="btn-sync-photo-dir" data-keep="1" title="授权一次证件照根目录，之后打开详情和导出都会自动带照片"><i class="bi bi-folder-check"></i><span class="btn-lbl"> 绑定证件照目录</span></button>' +
''',
]


ROSTER_BASKET_BTNS = [
    '''                  '<button class="btn btn-outline-secondary btn-sm" id="btn-add-basket" title="把勾选行加入导出篮"><i class="bi bi-cart-plus"></i><span class="btn-lbl"> 加入导出篮</span></button>' +
''',
    '''                  '<button class="btn btn-outline-secondary btn-sm" id="btn-show-basket" title="查看导出篮"><i class="bi bi-basket"></i><span class="btn-lbl"> 导出篮</span> <span class="basket-count" id="basketCount">0</span></button>' +
''',
]


def _patch_roster_photo_buttons(js):
    """名册页工具条去掉证件照相关的两个按钮（其余逻辑保留，不报错）。"""
    for frag in ROSTER_PHOTO_BTNS:
        if frag not in js:
            raise SystemExit('roster 证件照按钮补丁失配：按钮片段未找到')
        js = js.replace(frag, '')
    # 子系统里名册只做「查/导」，跨类型攒批的「导出篮」用不上，两个入口一起去掉
    # （行勾选保留：批量删除还要用）
    for frag in ROSTER_BASKET_BTNS:
        if frag not in js:
            raise SystemExit('roster 导出篮按钮补丁失配：按钮片段未找到')
        js = js.replace(frag, '')
    return js


def apply_legacy(dst, main_src):
    """在主系统拆分结果上覆盖旧子系统外壳（登录/顶栏/数据中心）。"""
    old = OLD_SINGLE.read_text(encoding='utf-8', errors='ignore')
    scripts = _scripts(old)

    # 1) 旧版样式（去掉内联 bootstrap / 图标字体 / 打印 master / datepicker，使用本地库）
    styles = list(re.finditer(r'<style([^>]*)>(.*?)</style>', old, re.S | re.I))
    keep = [3, 4, 6, 7, 9, 11, 12, 13, 14, 15, 17, 19, 20]
    css = '\n\n'.join(styles[i].group(2) for i in keep if i < len(styles))
    # CSS 文件位于 assets/css/，旧版相对路径需回退到项目根 tupian/ 目录
    css = css.replace("url('登录页面背景图.png')", "url('../../tupian/登录页面背景图.png')")
    # 外壳颜色改走主题令牌，否则深色/彩色主题下页面仍是白底浅色
    css = theme_tokenize(css) + _SHELL_TAIL_CSS + TITLEBAR_CSS
    _write(dst, 'assets/css/legacy-shell.css', css)

    # 2) 旧版认证模块（以主系统 Store 为存储后端，保留旧账号/密保/锁定规则）
    a = old.find('/* ========== 4. 鉴权与路由守卫 ========== */')
    b = old.find('/* ========== 5. 文件保存适配', a)
    auth_block = old[a:b]
    auth = ('(function (global) {\n\'use strict\';\n'
            'var Store = global.SJ.Store;\n'
            'var STORAGE_KEYS = { ACCOUNTS: "sj_accounts", LOGIN_FLAG: "sj_login_flag", LOGIN_USER: "sj_login_user" };\n'
            + auth_block + '\n'
            'var _change = Auth.changePassword;\n'
            'Auth.changePassword = function (a, b, c) {\n'
            '    if (arguments.length === 2) { var u = this.currentUser() || {}; return _change.call(this, u.username, a, b); }\n'
            '    return _change.call(this, a, b, c);\n};\n'
            'Auth.guard = function () {\n'
            '    if (!this.isLogin()) { try { location.replace("../index.html"); } catch (e) {} return false; }\n'
            '    return true;\n};\n'
            'global.SJ.Auth = Auth;\n'
            '})(window);\n')
    _write(dst, 'assets/js/legacy-auth.js', auth)

    # 3) 旧版登录 / 激活 / 找回密码页
    login = _pick_script(scripts, lambda attrs, body: 'window.LoginPage =' in body)
    login = login.replace('window.__SCHOOL_LOGO_DATA__', "'tupian/xuexiaoLOGO.png'")
    _write(dst, 'assets/js/pages/login.js', login)
    _write(dst, 'assets/js/legacy-boot.js', LOGIN_BOOT_JS)
    _write(dst, 'assets/js/legacy-titlebar.js',
           TITLEBAR_JS.replace('__TITLEBAR_DOM__', json.dumps(TITLEBAR_DOM, ensure_ascii=False)))
    _write(dst, 'assets/js/legacy-shell-boot.js', SHELL_BOOT_JS)
    _write(dst, 'assets/js/legacy-sysmodal.js', SYS_MODAL_JS)
    _write(dst, 'index.html', LOGIN_HTML)

    # 4) 旧版顶部栏布局（保留顶栏模块按钮 / 设置提示 / 账号管理）
    layout = _pick_script(scripts, lambda attrs, body: 'layout.js  公共布局注入工具' in body, start=1700000)
    layout = layout.replace('window.__SCHOOL_LOGO_DATA__', "'tupian/xuexiaoLOGO.png'")
    href_map = {
        '#moral': 'moral-management.html',
        '#dorm': 'dormitory.html',
        '#weekduty': 'week-duty.html',
        '#eval': 'teacher-moral.html',
        '#ledger': 'moral-ledger.html',
        '#rosterTeacher': 'roster.html?type=teacher',
        '#rosterStudent': 'roster.html?type=student',
        '#headteacher': 'head-teacher-management.html',
        '#course': 'course-management.html',
        '#dashboard': 'dashboard.html'
    }
    for k, v in href_map.items():
        layout = layout.replace('href="' + k + '"', 'href="' + v + '"')
    import_btn = "'        <button type=\"button\" class=\"standalone-module-btn\" id=\"btn-entry-import\">📥 数据导入</button>' +"
    if import_btn in layout:
        # 「数据目录」已在窗口标题栏「设置」菜单中，顶栏不再重复放置
        layout = layout.replace(import_btn, import_btn
            + "\n            '        <button class=\"app-icon-btn\" type=\"button\" id=\"btn-theme-switch\" title=\"界面主题\" aria-label=\"界面主题\" aria-haspopup=\"true\"><i class=\"bi bi-palette\"></i></button>' +", 1)
    # 主系统主题切换器需要顶栏按钮作为挂载点；旧版顶栏没有，补齐并挂载
    mount_needle = "        $app.html(html);"
    if mount_needle in layout:
        layout = layout.replace(mount_needle, mount_needle
            + "\n        if (global.ThemeSwitcher && global.ThemeSwitcher.mount) {"
            + "\n            try { global.ThemeSwitcher.mount($('#btn-theme-switch')); } catch (e) {}"
            + "\n        }", 1)
    render_needle = re.search(r'(function render\(activeKey, opts\) \{\s*\n\s*opts = opts \|\| \{\};)', layout)
    if render_needle:
        inject = (render_needle.group(1) + "\n"
                  "        global.__SJ_MODULE_KEY__ = activeKey;\n"
                  "        try { if (global.NativeBridge && NativeBridge.ensureTermFolders) NativeBridge.ensureTermFolders(global.SJ.Utils.getCurrentTerm()); } catch (e) {}")
        layout = layout[:render_needle.start()] + inject + layout[render_needle.end():]
    _write(dst, 'assets/js/layout.js', layout)

    # 4b) 账户面板「数据包」：导出/导入由独立模块承载
    #     tools/shell/layout.js 是带数据包面板的 layout 覆盖版（主系统 layout 不含该面板）；
    #     tools/shell/data-package.js 为数据包实现，构建时复制并为每页补上脚本引用。
    # 名册页：去掉「导入证件照 / 绑定证件照目录」（子系统走数据中心目录自动取用）
    roster_js = dst / 'assets' / 'js' / 'pages' / 'roster.js'
    if roster_js.exists():
        roster_js.write_text(_patch_roster_photo_buttons(roster_js.read_text(encoding='utf-8')), encoding='utf-8')

    shell_dir = Path(__file__).resolve().parent / 'shell'
    if (shell_dir / 'layout.js').exists():
        _write(dst, 'assets/js/layout.js', (shell_dir / 'layout.js').read_text(encoding='utf-8'))
    if (shell_dir / 'data-package.js').exists():
        _write(dst, 'assets/js/data-package.js', (shell_dir / 'data-package.js').read_text(encoding='utf-8'))
        page_dir = dst / 'pages'
        if page_dir.exists():
            for page in sorted(page_dir.glob('*.html')):
                html = page.read_text(encoding='utf-8')
                if 'data-package.js' in html:
                    continue
                html = re.sub(r'(<script src="\.\./assets/js/layout\.js[^"]*"></script>)',
                              r'\1\n<script src="../assets/js/data-package.js"></script>',
                              html, count=1)
                page.write_text(html, encoding='utf-8')

    # 「数据导入」弹窗的即点即导：QuickImport 需要每页都可用（含工作台），
    # 同样复制进 assets 并给每页补脚本引用；batch-import.js 暴露解析/校验/表头映射入口供它复用
    if (shell_dir / 'quick-import.js').exists():
        _write(dst, 'assets/js/quick-import.js', (shell_dir / 'quick-import.js').read_text(encoding='utf-8'))
        page_dir = dst / 'pages'
        if page_dir.exists():
            for page in sorted(page_dir.glob('*.html')):
                html = page.read_text(encoding='utf-8')
                if 'quick-import.js' in html:
                    continue
                html = re.sub(r'(<script src="\.\./assets/js/data-package\.js"></script>)',
                              r'\1\n<script src="../assets/js/quick-import.js"></script>',
                              html, count=1)
                page.write_text(html, encoding='utf-8')

    # 主系统「导出Excel（班级课表）」是多 Sheet 网格版式，子系统课程表导入器只认扁平清单。
    # 该模块补齐解析并写回 SCHEDULE_TIMETABLE / COURSES；每页都要加载，供顶栏「数据导入」使用。
    if (shell_dir / 'timetable-grid-import.js').exists():
        _write(dst, 'assets/js/timetable-grid-import.js',
               (shell_dir / 'timetable-grid-import.js').read_text(encoding='utf-8'))
        tag = '<script src="../assets/js/timetable-grid-import.js"></script>'
        anchor = '<script src="../assets/js/quick-import.js"></script>'
        page_dir = dst / 'pages'
        if page_dir.exists():
            for page in sorted(page_dir.glob('*.html')):
                html = page.read_text(encoding='utf-8')
                if tag in html or anchor not in html:
                    continue
                page.write_text(html.replace(anchor, anchor + '\n' + tag, 1), encoding='utf-8')

    # batch-import.js 是主系统原文件，这里补三个只读入口给 QuickImport 用（原生实现不变）
    bi_path = dst / 'assets' / 'js' / 'batch-import.js'
    if bi_path.exists():
        bi = bi_path.read_text(encoding='utf-8')
        bi_old = ("    global.BatchImport = {\n"
                  "        mount: mount,\n"
                  "        _detectByHeaders: detectByHeaders,")
        bi_new = ("    global.BatchImport = {\n"
                  "        mount: mount,\n"
                  "        /* 子系统「数据导入」弹窗复用：解析、必填校验与表头映射入口 */\n"
                  "        _parse: parseExcel,\n"
                  "        _planRowErrors: planRowErrors,\n"
                  "        _maps: { STUDENT: STUDENT_MAP, COURSE: COURSE_MAP },\n"
                  "        _detectByHeaders: detectByHeaders,")
        if bi_old in bi:
            bi_path.write_text(bi.replace(bi_old, bi_new), encoding='utf-8')

    # 5) 旧版通知栏与数据导入弹窗
    notice = _pick_script(scripts, lambda attrs, body: 'office-notice-script' in attrs)
    _write(dst, 'assets/js/office-notice.js', notice)
    import_js = _patch_entry_import(_pick_script(scripts, lambda attrs, body: 'function showEntryImportModal' in body))
    _write(dst, 'assets/js/legacy-import.js', 'try {\n' + import_js + '\n} catch (e) { console.warn("[数据导入] 初始化跳过", e); }\n' + IMPORT_FOCUS_JS + DATA_DIR_BINDING)
    # 旧版这两个弹窗是单文件里的静态 HTML，拆页后必须补回，否则顶栏按钮点击无响应
    modals = (_modal_block(old, '<div class="modal fade" id="entryImportModal"') + '\n'
              + _modal_block(old, '<div class="modal fade" id="officeNoticeModal"'))
    # 文案：多页结构下「导入」是跳转到模块页，不再是就地选文件
    modals = modals.replace('以下模块通过 Excel 导入数据，点击「导入」选择文件。',
                            '选好文件后直接写入当前学期，不跳页，重复数据自动跳过；同一个文件里的明细表（学生学籍详情、教师个人简历）也会一并还原。')
    modals_js = ('(function () {\n'
                 '    var HTML = ' + json.dumps(modals, ensure_ascii=False) + ';\n'
                 "    function inject() {\n"
                 "        if (document.getElementById('entryImportModal')) return;\n"
                 "        var box = document.createElement('div');\n"
                 "        box.innerHTML = HTML;\n"
                 "        while (box.firstChild) document.body.appendChild(box.firstChild);\n"
                 "    }\n"
                 "    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inject);\n"
                 "    else inject();\n"
                 "})();\n") + GLOBAL_CONFIRM_JS
    _write(dst, 'assets/js/legacy-modals.js', modals_js)

    # 5b) 旧版顶栏下拉展开/折叠脚本（拆页后按页面文件同步高亮，而非 hash）
    dd = _pick_script(scripts, lambda attrs, body: '顶栏「仅导入模式」下拉菜单' in body)
    dd = dd.replace(
        "        var hash = (location.hash || '').replace(/^#/, '');\n        hash = HASH_ALIAS[hash] || hash;\n",
        "        var page = (location.pathname.split('/').pop() || '').toLowerCase();\n")
    dd = dd.replace(
        "            var on = String(a.getAttribute('href') || '').replace(/^#/, '') === hash;",
        "            var h = String(a.getAttribute('href') || '').toLowerCase();\n"
        "            var on = h.indexOf(page) === 0;\n"
        "            if (on && page === 'roster.html') {\n"
        "                var t = (/type=(\\w+)/.exec(location.search) || [null, 'teacher'])[1];\n"
        "                on = h.indexOf('type=' + t) > -1;\n"
        "            }")
    _write(dst, 'assets/js/legacy-dropdown.js', dd)

    # 6) 页面引入旧外壳资源；本地脚本仍使用主系统实现
    for p in [dst / 'index.html'] + list((dst / 'pages').glob('*.html')):
        s = p.read_text(encoding='utf-8', errors='ignore')
        # 默认主题改为「白色」：主系统页面写死 data-theme="ink"，首屏会先闪一下深色，
        # 且主题脚本没加载完时也是黑的，统一改成 light（用户已选过的偏好仍由 localStorage 覆盖）。
        s = s.replace('data-theme="ink"', 'data-theme="light"')
        prefix = '' if p.name == 'index.html' else '../'
        # 静态写入 <html class="sj-shell sj-hiding">：
        #   sj-shell → 首帧就按「有 32px 标题栏」排版，翻页不再上下跳；
        #   sj-hiding → 首帧先不画半成品，等外壳渲染完整再露出（legacy-shell-boot.js 摘除）
        def _cls(m):
            attrs = m.group(1)
            if 'class=' in attrs:
                attrs = re.sub(r'class="([^"]*)"',
                               lambda c: 'class="' + ' '.join(dict.fromkeys((c.group(1) + ' sj-shell sj-hiding').split())) + '"',
                               attrs)
            else:
                attrs += ' class="sj-shell sj-hiding"'
            return '<html' + attrs + '>'
        s = re.sub(r'<html\b([^>]*)>', _cls, s, count=1)
        boot = '<script src="' + prefix + 'assets/js/legacy-shell-boot.js"></script>'
        if 'legacy-shell-boot.js' not in s:
            s = s.replace('</head>', '    ' + boot + '\n</head>', 1)
        # 静态写入标题栏 DOM：不等 JS，首帧就有 logo / 设置 / 关于应用 / 窗口按钮
        if 'id="sjTitleBar"' not in s:
            dom = TITLEBAR_DOM.replace('__LOGO__', prefix + '政教处.ico')
            s = re.sub(r'(<body[^>]*>)', lambda m: m.group(1) + '\n' + dom, s, count=1)
        tb = '<script src="' + prefix + 'assets/js/legacy-titlebar.js"></script>'
        if tb not in s:
            s = s.replace('</body>', tb + '\n</body>', 1)
        if p.name != 'index.html':
            if 'legacy-shell.css' not in s:
                s = s.replace('<link rel="icon"', '<link href="../assets/css/legacy-shell.css" rel="stylesheet">\n<link rel="icon"', 1)
            if 'legacy-auth.js' not in s:
                s = re.sub(
                    r'(<script src="\.\./assets/js/layout\.js[^>]*></script>)',
                    '<script src="../assets/js/legacy-auth.js"></script>\n<script src="../assets/js/legacy-modals.js"></script>\n<script src="../assets/js/legacy-dropdown.js"></script>\n<script src="../assets/js/legacy-sysmodal.js"></script>\n<script src="../assets/js/office-notice.js"></script>\n<script src="../assets/js/legacy-import.js"></script>\n\\1',
                    s, count=1)
        p.write_text(s, encoding='utf-8')

    # 7) 导出走数据中心归类
    common = dst / 'assets/js/common.js'
    s = common.read_text(encoding='utf-8', errors='ignore')
    needle = "        save: function (blob, fileName) {\n            var self = this;"
    if needle in s and 'saveExport' not in s:
        s = s.replace(needle, FILESAVER_PATCH, 1)
    # 安全桥环境下附件旁路包路径解析不能依赖 require('path')（渲染进程无 require）
    sidecar_old = ("                var dir = global.NativeBridge.getBackupDir ? global.NativeBridge.getBackupDir() : null;\n"
                   "                if (dir) return require('path').join(dir, 'backup-blobs.json');")
    sidecar_new = ("                var dir = global.NativeBridge.getBackupDir ? global.NativeBridge.getBackupDir() : null;\n"
                   "                if (!dir) { var bp = global.NativeBridge.getBackupPath(); if (bp) dir = bp.replace(/[\\\\/][^\\\\/]*$/, ''); }\n"
                   "                if (dir) return dir + (/[\\\\/]$/.test(dir) ? '' : (dir.indexOf('\\\\') >= 0 ? '\\\\' : '/')) + 'backup-blobs.json';")
    if sidecar_old in s:
        s = s.replace(sidecar_old, sidecar_new, 1)

    # 7a) 证件照自动调用：证书里没有 photo 字段时，按姓名直接读数据中心
    #     「{学年学期}/证件照/学生|教职工/{姓名}.jpg」，页面上不再需要任何导入按钮
    _ph_old = ("        photoImgHtml: function (photo, kind, term, name) {\n"
               "            if (photo) return '<img src=\"' + photo + '\" alt=\"证件照\">';\n"
               "            var cands = Utils.photoFallbackUrls(kind, term, name);")
    _ph_new = ("        photoImgHtml: function (photo, kind, term, name) {\n"
               "            if (photo) return '<img src=\"' + photo + '\" alt=\"证件照\">';\n"
               "            /* 子系统：证件照统一放数据中心，按姓名自动调用 */\n"
               "            var __NBp = (typeof window !== 'undefined') ? window.NativeBridge : null;\n"
               "            if (__NBp && typeof __NBp.findPhoto === 'function') {\n"
               "                try { var __up = __NBp.findPhoto(kind, name, term); if (__up) return '<img src=\"' + __up + '\" alt=\"证件照\">'; } catch (e) { }\n"
               "            }\n"
               "            var cands = Utils.photoFallbackUrls(kind, term, name);")
    if _ph_old in s:
        s = s.replace(_ph_old, _ph_new, 1)

    _ip_old = ("        idPhotoDataUrl: function (kind, name, cb, term) {\n"
               "            cb = typeof cb === 'function' ? cb : function () {};")
    _ip_new = ("        idPhotoDataUrl: function (kind, name, cb, term) {\n"
               "            cb = typeof cb === 'function' ? cb : function () {};\n"
               "            var __NBq = (typeof window !== 'undefined') ? window.NativeBridge : null;\n"
               "            if (__NBq && typeof __NBq.findPhoto === 'function') {\n"
               "                try { var __uq = __NBq.findPhoto(kind, name, term); if (__uq) { cb(__uq); return; } } catch (e) { }\n"
               "            }")
    if _ip_old in s:
        s = s.replace(_ip_old, _ip_new, 1)

    # 7a-2) 学期写法归一：子系统数据可能同时存在「2026-2027第一学期」与「2026-2027学年第一学期」
    #       两种写法，而 listByTerm 是严格相等比较 → 当前学期查不到任何记录，
    #       页面就变成「暂无学生」，删除/清除全部随之失效。这里把比较改成等价判定，
    #       并让 getCurrentTerm 自动对齐到学期列表里真实存在的那种写法。
    _term_old = ("        getCurrentTerm: function () {\n"
                 "            return Store.get(STORAGE_KEYS.CURRENT_TERM) || '';\n"
                 "        },")
    _term_new = ("        /** [子系统] 学期写法归一：「2026-2027学年第一学期」与「2026-2027第一学期」视为同一学期 */\n"
                 "        normTerm: function (t) {\n"
                 "            return String(t == null ? '' : t).replace(/\\s+/g, '').replace(/学年度|学年/g, '');\n"
                 "        },\n"
                 "        sameTerm: function (a, b) { return this.normTerm(a) === this.normTerm(b); },\n"
                 "        getCurrentTerm: function () {\n"
                 "            var t = Store.get(STORAGE_KEYS.CURRENT_TERM) || '';\n"
                 "            if (!t) return '';\n"
                 "            var all = [];\n"
                 "            try { all = this.listTerms() || []; } catch (e) { all = []; }\n"
                 "            for (var i = 0; i < all.length; i++) { if (all[i] === t) return t; }\n"
                 "            var nt = this.normTerm(t);\n"
                 "            for (var j = 0; j < all.length; j++) {\n"
                 "                if (this.normTerm(all[j]) === nt) {\n"
                 "                    try { Store.set(STORAGE_KEYS.CURRENT_TERM, all[j]); } catch (e) { }\n"
                 "                    return all[j];\n"
                 "                }\n"
                 "            }\n"
                 "            return t;\n"
                 "        },")
    if _term_old in s:
        s = s.replace(_term_old, _term_new, 1)

    _lbt_old = ("        listByTerm: function (key, term) {\n"
                "            var all = Store.getJSON(key) || [];\n"
                "            if (!term) return [];\n"
                "            var arr = all.filter(function (x) { return x.term === term; });")
    _lbt_new = ("        listByTerm: function (key, term) {\n"
                "            var all = Store.getJSON(key) || [];\n"
                "            if (!term) return [];\n"
                "            /* [子系统] 学期可能带/不带「学年」，按归一值比较，否则整页查不到数据 */\n"
                "            var nt = Utils.normTerm(term);\n"
                "            var arr = all.filter(function (x) { return Utils.normTerm(x && x.term) === nt; });")
    if _lbt_old in s:
        s = s.replace(_lbt_old, _lbt_new, 1)

    # 7a-3) 数据导入弹窗的「清除」按钮调用旧版同步式 AdminGuard.pass()，而主系统只有
    #        requireAuth（异步回调），缺 pass 时点击直接抛 TypeError → 表现成「点了没反应」。
    #        补 pass：已授权返回 true；未授权先弹密码框、返回 false，验证通过后重放这次点击。
    _guard_old = ("    var AdminGuard = {\n"
                  "        // 待验证请求队列（弹窗已打开时，后续 requireAuth 排队等待，验证通过后一并放行）\n"
                  "        _authQueue: [],")
    _guard_new = (_guard_old + "\n"
                  "        /** [子系统] 兼容旧脚本的同步式校验：未授权先弹密码框，通过后自动重放点击 */\n"
                  "        pass: function (actionName, el, evt, onPass) {\n"
                  "            if (this._getAuthed()) return true;\n"
                  "            var replay = (el && evt)\n"
                  "                ? function () { try { $(el).trigger(evt); } catch (e) { } }\n"
                  "                : (typeof onPass === 'function' ? onPass : function () { });\n"
                  "            this._authQueue.push({ actionName: actionName || '该操作', onPass: replay });\n"
                  "            if (!this._authShowing) this._showAuthDialog();\n"
                  "            return false;\n"
                  "        },")
    if _guard_old in s:
        s = s.replace(_guard_old, _guard_new, 1)

    common.write_text(s, encoding='utf-8')

    # 7b) 默认主题改为「白色」：主题引导与主题面板的 DEFAULTS 都从 ink 改 light
    #     （只在用户从未选过主题时生效；已选偏好存在 localStorage，不受影响）
    for name in ('theme-boot.js', 'theme-switcher.js'):
        f = dst / 'assets/js' / name
        if not f.exists():
            continue
        t = f.read_text(encoding='utf-8', errors='ignore')
        t2 = t.replace("var DEFAULTS = { theme: 'ink'", "var DEFAULTS = { theme: 'light'")
        if name == 'theme-boot.js':
            # 首帧就把 html 底色刷成主题色（此时 theme.css 还没加载），
            # 否则翻页瞬间会先白一下再变深。
            t2 = t2.replace(
                "        r.setAttribute('data-theme', theme);",
                "        r.setAttribute('data-theme', theme);\n"
                "        try { r.style.backgroundColor = ({ ink: '#0e1116', graphite: '#121416', navy: '#0b1017', wine: '#120e10',\n"
                "            forest: '#0d1211', amber: '#13100c', light: '#fafafa', paper: '#fafafa' })[theme] || '#fafafa'; } catch (e) { }",
                1) if 'r.style.backgroundColor' not in t2 else t2
            if '__sjBgSync' not in t2:
                t2 += _BG_SYNC_JS
            # 旧版偏好没有版本号，而当时的默认主题是「墨黑」——老用户一旦被写进
            # 这个值，改 DEFAULTS 就对他们不生效。这里读偏好时直接丢弃无版本号的
            # 旧值（一次），回落到默认「白色」；此后主题面板写入的都带 v:2。
            t2 = re.sub(r"    /\* __sjThemeMigrate.*?\n    \}\)\(\);\n", "", t2, flags=re.S)
            t2 = re.sub(r"\n *if \(p && p\.v !== 2\) p = \{\};[^\n]*", "", t2)
            t2 = t2.replace(
                "        var p = parse(raw);",
                "        var p = parse(raw);\n"
                "        if (p && p.v !== 2) p = {};   /* 旧版深色偏好作废，回默认白色 */",
                1)
        if name == 'theme-switcher.js':
            # 写入时打上版本号，之后用户主动选深色不会再被复位
            t2 = t2.replace("        var json = JSON.stringify(p);",
                            "        var json = JSON.stringify({ theme: p.theme, accent: p.accent, font: p.font, v: 2 });", 1)
            # 读取同样丢弃无版本号的旧偏好（页面里的主题面板走这条路径）
            t2 = t2.replace(
                "        var p = parse(raw);\n        if (p.theme && typeof p.theme === 'object') p.theme = p.theme.id;",
                "        var p = parse(raw);\n"
                "        if (p && p.v !== 2) return {};   /* 旧版深色偏好作废，回默认白色 */\n"
                "        if (p.theme && typeof p.theme === 'object') p.theme = p.theme.id;", 1)
        if t2 != t:
            f.write_text(t2, encoding='utf-8')

    # 8) Electron 主进程 / 预加载：数据中心、托盘、导出归档
    _write(dst, 'electron/main.js', MAIN_JS)
    _write(dst, 'electron/preload.js', PRELOAD_JS)
