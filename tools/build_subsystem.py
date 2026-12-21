# -*- coding: utf-8 -*-
"""
从主系统提取「政教处管理系统」独立子系统。

原则：
1. 页面实现只读主系统（E:\榮玲康胶队中小学师生管理系统），旧单文件版本仅作功能范围参考。
2. 每个页面拆成 HTML + 独立 CSS/JS 文件，不再把所有代码塞进一个 HTML。
3. 复用主系统的公共库（common.js / layout.js / 主题 / Bootstrap / Excel/Word 导出）。
4. 输出目录：E:\3 政教处管理系统
"""

import os
import re
import shutil
from pathlib import Path

from legacy_layer import apply_legacy

SRC = Path(r"E:\榮玲康胶队中小学师生管理系统")
DST = Path(r"E:\3 政教处管理系统")
# 旧子系统正式发布版的 app 目录：logo / 图标等视觉资源以它为准，保持外观一致
LEGACY = Path(r"D:\3 政教处管理系统\原生版程序\app")

SHARED_JS = [
    "theme-boot.js",
    "common.js",
    "sj-datepicker.js",
    "theme-switcher.js",
    "ui.js",
    "doc-assets.js",
    "excel-export.js",
    "letterhead.js",
    "word-export.js",
    "batch-import.js",
]

SHARED_LIB = [
    "jquery.min.js",
    "bootstrap.bundle.min.js",
    "bootstrap.min.css",
    "bootstrap-icons.css",
    "xlsx.bundle.js",
    "jszip.min.js",
    "docx.index.umd.js",
    "html2canvas.min.js",
]

SHARED_CSS = ["theme.css", "ds.css", "sj-datepicker.css"]

PAGES = [
    "moral-management.html",
    "week-duty.html",
    "dormitory.html",
    "moral-ledger.html",
    "teacher-moral.html",
    "roster.html",
    "student-detail.html",
    "teacher-detail.html",
    "head-teacher-management.html",   # 旧子系统「班主任管理」，主系统新版实现
    "course-management.html",          # 旧子系统「课程表」，主系统新版实现
]

MENUS_JS = """    var MENUS = [
        { key: 'dashboard', name: '政教处工作台', icon: '<i class="bi bi-house-door"></i>', href: 'dashboard.html' },
        { key: 'rosterTeacher', name: '教职工名册', icon: '<i class="bi bi-people"></i>', href: 'roster.html?type=teacher' },
        { key: 'rosterStudent', name: '学生名册', icon: '<i class="bi bi-people-fill"></i>', href: 'roster.html?type=student' },
        { key: 'headteacher', name: '班主任管理', icon: '<i class="bi bi-person-badge"></i>', href: 'head-teacher-management.html' },
        { key: 'course', name: '课程表', icon: '<i class="bi bi-calendar2-week"></i>', href: 'course-management.html' },
        { key: 'moral', name: '政教管理', icon: '<i class="bi bi-clipboard-check"></i>', href: 'moral-management.html' },
        { key: 'weekduty', name: '值周安排', icon: '<i class="bi bi-calendar-check"></i>', href: 'week-duty.html' },
        { key: 'evalMoral', name: '值周登记', icon: '<i class="bi bi-clipboard2-check"></i>', href: 'teacher-moral.html' },
        { key: 'dormitory', name: '宿舍管理', icon: '<i class="bi bi-door-open"></i>', href: 'dormitory.html' },
        { key: 'moralLedger', name: '政教处台账', icon: '<i class="bi bi-journal-text"></i>', href: 'moral-ledger.html' }
    ];"""

GROUPS_JS = """    var MENU_GROUPS = [
        { title: '', items: ['dashboard'] },
        { title: '名册档案', icon: 'bi bi-people', items: ['rosterTeacher', 'rosterStudent', 'headteacher'] },
        { title: '教务运行', icon: 'bi bi-mortarboard', items: ['course'] },
        { title: '政教处', icon: 'bi bi-shield-check', items: ['moral', 'weekduty', 'evalMoral', 'dormitory', 'moralLedger'] }
    ];"""

