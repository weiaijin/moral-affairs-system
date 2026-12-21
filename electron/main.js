/**
 * electron/main.js  政教处管理系统桌面外壳（旧子系统行为兼容版）
 * - 数据中心：如旧版一样在数据中心根下按学期自动建项目文件夹
 * - 导出归类：页面导出的表格/文档/模板自动进入对应项目子目录
 * - 托盘菜单：打开数据目录
 * - 安全：关闭 nodeIntegration，页面只通过 NativeBridge 访问受限能力
 */
var { app, BrowserWindow, Menu, ipcMain, dialog, shell, screen, Tray, nativeImage } = require('electron');
var path = require('path');
var fs = require('fs');
var thumbLib = require('./photo-thumb');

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
    return path.join(__dirname, '..', '政教处.ico');
}
function loadAppIcon() {
    var p = appIconPath();
    var img = nativeImage.createFromPath(p);
    if (!img.isEmpty()) return img;
    var alt = /\.ico$/i.test(p) ? path.join(__dirname, '..', '政教处.ico') : path.join(__dirname, '..', '政教处.ico');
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


var PROJECT_FOLDERS = {
    '教职工名册': ['表格', '下载模板'],
    '学生名册':   ['表格', '下载模板', '文档'],
    '班主任管理': ['表格', '下载模板'],
    '课程管理':   ['表格', '下载模板'],
    '课程表':     ['表格', '下载模板', '文档'],
    '政教管理':   ['表格', '下载模板', '文档'],
    '值周安排':   ['文档', '下载模板'],
    '值周登记':   ['表格', '下载模板'],
    '宿舍管理':   ['表格', '下载模板'],
    '政教处台账': ['表格', '下载模板'],
    '数据备份':   ['历史快照'],
    '数据包':     [],
    '证件照':     ['学生', '教职工'],
    // 首页轮播图：用户把图片直接放进该文件夹，工作台自动读取并按最新在前轮播
    '首页图片':   []
};
var EXPORT_PROJECTS = {
    moral: '政教管理', moralManagement: '政教管理',
    moralLedger: '政教处台账', ledger: '政教处台账',
    dorm: '宿舍管理', dormitory: '宿舍管理',
    eval: '值周登记', evalMoral: '值周登记',
    weekduty: '值周安排',
    headteacher: '班主任管理',
    course: '课程管理', courseManagement: '课程管理',
    schedule: '课程表', teacherStatus: '课程表', scheduleManagement: '课程表',
    rosterStudent: '学生名册', studentDetail: '学生名册',
    rosterTeacher: '教职工名册', teacherDetail: '教职工名册',
    backup: '数据备份', databackup: '数据备份'
};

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
/* 其它系统/旧版遗留的项目目录：自动清理其中不含任何文件的空目录（有数据的保留） */
function _dcDirHasFile(dir) {
    var ents = [];
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return false; }
    for (var i = 0; i < ents.length; i++) {
        var full = path.join(dir, ents[i].name);
        if (ents[i].isDirectory()) { if (_dcDirHasFile(full)) return true; }
        else return true;
    }
    return false;
}
function pruneLegacyProjectFolders(root) {
    var ents = [];
    try { ents = fs.readdirSync(root, { withFileTypes: true }); } catch (e) { return; }
    ents.forEach(function (en) {
        if (!en.isDirectory() || en.name.charAt(0) === '.') return;
        if (Object.prototype.hasOwnProperty.call(PROJECT_FOLDERS, en.name)) return;
        var p = path.join(root, en.name);
        try { if (!_dcDirHasFile(p)) fs.rmSync(p, { recursive: true, force: true }); } catch (e) {}
    });
}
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
        pruneLegacyProjectFolders(root);
        ensureStudentPhotoFolders(root);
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
/* ===== 学生证件照：按 年级\班级 分目录管理 =====
   约定：数据中心\{学期}\证件照\学生\{年级}\{班级}\{姓名}.jpg
   - 姓名→年级/班级 从 backup.json 的 STUDENTS+GRADES+CLASSES 关联解析
   - 按 backup.json 的 mtime 缓存，避免每次找照片都读大 JSON
   - 兼容：旧版平铺 证件照\学生\{姓名}.jpg 及任意层级子目录仍可命中 */
function _safeDirName(s) { return String(s || '').replace(/[\\/:*?"<>|\r\n\t]/g, '').trim(); }
var __stuPhotoMap = { mtime: -1, data: null };
function studentPhotoMap() {
    var bk = path.join(systemDataDir(), 'backup.json');
    var mt = 0;
    try { mt = fs.statSync(bk).mtimeMs; } catch (e) { return null; }
    if (__stuPhotoMap.data && __stuPhotoMap.mtime === mt) return __stuPhotoMap.data;
    var obj = null;
    try { obj = JSON.parse(fs.readFileSync(bk, 'utf8')); } catch (e) { return null; }
    var d = (obj && obj.data) ? obj.data : (obj || {});
    var grades = {}, classes = {}, map = {};
    try { (d.GRADES || []).forEach(function (g) { grades[g.id] = _safeDirName(g.name); }); } catch (e) {}
    try { (d.CLASSES || []).forEach(function (c) { classes[c.id] = c; }); } catch (e) {}
    try {
        (d.STUDENTS || []).forEach(function (s) {
            if (!s || !s.name) return;
            var cls = classes[s.classId] || {};
            var gname = grades[s.gradeId] || (cls.gradeId ? grades[cls.gradeId] : '') || s.gradeName || '';
            var cname = _safeDirName(cls.name || s.className || '');
            map[String(s.name).trim()] = { grade: _safeDirName(gname), cls: cname };
        });
    } catch (e) {}
    __stuPhotoMap = { mtime: mt, data: map };
    return map;
}
function ensureStudentPhotoFolders(root) {
    try {
        var spm = studentPhotoMap();
        if (!spm) return;
        var stuRoot = path.join(root, '证件照', '学生');
        fs.mkdirSync(stuRoot, { recursive: true });
        var seen = {};
        Object.keys(spm).forEach(function (nm) {
            var gc = spm[nm];
            if (!gc || !gc.grade || !gc.cls) return;
            var key = gc.grade + '|' + gc.cls;
            if (seen[key]) return;
            seen[key] = 1;
            fs.mkdirSync(path.join(stuRoot, gc.grade, gc.cls), { recursive: true });
        });
    } catch (e) {}
}
function photoFile(kind, name, term) {
    var nm = String(name || '').trim().replace(/[\\/:*?"<>|\r\n\t]/g, '');
    if (!nm) return '';
    var isStu = (kind === 'student');
    var t = normalizeTerm(term || localTerm());
    var roots = [];
    function push(d) { if (d && roots.indexOf(d) < 0) roots.push(d); }
    // 学生：优先按 年级\班级 精确目录定位（找不到会自动回退到下面的平铺/递归路径）
    if (isStu) {
        var spm = studentPhotoMap();
        var gc = spm && spm[nm];
        if (gc && gc.grade) {
            push(path.join(dataCenter(), t, '证件照', '学生', gc.grade, gc.cls || ''));
        }
    }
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
/* 另存为（带默认目录）：defaultProject 为数据中心学期下的项目文件夹名（如「数据包」），
   对话框默认就停在该目录，用户仍可改到桌面 / U 盘；返回真实保存路径供「导出完成」弹窗用。 */
ipcMain.handle('native:save-file-as', async function (_evt, fileName, arrayBuffer, defaultProject) {
    try {
        var name = String(fileName || 'file').replace(/[\\/:*?"<>|]/g, '_');
        var ext = name.split('.').pop() || 'bin';
        var dir = '';
        if (defaultProject) {
            try { ensureTermFolders(localTerm()); } catch (e) {}
            dir = path.join(termDir(localTerm()), String(defaultProject).replace(/[\\/:*?"<>|]/g, '_'));
            try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { dir = ''; }
        }
        var win = BrowserWindow.getFocusedWindow() || mainWindow;
        var res = await dialog.showSaveDialog(win, {
            title: '保存文件',
            defaultPath: dir ? path.join(dir, name) : name,
            filters: [{ name: '文件', extensions: [ext] }]
        });
        if (res.canceled || !res.filePath) return { ok: false, canceled: true };
        await fs.promises.writeFile(res.filePath, Buffer.from(new Uint8Array(arrayBuffer)));
        return { ok: true, path: res.filePath };
    } catch (e) { return { ok: false, msg: String(e && e.message || e) }; }
});

ipcMain.on('native:get-data-paths', function (evt, term) { evt.returnValue = dataPaths(term); });
ipcMain.handle('native:ensure-term-folders', function (_evt, term) { return ensureTermFolders(term); });
ipcMain.handle('native:open-data-dir', function () { return shell.openPath(dataCenter()); });
// 「导出完成」弹窗用：在资源管理器中定位到刚导出的文件（选中它）
ipcMain.handle('native:show-item', function (_evt, p) {
    try {
        var target = String(p || '');
        if (!target) return false;
        if (fs.existsSync(target)) { shell.showItemInFolder(target); return true; }
        // 文件被移动/改名时：退一步打开它所在的文件夹，至少别让按钮看起来“没反应”
        var dir = path.dirname(target);
        if (dir && fs.existsSync(dir)) { shell.openPath(dir); return true; }
        return false;
    } catch (e) { console.warn('[导出] 定位文件失败:', e); return false; }
});
/* 「打开文件」：先确认文件还在，再交给系统默认程序；返回 {ok,msg} 便于前端提示 */
ipcMain.handle('native:open-file', async function (_evt, p) {
    try {
        var target = String(p || '');
        if (!target) return { ok: false, msg: '文件路径为空' };
        if (!fs.existsSync(target)) return { ok: false, msg: '文件不存在，可能已被移动或删除' };
        var err = await shell.openPath(target);
        if (err) return { ok: false, msg: String(err) };
        return { ok: true };
    } catch (e) { return { ok: false, msg: String((e && e.message) || e) }; }
});
ipcMain.handle('native:save-export', function (_evt, fileName, arrayBuffer, moduleKey) {
    try {
        var name = String(fileName || '导出文件').replace(/[\\/:*?"<>|]/g, '_');
        var term = dataPaths().currentTerm;
        var root = ensureTermFolders(term);
        var project = EXPORT_PROJECTS[String(moduleKey || '')] || '政教管理';
        var isTemplate = /模板|模版/.test(name);
        var sub;
        if (isTemplate) sub = '下载模板';
        else if (project === '数据备份') sub = '历史快照';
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
/* 数据包导出：直接写入 数据中心\当前学期\数据包\（不弹系统另存为框），返回 { ok, path } */
ipcMain.handle('native:save-package', async function (_evt, fileName, arrayBuffer) {
    try {
        var name = String(fileName || '数据包').replace(/[\\/:*?"<>|]/g, '_');
        var term = dataPaths().currentTerm;
        var root = ensureTermFolders(term);
        var dir = path.join(root, '数据包');
        fs.mkdirSync(dir, { recursive: true });
        var target = path.join(dir, name);
        if (fs.existsSync(target)) {
            var d = new Date();
            var stamp = d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) +
                '-' + ('0' + d.getHours()).slice(-2) + ('0' + d.getMinutes()).slice(-2) + ('0' + d.getSeconds()).slice(-2);
            var dot = name.lastIndexOf('.');
            target = path.join(dir, dot > 0 ? name.slice(0, dot) + '_' + stamp + name.slice(dot) : name + '_' + stamp);
        }
        await fs.promises.writeFile(target, Buffer.from(new Uint8Array(arrayBuffer)));
        return { ok: true, path: target };
    } catch (e) { return { ok: false, msg: String((e && e.message) || e) }; }
});
/* ============ 首页轮播图：数据中心\{学期}\首页图片 ============ */
var BANNER_EXTS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'];
function bannerDir(term) {
    var t = normalizeTerm(term || localTerm());
    return path.join(termDir(t), '首页图片');
}
function listBannerFiles(dir) {
    var out = [];
    try {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.readdirSync(dir, { withFileTypes: true }).forEach(function (en) {
            if (!en.isFile()) return;
            var ext = String(en.name).split('.').pop().toLowerCase();
            if (BANNER_EXTS.indexOf(ext) < 0) return;
            var st = null;
            try { st = fs.statSync(path.join(dir, en.name)); } catch (e) { return; }
            out.push({ name: en.name, size: st.size, mtime: st.mtime ? st.mtime.toISOString() : null, dir: dir });
        });
    } catch (e) { console.warn('[首页图片] 读取失败:', e); }
    return out;
}
ipcMain.handle('native:list-banner-images', function (_evt, term) {
    var t = normalizeTerm(term || localTerm());
    var dir = bannerDir(t);
    var files = [];
    try { ensureTermFolders(t); } catch (e) {}
    files = listBannerFiles(dir);
    files.sort(function (a, b) { return String(b.mtime || '').localeCompare(String(a.mtime || '')); });
    return { dir: dir, term: t, files: files };
});

function windowStateFile() { return path.join(app.getPath('userData'), 'window-state.json'); }
function loadWindowState() {
    try {
        var s = JSON.parse(fs.readFileSync(windowStateFile(), 'utf8'));
        if (s && typeof s.width === 'number' && typeof s.height === 'number') return s;
    } catch (e) {}
    return null;
}
/* 窗口尺寸兜底：历史版本把「最大化时的整屏尺寸」写进了 window-state.json，
   于是点还原后窗口仍然占满高度（看起来上下贴边、只往左缩）。这里统一换算成
   正常窗口尺寸（上限 92% 工作区，超了就落回 86%/88% 默认）。 */
function saneWindowSize(w, h, wa) {
    var maxW = Math.max(1024, Math.round(wa.width * 0.92));
    var maxH = Math.max(640, Math.round(wa.height * 0.92));
    if (!w || w > maxW) w = Math.round(wa.width * 0.86);
    if (!h || h > maxH) h = Math.round(wa.height * 0.88);
    w = Math.max(1024, Math.min(w, wa.width));
    h = Math.max(640, Math.min(h, wa.height));
    return { w: w, h: h };
}
function saveWindowState() {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try {
        var wa = screen.getDisplayMatching(mainWindow.getBounds()).workAreaSize;
        var b = mainWindow.getNormalBounds ? mainWindow.getNormalBounds() : mainWindow.getBounds();
        var s = saneWindowSize(b.width, b.height, wa);
        fs.writeFileSync(windowStateFile(), JSON.stringify({ width: s.w, height: s.h, x: b.x, y: b.y }));
    } catch (e) {}
}

function createWindow() {
    var waRect = screen.getPrimaryDisplay().workArea;
    var wa = screen.getPrimaryDisplay().workAreaSize;
    var saved = loadWindowState();
    var sz = saneWindowSize(saved && saved.width, saved && saved.height, wa);
    var w = sz.w, h = sz.h;
    // 居中：没有记忆坐标、或记忆坐标贴在屏幕边缘（以前还原后停在左上角）时，一律居中
    var cx = Math.round(waRect.x + (waRect.width - w) / 2);
    var cy = Math.round(waRect.y + (waRect.height - h) / 2);
    var px = saved && typeof saved.x === 'number' ? saved.x : cx;
    var py = saved && typeof saved.y === 'number' ? saved.y : cy;
    if (saved && (px <= waRect.x + 2 || py <= waRect.y + 2 ||
                  px + w >= waRect.x + waRect.width - 2 || py + h >= waRect.y + waRect.height - 2)) {
        px = cx; py = cy;
    }
    mainWindow = new BrowserWindow({
        width: w, height: h,
        x: px, y: py,
        minWidth: 1024, minHeight: 640, show: false, backgroundColor: themeBgColor(),
        title: '政教处管理系统', frame: false,
        icon: loadAppIcon(),
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false, contextIsolation: true, sandbox: false, webSecurity: true
        }
    });
    mainWindow.loadFile(path.join(__dirname, '..', 'index.html'));
    // 启动即满屏：先最大化再显示，避免"先小窗再撑开"的跳动。
    // 用户点还原时落回 saved 的常规尺寸（没有就用工作区 86%/88%）。
    mainWindow.once('ready-to-show', function () {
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
/* ===== 自动快照（对齐旧系统「数据中心\学期\数据备份」） =====
   数据本体只存在 {数据中心}\.系统数据\backup.json，每次保存整份覆盖写。
   这里在三个时点把主数据镜像到学期目录，让「数据恢复」能直接列出并选回：
     · 每次保存      → 数据备份\数据备份.json（当前最新，随时是最后一份好数据）
     · 每天首次保存  → 历史快照\每日_YYYYMMDD.json（保留最近 14 份）
     · 退出程序      → 历史快照\退出前_YYYYMMDD-HHmmss.json（保留最近 5 份）
   只镜像「能 JSON 解析且体积合理」的文件，避免把写坏的主文件固化成快照。 */
function backupFolder() { return path.join(termDir(localTerm()), '数据备份'); }
function snapFolder() { return path.join(backupFolder(), '历史快照'); }
function pad2(n) { return ('0' + n).slice(-2); }
function dayStamp(d) { d = d || new Date(); return '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()); }
function fullStamp(d) {
    d = d || new Date();
    return dayStamp(d) + '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
}
function mainBackupFile() { return path.join(systemDataDir(), 'backup.json'); }
function copyIfValid(src, dst) {
    try {
        if (!fs.existsSync(src)) return false;
        var st = fs.statSync(src);
        if (!st.isFile() || st.size < 64) return false;
        JSON.parse(fs.readFileSync(src, 'utf8'));
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(src, dst);
        return true;
    } catch (e) { return false; }
}
function pruneSnapshots(prefix, keep) {
    try {
        var dir = snapFolder();
        var list = fs.readdirSync(dir).filter(function (n) {
            return n.indexOf(prefix) === 0 && /\.json$/i.test(n);
        }).map(function (n) {
            var t = 0;
            try { t = fs.statSync(path.join(dir, n)).mtimeMs; } catch (e) {}
            return { n: n, t: t };
        }).sort(function (a, b) { return b.t - a.t; });
        if (list.length <= keep) return;
        list.slice(keep).forEach(function (x) {
            try { fs.unlinkSync(path.join(dir, x.n)); } catch (e) {}
        });
    } catch (e) {}
}
function mirrorBackupNow() {
    try {
        fs.mkdirSync(snapFolder(), { recursive: true });
        var src = mainBackupFile();
        copyIfValid(src, path.join(backupFolder(), '数据备份.json'));
        var daily = path.join(snapFolder(), '每日_' + dayStamp() + '.json');
        if (!fs.existsSync(daily) && copyIfValid(src, daily)) pruneSnapshots('每日_', 14);
        return true;
    } catch (e) { return false; }
}
var _quitSnapDone = false;
function quitSnapshot() {
    if (_quitSnapDone) return;
    _quitSnapDone = true;
    try {
        fs.mkdirSync(snapFolder(), { recursive: true });
        if (copyIfValid(mainBackupFile(), path.join(snapFolder(), '退出前_' + fullStamp() + '.json'))) {
            pruneSnapshots('退出前_', 5);
        }
    } catch (e) {}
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

/* 还原（取消最大化）后，若窗口贴在屏幕上下左右任一边（旧行为：停在左上角、右边留空），
   自动移到屏幕中央，做到「上下左右留边居中」。用户自己摆过的普通位置不动。 */
function centerWindowIfFlush(win) {
    if (!win || win.isDestroyed() || win.isMaximized() || win.isFullScreen()) return;
    try {
        var wa = screen.getDisplayMatching(win.getBounds()).workArea;
        var b = win.getBounds();
        var flush = b.x <= wa.x + 2 || b.y <= wa.y + 2 ||
                    b.x + b.width >= wa.x + wa.width - 2 || b.y + b.height >= wa.y + wa.height - 2;
        if (flush) win.center();
    } catch (e) {}
}
ipcMain.handle('sys:window', function (evt, act) {
    var win = BrowserWindow.fromWebContents(evt.sender) || mainWindow;
    if (!win || win.isDestroyed()) return false;
    try {
        if (act === 'min') win.minimize();
        else if (act === 'max') {
            if (win.isMaximized()) {
                win.unmaximize();
                // unmaximize 是异步的：稍后再判断并居中，否则读到的还是最大化时的 bounds
                setTimeout(function () { centerWindowIfFlush(win); }, 90);
            } else win.maximize();
        }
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
/* 重置前留一份命名快照：把当前 backup.json 复制到 历史快照\重置前_<时间>.json */
ipcMain.handle('sys:snapshot-now', function (_evt, prefix) {
    try {
        var cur = mainBackupFile();
        if (!fs.existsSync(cur)) return { ok: false, msg: '主备份文件不存在' };
        var stt = fs.statSync(cur);
        if (!stt.isFile() || stt.size < 64) return { ok: false, msg: '主备份文件异常' };
        JSON.parse(fs.readFileSync(cur, 'utf8'));
        var dir = snapFolder();
        fs.mkdirSync(dir, { recursive: true });
        var tag = String(prefix || '快照').replace(/[\\/:*?"<>|]/g, '_');
        var dst = path.join(dir, tag + '_' + fullStamp() + '.json');
        fs.copyFileSync(cur, dst);
        return { ok: true, path: dst };
    } catch (e) {
        return { ok: false, msg: String(e && e.message || e) };
    }
});
ipcMain.handle('sys:snapshots', function () { return snapshotList(); });
// 渲染层每次成功写入 backup.json 后发这个事件：主进程负责镜像 + 每日快照
ipcMain.on('native:after-backup', function () {
    mirrorBackupNow();
    try { ensureStudentPhotoFolders(termDir(localTerm())); } catch (e) {}
});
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
        mirrorBackupNow();
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.reload();
        return { ok: true };
    } catch (e) { return { ok: false, msg: String(e.message || e) }; }
});
ipcMain.handle('sys:open-folder', function (_evt, p) { try { return shell.openPath(p || dataCenter()); } catch (e) { return false; } });
// 用系统浏览器打开外部链接（GitHub Release 下载页等），仅放行 http/https
ipcMain.handle('sys:open-external', function (_evt, url) {
    try {
        var u = String(url || '');
        if (!/^https?:\/\//i.test(u)) return false;
        return shell.openExternal(u);
    } catch (e) { return false; }
});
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


/* 证件照缩略图后台预热：空闲时分批把数据中心证件照生成 160px 缩略图缓存，
   避免界面首次渲染大图时卡顿（每批 40ms，批间让出 60ms）。 */
function warmPhotoThumbs() {
    setTimeout(function () {
        try {
            var root = termDir(localTerm());
            var sys = systemDataDir();
            var files = [];
            var exts = { '.jpg': 1, '.jpeg': 1, '.png': 1, '.bmp': 1, '.webp': 1 };
            function walk(d, depth) {
                if (depth > 4) return;
                var ents = [];
                try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
                ents.forEach(function (en) {
                    var full = path.join(d, en.name);
                    if (en.isDirectory()) walk(full, depth + 1);
                    else if (exts[path.extname(en.name).toLowerCase()]) files.push(full);
                });
            }
            var photoRoot = path.join(root, '证件照');
            if (fs.existsSync(photoRoot)) walk(photoRoot, 0);
            if (!files.length) return;
            var i = 0;
            function step() {
                var end = Date.now() + 40;
                while (i < files.length && Date.now() < end) {
                    var f = files[i++];
                    try { thumbLib.thumbDataUrl(f, 160, sys); } catch (e) {}
                }
                if (i < files.length) setTimeout(step, 60);
            }
            step();
        } catch (e) {}
    }, 1200);
}

app.whenReady().then(function () {
    ensureTermFolders(localTerm());
    try { warmPhotoThumbs(); } catch (e) {}
    // 启动先补一次镜像：旧版本只写 .系统数据\backup.json，学期「数据备份」是空的
    try { mirrorBackupNow(); } catch (e) {}
    createWindow();
    createTray();
    app.on('activate', function () { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', function () { if (process.platform !== 'darwin') app.quit(); });
// 退出前留一份：误删/误改后能回到上一次关闭时的状态
app.on('before-quit', function () { try { quitSnapshot(); } catch (e) {} });