DASHBOARD_JS = r"""/**
 * dashboard.js  政教处子系统工作台
 * 页面只保留结构；本文件负责数据总览与模块入口。
 */
SJ.onReady(function () {
    if (!SJ.Auth.guard()) return;

    var $content = Layout.render('dashboard', {
        title: '政教处工作台',
        breadcrumb: '系统首页 / 政教处工作台'
    });

    function count(key, filter) {
        try {
            var list = SJ.Dao.list(key) || [];
            return filter ? list.filter(filter).length : list.length;
        } catch (e) {
            return 0;
        }
    }

    var term = '';
    try { term = SJ.Utils.getCurrentTerm(); } catch (e) {}

    var stats = [
        { label: '学生人数', value: count('sj_students'), icon: 'bi-people-fill' },
        { label: '德育记录', value: count('sj_moral_records'), icon: 'bi-clipboard-check' },
        { label: '值周安排', value: count('sj_week_duty_v1'), icon: 'bi-calendar-check' },
        { label: '住宿登记', value: count('sj_dorm_stay_v1'), icon: 'bi-door-open' }
    ];

    var modules = [
        { name: '政教管理', desc: '学生考勤与德育量化积分、加减分细则、违纪处置登记', href: 'moral-management.html', icon: 'bi-clipboard-check' },
        { name: '值周安排', desc: '按学期与周次编排值周班级、岗位与评分汇总', href: 'week-duty.html', icon: 'bi-calendar-check' },
        { name: '宿舍管理', desc: '楼栋/房间/床位安排、空床统计与住宿异动', href: 'dormitory.html', icon: 'bi-door-open' },
        { name: '政教处台账', desc: '宣传、奖状、宿舍与卫生用品的资产台账与流水', href: 'moral-ledger.html', icon: 'bi-journal-text' },
        { name: '政教处·值周登记', desc: '教师考核口径的值周登记与评分明细', href: 'teacher-moral.html', icon: 'bi-house-fill' },
        { name: '师生名册', desc: '查看学生与教职工基础档案（主系统同版实现）', href: 'roster.html?type=student', icon: 'bi-person-lines-fill' }
    ];

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    var html = '<div class="mg-dash">' +
        '<div class="mg-dash-head">' +
          '<div><h2>政教处工作台</h2><p>当前学期：' + esc(term || '未设置') + '　·　数据与主系统独立，通过「账户面板 → 数据包」导出 / 导入交换</p></div>' +
        '</div>' +
        '<div class="row g-3 mg-dash-stats">' +
          stats.map(function (s) {
            return '<div class="col-6 col-lg-3"><div class="mg-stat">' +
              '<i class="bi ' + s.icon + '"></i><div><strong>' + esc(s.value) + '</strong><span>' + esc(s.label) + '</span></div>' +
            '</div></div>';
          }).join('') +
        '</div>' +
        '<h3 class="mg-dash-title">常用模块</h3>' +
        '<div class="row g-3">' +
          modules.map(function (m) {
            return '<div class="col-12 col-md-6 col-xl-4">' +
              '<a class="mg-module" href="' + esc(m.href) + '">' +
                '<span class="mg-module-icon"><i class="bi ' + m.icon + '"></i></span>' +
                '<span class="mg-module-text"><strong>' + esc(m.name) + '</strong><small>' + esc(m.desc) + '</small></span>' +
                '<i class="bi bi-arrow-right mg-module-arrow"></i>' +
              '</a>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>';

    $content.html(html);
});
"""

DASHBOARD_CSS = r"""/* 政教处工作台私有样式（使用主系统设计令牌） */
.mg-dash{padding:4px 2px 12px}
.mg-dash-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:18px}
.mg-dash-head h2{margin:0;font-size:var(--ds-fs-2xl);font-weight:650;color:var(--ds-text)}
.mg-dash-head p{margin:6px 0 0;font-size:var(--ds-fs-sm);color:var(--ds-text-3)}
.mg-dash-title{margin:22px 0 12px;font-size:var(--ds-fs-lg);font-weight:600;color:var(--ds-text)}
.mg-dash-stats{margin-bottom:4px}
.mg-stat{height:100%;display:flex;align-items:center;gap:14px;padding:18px;border:1px solid var(--ds-line);border-radius:var(--ds-r-3);background:var(--ds-bg-elev-1)}
.mg-stat > i{font-size:26px;color:var(--ds-accent-text)}
.mg-stat strong{display:block;font-size:var(--ds-fs-2xl);line-height:1.1;color:var(--ds-text)}
.mg-stat span{display:block;margin-top:4px;font-size:var(--ds-fs-xs);color:var(--ds-text-3)}
.mg-module{height:100%;display:flex;align-items:flex-start;gap:14px;padding:18px;border:1px solid var(--ds-line);border-radius:var(--ds-r-3);background:var(--ds-bg-elev-1);text-decoration:none;color:inherit;transition:border-color .18s,transform .18s,box-shadow .18s}
.mg-module:hover{border-color:var(--ds-accent);transform:translateY(-2px);box-shadow:var(--ds-shadow-2);text-decoration:none;color:inherit}
.mg-module-icon{width:42px;height:42px;flex:0 0 auto;display:grid;place-items:center;border-radius:var(--ds-r-2);background:color-mix(in srgb,var(--ds-accent) 12%,transparent);color:var(--ds-accent-text);font-size:20px}
.mg-module-text{display:grid;gap:6px;min-width:0}
.mg-module-text strong{font-size:var(--ds-fs-md);font-weight:600;color:var(--ds-text)}
.mg-module-text small{font-size:var(--ds-fs-xs);line-height:1.55;color:var(--ds-text-3)}
.mg-module-arrow{margin-left:auto;color:var(--ds-text-3);font-size:14px}
@media (max-width:768px){.mg-dash-head{flex-direction:column}.mg-module-icon{width:36px;height:36px}}
"""


def read(rel):
    p = SRC / rel
    if not p.exists():
        raise FileNotFoundError(p)
    return p.read_text(encoding="utf-8", errors="ignore")


def write(rel, text):
    p = DST / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding="utf-8")


def copy_file(src_rel, dst_rel):
    src = SRC / src_rel
    dst = DST / dst_rel
    if not src.exists():
        raise FileNotFoundError(src)
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)


def copy_dir(src_rel, dst_rel):
    src = SRC / src_rel
    dst = DST / dst_rel
    if src.exists():
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(src, dst, dirs_exist_ok=True)


def legacy_visual(dst, legacy):
    """把 logo / EXE 图标 / 登录背景图恢复为旧子系统原版，保持外观完全一致。"""
    import struct

    # 1) 高清校徽：旧版 1475px，主系统同名文件是 128px 小图，覆盖回旧版
    for name in ("xuexiaoLOGO.png", "wenjiantou.png", "红色公章.png", "红色文件头.png",
                 "蓝色公章.png", "蓝色文件头.png", "登录页面背景图.png"):
        src = legacy / "tupian" / name
        if not src.exists():
            src = legacy / name  # 旧版部分资源位于 app 根目录
        if src.exists():
            (dst / "tupian").mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst / "tupian" / name)
    # 旧版登录背景图也在 app 根目录放一份，兼容旧 CSS 相对路径
    for name in ("登录页面背景图.png",):
        src = legacy / name
        if src.exists():
            shutil.copy2(src, dst / name)

    # 2) EXE / 窗口图标：旧版「政教处.ico」，同时导出 PNG 供 Electron 使用
    ico = legacy / "政教处.ico"
    if ico.exists():
        try:
            from PIL import Image
            img = Image.open(ico).convert("RGBA")
            # 旧文件是单张 512px 帧：Chromium 的 <img> 能加载却渲染成空白，
            # 窗口标题栏 / 关于卡片都会看不到图标，所以重采样出标准多尺寸帧。
            img.save(dst / "政教处.ico", sizes=[(256, 256), (128, 128), (64, 64),
                                                (48, 48), (32, 32), (24, 24), (16, 16)])
            img.resize((256, 256), Image.LANCZOS).save(dst / "icon.png")
        except Exception as e:
            # PIL 不可用时直接复制旧 ico，至少 exe / 托盘图标正常
            shutil.copy2(ico, dst / "政教处.ico")
            print("  [提示] 多尺寸 ico 生成失败，沿用原 ico：", e)

    # 3) Electron 打包 / 窗口 / 托盘统一改用旧版 ico
    builder = dst / "electron" / "electron-builder.json"
    if builder.exists():
        s = builder.read_text(encoding="utf-8")
        s = s.replace('"icon.png"', '"政教处.ico"')
        builder.write_text(s, encoding="utf-8")
    for rel in ("electron/main.js", "electron/preload.js"):
        p = dst / rel
        if p.exists():
            s = p.read_text(encoding="utf-8")
            s = s.replace("'..', 'icon.png'", "'..', '政教处.ico'")
            p.write_text(s, encoding="utf-8")


def split_inline_in_src_script(html):
    """拆开「带 src 又带内联代码」的 script 标签。

    HTML 规范里带 src 的 script 会忽略内联内容，主系统把 _sysAlert / askConfirm
    写在了 xlsx.bundle.js 那个标签里，所以这两个全局函数从未定义过；拆成两个标签
    后内联部分才真正执行（名册批量删除等依赖它的地方才不会报错）。
    """
    def repl(m):
        src, body = m.group(1), m.group(2)
        if not body.strip():
            return m.group(0)
        return '<script src="' + src + '"></script>\n<script>' + body + '</script>'
    return re.sub(r'<script\s+src="([^"]+)"\s*>([\s\S]*?)</script>', repl, html, flags=re.I)


def async_heavy_libs(html):
    """导出/导入专用的大库改为 async 加载。

    这些库（Excel 读写、Word 生成、截图、文件头公章 base64）只在用户点「导出/导入」
    时才用到，但同步加载会阻塞解析：政教管理页光 doc-assets.js 就有 2.3MB，
    首屏要等它编译完才绘制（实测首绘 237ms → 142ms）。改成 async 后解析不被阻塞，
    实测库在 130ms 内全部就绪，远早于人工点击。
    """
    names = (
        r"jszip\.min\.js", r"docx\.index\.umd\.js",
        r"html2canvas\.min\.js", r"doc-assets\.js",
    )
    # 注意：xlsx.bundle.js 不能异步——excel-export.js 在加载时就把 global.XLSX
    # 赋给闭包变量，异步会导致导出时 XLSX 为 undefined。
    for n in names:
        html = re.sub(
            r'<script\s+src="([^"]*' + n + r'[^"]*)"\s*></script>',
            r'<script async src="\1"></script>',
            html, flags=re.I,
        )
    return html


def extract_inline(html, tag, href, output_rel):
    """把内联 <style>/<script> 抽到单独文件，HTML 中替换为外链。"""
    if tag == "script":
        # 只处理内联脚本，保留原有 <script src="..."> 依赖链
        pattern = re.compile(r"<script\b((?![^>]*\bsrc\s*=)[^>]*)>(.*?)</script>", re.I | re.S)
    else:
        pattern = re.compile(r"<style\b([^>]*)>(.*?)</style>", re.I | re.S)
    matches = list(pattern.finditer(html))
    if not matches:
        return html
    content = "\n\n".join(m.group(2) for m in matches)
    # 注意：JS 字符串里的相对路径由「页面 URL」解析，拆成独立 JS 后不能改；
    # CSS 文件里的 url() 才按样式表自身路径解析，本批页面私有样式没有外链资源。
    write(output_rel, content)

    link = ('<link href="' + href + '" rel="stylesheet">') if tag == "style" else ('<script src="' + href + '"></script>')
    parts = []
    last = 0
    for i, m in enumerate(matches):
        parts.append(html[last:m.start()])
        if i == 0:
            parts.append(link)
        last = m.end()
    parts.append(html[last:])
    return "".join(parts)


def fix_title(html):
    return re.sub(
        r"(<title>)(.*?)(</title>)",
        lambda m: m.group(1) + m.group(2).replace("师生学籍管理系统", "政教处管理系统").replace("师生管理系统", "政教处管理系统") + m.group(3),
        html,
        count=1,
        flags=re.S | re.I,
    )


def build():
    for d in ["pages", "assets/js", "assets/js/pages", "assets/css", "assets/css/pages", "assets/lib", "electron"]:
        (DST / d).mkdir(parents=True, exist_ok=True)

    # 公共脚本 / 样式 / 第三方库
    for f in SHARED_JS:
        copy_file("assets/js/" + f, "assets/js/" + f)
    for f in SHARED_CSS:
        copy_file("assets/css/" + f, "assets/css/" + f)
    for f in SHARED_LIB:
        copy_file("assets/lib/" + f, "assets/lib/" + f)
    copy_dir("assets/lib/fonts", "assets/lib/fonts")

    # 图片与图标
    copy_dir("tupian", "tupian")
    copy_dir("首页图片", "首页图片")
    copy_file("icon.png", "icon.png")

    # 桌面外壳
    main_js = read("electron/main.js").replace("title: '榮玲康胶队中小学管理系统'", "title: '政教处管理系统'")
    write("electron/main.js", main_js)
    copy_file("electron/preload.js", "electron/preload.js")
    node_src = SRC / "electron" / "node_modules"
    node_dst = DST / "electron" / "node_modules"
    if node_src.exists() and not (node_dst / "electron-builder" / "package.json").exists():
        print("复制 Electron 打包依赖（约 450MB）…")
        shutil.copytree(node_src, node_dst, dirs_exist_ok=True)

    # 精简布局菜单：只保留本子系统页面，其他实现仍与主系统一致
    layout = read("assets/js/layout.js")
    layout = re.sub(r"    var MENUS = \[.*?\n    \];", MENUS_JS, layout, count=1, flags=re.S)
    layout = re.sub(r"    var MENU_GROUPS = \[.*?\n    \];", GROUPS_JS, layout, count=1, flags=re.S)
    # 内容区同时挂 app-content：ds.css 里 .app-content.is-fill 那套
    #「整页不滚 + 表格卡片内部滚动 + 表头吸顶」的规则才能命中（否则页面整体滚动，表头跟着滚走）
    layout = layout.replace(
        '<main class="app-content" id="main-content"></main>',
        '<main class="content app-content" id="main-content"></main>',
    )
    layout = layout.replace(
        '<main class="content" id="main-content"></main>',
        '<main class="content app-content" id="main-content"></main>',
    )
    write("assets/js/layout.js", layout)

    # 登录页：同样拆出 CSS/JS
    login = read("index.html")
    login = fix_title(login)
    login = login.replace("师生管理系统", "政教处管理系统")
    login = extract_inline(login, "style", "assets/css/pages/login.css", "assets/css/pages/login.css")
    login = extract_inline(login, "script", "assets/js/pages/login.js", "assets/js/pages/login.js")
    write("index.html", login)

    # 业务页面：保留主系统最新实现，仅做拆分与标题适配
    for name in PAGES:
        html = read("pages/" + name)
        html = fix_title(html)
        stem = Path(name).stem
        html = extract_inline(html, "style", "../assets/css/pages/" + stem + ".css", "assets/css/pages/" + stem + ".css")
        html = extract_inline(html, "script", "../assets/js/pages/" + stem + ".js", "assets/js/pages/" + stem + ".js")
        html = split_inline_in_src_script(html)
        html = async_heavy_libs(html)
        write("pages/" + name, html)

    # 政教管理公示表：列头吸顶（主系统内联样式里没有这条，重建后补上，避免被覆盖丢失）
    mm_css_path = DST / "assets" / "css" / "pages" / "moral-management.css"
    if mm_css_path.exists():
        css = mm_css_path.read_text(encoding="utf-8")
        if "column-head-sticky-patch" not in css:
            css += ("\n/* column-head-sticky-patch: 公示表很长，滚动时列名要一直可见（大标题行仍随内容滚走） */\n"
                    ".moral-table thead tr:nth-child(2) > th{position:sticky;top:0;z-index:3;background:var(--ds-bg-elev-2)}\n")
            mm_css_path.write_text(css, encoding="utf-8")

    # 独立工作台（沿用主系统 Layout/主题，内容只指向本子系统模块）
    write("assets/js/pages/dashboard.js", DASHBOARD_JS)
    write("assets/css/pages/dashboard.css", DASHBOARD_CSS)
    dashboard = """<!DOCTYPE html>
<html lang="zh-CN" data-theme="ink" data-accent="brass" data-font="std">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<title>政教处工作台 - 政教处管理系统</title>
<script src="../assets/js/theme-boot.js"></script>
<link href="../assets/lib/bootstrap.min.css" rel="stylesheet">
<link href="../assets/lib/bootstrap-icons.css" rel="stylesheet">
<link href="../assets/css/theme.css" rel="stylesheet">
<link href="../assets/css/ds.css" rel="stylesheet">
<link href="../assets/css/pages/dashboard.css" rel="stylesheet">
<link rel="icon" type="image/png" href="../tupian/xuexiaoLOGO.png">
</head>
<body>
<div id="app"></div>
<script src="../assets/lib/jquery.min.js"></script>
<script src="../assets/lib/bootstrap.bundle.min.js"></script>
<script src="../assets/js/common.js"></script>
<script src="../assets/js/sj-datepicker.js"></script>
<script src="../assets/js/layout.js"></script>
<script src="../assets/js/theme-switcher.js"></script>
<script src="../assets/js/ui.js"></script>
<script src="../assets/js/pages/dashboard.js"></script>
</body>
</html>
"""
    write("pages/dashboard.html", dashboard)

    # 打包配置
    write(
        "package.json",
        """{
  "name": "moral-affairs-system",
  "version": "1.0.0",
  "description": "政教处管理系统 - 独立桌面版",
  "main": "electron/main.js",
  "private": true,
  "scripts": {
    "dist": "electron-builder --config electron/electron-builder.json"
  }
}
""",
    )
    write(
        "electron/electron-builder.json",
        """{
  "appId": "com.school.moral",
  "productName": "政教处管理系统",
  "electronVersion": "28.3.3",
  "extraMetadata": {
    "name": "moral-affairs-system",
    "version": "1.0.0",
    "main": "electron/main.js"
  },
  "directories": {
    "output": "E:/3 政教处管理系统/electron/dist-electron"
  },
  "files": [
    "index.html",
    "icon.png",
    "pages/**/*",
    "assets/**/*",
    "tupian/**/*",
    "首页图片/**/*",
    "electron/main.js",
    "electron/preload.js",
    "!electron/node_modules/**",
    "!electron/dist-electron/**",
    "!tools/**",
    "!**/*.bak"
  ],
  "win": {
    "target": [{ "target": "nsis", "arch": ["x64"] }],
    "icon": "icon.png"
  },
  "nsis": {
    "oneClick": false,
    "allowToChangeInstallationDirectory": true,
    "createDesktopShortcut": true,
    "createStartMenuShortcut": true,
    "shortcutName": "政教处管理系统"
  }
}
""",
    )

    # 覆盖为旧子系统外壳：登录/激活页、顶部模块栏、数据中心目录与导出归档
    apply_legacy(DST, SRC)

    # 视觉资源以旧子系统为准：高清校徽 / 政教处.ico / 登录背景图
    # 放在最后执行，确保覆盖外壳与打包配置里所有 icon 引用
    legacy_visual(DST, LEGACY)

    print("完成：", DST)


if __name__ == "__main__":
    build()
