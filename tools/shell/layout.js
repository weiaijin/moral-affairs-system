
/**
 * ===================================================================
 * layout.js  公共布局注入工具（侧边菜单栏 + 顶部导航栏）
 * ===================================================================
 * 用法：在受保护页面 body 内放一个 <div id="app"></div>，
 *      调用 Layout.render('dashboard', { title:'首页', breadcrumb:'首页' }) 即可注入
 *      完整的 Admin 框架（侧边栏 + 顶栏），页面只需填充主内容区。
 *
 * 依赖：common.js (SJ.Auth / SJ.ENV)，Bootstrap 5，jQuery
 */

(function (global) {
    'use strict';

    // 菜单项配置（按学校实际处室业务条线分组，渲染顺序以 MENU_GROUPS 为准）
    var MENUS = [
        { key: 'dashboard', name: '系统首页', icon: '🏠', href: 'dashboard.html' },
        { key: 'ai',        name: 'AI助手', icon: '🤖', href: 'ai-assistant.html' },
        // —— 办公室 ——
        { key: 'rosterTeacher', name: '教职工名册', icon: '📋', href: 'roster.html?type=teacher' },
        { key: 'position',  name: '职务管理', icon: '🎖', href: 'position-management.html' },
        { key: 'schooldocs', name: '学校档案', icon: '🗂', href: 'school-docs.html' },
        // —— 教务处 ——
        { key: 'rosterStudent', name: '学生名册', icon: '📑', href: 'roster.html?type=student' },
        { key: 'grade',     name: '年级管理', icon: '📚', href: 'grade.html' },
        { key: 'subject',   name: '学科管理', icon: '📖', href: 'subject-management.html' },
        { key: 'term',      name: '学期管理', icon: '📅', href: 'term-management.html' },
        { key: 'course',    name: '课程表', icon: '📗', href: 'course-management.html' },
        { key: 'scheduleView', name: '课程表', icon: '📆', href: 'schedule-view.html' },
        { key: 'schedule',  name: '课程编排', icon: '📆', href: 'schedule-management.html' },
        { key: 'score',     name: '成绩管理', icon: '📈', href: 'score-management.html' },
        { key: 'exam',      name: '考试管理', icon: '📝', href: 'exam-management.html' },
        { key: 'award',     name: '奖项管理', icon: '🏆', href: 'award-management.html' },
        { key: 'textbook',  name: '教材台账', icon: '📒', href: 'textbook-ledger.html' },
        // —— 政教处 ——
        { key: 'classeval',  name: '班级评比', icon: '🚩', href: 'class-evaluation.html' },
        { key: 'moral',      name: '政教管理', icon: '📋', href: 'moral-management.html' },
        { key: 'weekduty',   name: '值周安排', icon: '🗓', href: 'week-duty.html' },
        { key: 'dormitory',  name: '宿舍管理', icon: '🛏', href: 'dormitory.html' },
        // —— 财务处 ——
        { key: 'fee',       name: '学杂费管理', icon: '💳', href: 'fee-management.html' },
        { key: 'mealfee',   name: '伙食费收缴', icon: '🍚', href: 'meal-fee-management.html' },
        { key: 'mealfinance', name: '伙食费收支', icon: '💰', href: 'meal-finance-management.html' },
        { key: 'supermarket', name: '超市台账', icon: '🛒', href: 'supermarket-ledger.html' },
        { key: 'canteen',   name: '食堂台账', icon: '🍱', href: 'canteen-ledger.html' },
        // —— 总务处 ——
        { key: 'schoolledger', name: '学校台账', icon: '🏢', href: 'school-ledger.html' },
        { key: 'library',   name: '图书馆台账', icon: '📕', href: 'library-ledger.html' },
        { key: 'uniform',   name: '校服台账', icon: '👔', href: 'uniform-ledger.html' },
        // —— 教师考核 ——
        { key: 'teacherEval', name: '教师考核', icon: '📊', href: 'teacher-evaluation.html' }
    ];

    // 菜单分组：与学校实际处室一一对应；title 为空表示不显示组标题（首页/系统设置）
    var MENU_GROUPS = [
        { title: '',     items: ['dashboard', 'ai'] },
        { title: '办公室', icon: 'bi bi-briefcase', items: ['rosterTeacher', 'workcard', 'position', 'schooldocs'] },
        { title: '教务处', icon: 'bi bi-mortarboard', items: ['rosterStudent', 'card', 'grade', 'subject', 'term', 'course', 'scheduleView', 'schedule', 'score', 'exam', 'award', 'textbook'] },
        { title: '政教处', icon: 'bi bi-shield-check', items: ['classeval', 'moral', 'weekduty', 'dormitory'] },
        { title: '财务处', icon: 'bi bi-cash-coin', items: ['fee', 'mealfee', 'mealfinance', 'supermarket', 'canteen'] },
        { title: '总务处', icon: 'bi bi-tools', items: ['schoolledger', 'library', 'uniform'] },
        { title: '',     items: ['teacherEval'] }
    ];

    // 详情页（非独立菜单项）→ 菜单高亮 key
    var ACTIVE_KEY_MAP = {
        teacherDetail: 'rosterTeacher',
        studentDetail: 'rosterStudent'
    };

    // 当前页面映射后的菜单 key（render 时记录），用于获取所属部门名
    var currentActiveKey = '';

    /**
     * 获取指定菜单 key 所属的部门名（左侧导航栏分组标题）
     * @param {string} [key] 菜单 key，不传则取当前页面
     * @returns {string} 部门名（如"教务处"）；首页/系统设置等无分组返回 ''
     */
    function getDeptName(key) {
        key = key || currentActiveKey;
        for (var i = 0; i < MENU_GROUPS.length; i++) {
            var g = MENU_GROUPS[i];
            if (g.title && g.items.indexOf(key) >= 0) return g.title;
        }
        return '';
    }

    /**
     * 获取当前页面所属的部门名（左侧导航栏分组标题）
     * @returns {string} 部门名，无分组返回 ''
     */
    function getCurrentDept() {
        return getDeptName(currentActiveKey);
    }

    /**
     * 渲染完整布局
     * @param {string} activeKey 当前激活菜单 key
     * @param {object} opts      { title, breadcrumb }
     * @returns {jQuery} 主内容区容器（#main-content），页面再往里塞内容
     */
    // 检测 URL 参数
    function _getQuery(name) {
        var m = location.search.match(new RegExp('[?&]' + name + '=([^&]*)'));
        return m ? decodeURIComponent(m[1]) : '';
    }

    // 顶栏不随页面切换重建：把页面渲染 key 映射到顶栏按钮的 hash，只切换高亮
    var NAV_HASH_ALIAS = {dormitory: 'dorm', moralLedger: 'ledger', teacherDetail: 'rosterTeacher', studentDetail: 'rosterStudent' };
    function updateTopbarActive(activeKey) {
        var hashKey = NAV_HASH_ALIAS[activeKey] || activeKey;
        var $app = $('#app');
        $app.find('.standalone-module-btn[href], .standalone-nav-item[href]').each(function () {
            var k = String($(this).attr('href') || '').replace(/^#/, '');
            $(this).toggleClass('active', k === hashKey);
        });
        $app.find('.standalone-nav-dropdown').each(function () {
            var $wrap = $(this);
            $wrap.find('.standalone-nav-toggle').toggleClass('active', $wrap.find('.standalone-nav-item.active').length > 0);
        });
    }

    function render(activeKey, opts) {
        opts = opts || {};
        global.__SJ_MODULE_KEY__ = activeKey;
        try { if (global.NativeBridge && NativeBridge.ensureTermFolders) NativeBridge.ensureTermFolders(global.SJ.Utils.getCurrentTerm()); } catch (e) {}

        // 嵌入模式（iframe 中加载时 URL 带 embedded=1）：不渲染侧边栏/顶栏，直接返回主内容容器
        var embedded = _getQuery('embedded') === '1';
        if (embedded) {
            // 注入日期选择器 CSS
            if (!$('#sj-dp-css').length) {
                }
            var $app = $('#app');
            if ($app.length === 0) {
                $('body').append('<div id="app"></div>');
                $app = $('#app');
            }
            $app.html('' +
                '<div style="padding:12px 20px;min-height:100vh;background:#f5f6fa;">' +
                '  <div id="main-content"></div>' +
                '</div>');
            // 日期选择器初始化
            if (global.SJDatePicker) {
                global.SJDatePicker.init();
                if (!global._sjDpObserver) {
                    var obs = new MutationObserver(function (mutations) {
                        var needsRefresh = false;
                        mutations.forEach(function (m) {
                            m.addedNodes.forEach(function (node) {
                                if (node.nodeType === 1) {
                                    if (node.tagName === 'INPUT' && node.type === 'date' && !$(node).hasClass('sj-dp-done')) {
                                        needsRefresh = true;
                                    } else if (node.querySelectorAll && node.querySelectorAll('input[type=date]:not(.sj-dp-done)').length) {
                                        needsRefresh = true;
                                    }
                                }
                            });
                        });
                        if (needsRefresh) {
                            global.SJDatePicker.refresh();
                            setTimeout(function(){ global.SJDatePicker.refresh(); }, 50);
                        }
                    });
                    obs.observe(document.body, { childList: true, subtree: true });
                    global._sjDpObserver = obs;
                }
            }
            autoSizeSearchBoxes();
            return $('#main-content');
        }

        // 顶栏已存在时：保持顶栏不动，只更新当前页面高亮并复用内容区（避免顶栏闪烁重建）
        var $shell = $('#app > .admin-layout');
        if ($shell.length && $shell.find('.page-topbar').length && $('#main-content').length) {
            currentActiveKey = ACTIVE_KEY_MAP[activeKey] || activeKey;
            updateTopbarActive(activeKey);
            $('#app-loading').stop().fadeOut(200);
            return $('#main-content');
        }

        var user = global.SJ.Auth.currentUser() || { username: '管理员' };
        var firstChar = '政';

        // 记录当前页面菜单 key，供 getCurrentDept() 查询所属部门名（左侧导航栏已移除）
        currentActiveKey = ACTIVE_KEY_MAP[activeKey] || activeKey;

        // 学校 LOGO 路径（base64 直接用，文件路径补 ../）
        var _sl = global.SJ.SCHOOL.logo || 'tupian/xuexiaoLOGO.png';
        var logoSrc = (_sl.indexOf('data:') === 0) ? _sl : ('../' + _sl);

        // 学校三语校名横幅HTML（仅首页显示，固定在topbar下方）
        var schoolBannerHtml = '';
        if (activeKey === 'dashboard') {
            schoolBannerHtml =
              '<div class="school-banner">' +
                '<img src="' + logoSrc + '" alt="LOGO" style="width:100px;height:100px;border-radius:50%;object-fit:contain;">' +
                '<div style="text-align:left;">' +
                  '<div style="font-size:13px;color:#615c5c;line-height:1.4;text-align:center;">' + global.SJ.SCHOOL.nameMM + '</div>' +
                  '<div style="font-size:12px;color:#6e6e6e;line-height:1.4;">' + global.SJ.SCHOOL.nameWA + '</div>' +
                  '<h2 style="font-size:26px;color:#d32f2f;font-weight:bold;margin:2px 0;text-align:center;">' + global.SJ.SCHOOL.nameCN + '</h2>' +
                '</div>' +
              '</div>';
        }

        var html =
            '<div class="admin-layout">' +
            // 左侧导航栏已移除：整页只有顶部栏 + 主内容区
            '  <div class="main-area">' +
            '    <header class="page-topbar">' +
            // 左上角校名区已移除：标题栏已显示「政教处管理系统」，工作台入口由顶栏第一个按钮承担
            '      <div class="standalone-module-switch">' +
            '        <a href="dashboard.html" class="standalone-module-btn ' + (activeKey === 'dashboard' ? 'active' : '') + '">工作台</a>' +
            '        <a href="moral-management.html" class="standalone-module-btn ' + (activeKey === 'moral' ? 'active' : '') + '">政教管理</a>' +
            '        <a href="dormitory.html" class="standalone-module-btn ' + (activeKey === 'dormitory' ? 'active' : '') + '">宿舍管理</a>' +
            '        <a href="week-duty.html" class="standalone-module-btn ' + (activeKey === 'weekduty' ? 'active' : '') + '">值周安排</a>' +
            '        <a href="teacher-moral.html" class="standalone-module-btn ' + (activeKey === 'eval' ? 'active' : '') + '">值周登记</a>' +
            '        <a href="moral-ledger.html" class="standalone-module-btn ' + (activeKey === 'moralLedger' ? 'active' : '') + '">台账管理</a>' +
            '        <div class="standalone-dd" id="importModeDd">' +
            '          <button type="button" class="standalone-module-btn standalone-dd-toggle" id="btn-import-mode">教职工名册 ▾</button>' +
            '          <div class="standalone-dd-menu">' +
            '            <a href="roster.html?type=teacher" class="' + (activeKey === 'rosterTeacher' ? 'active' : '') + '">教职工名册</a>' +
            '            <a href="roster.html?type=student" class="' + (activeKey === 'rosterStudent' ? 'active' : '') + '">学生名册</a>' +
            '            <a href="head-teacher-management.html" class="' + (activeKey === 'headteacher' ? 'active' : '') + '">班主任管理</a>' +
            '            <a href="course-management.html" class="' + (activeKey === 'course' ? 'active' : '') + '">课程表</a>' +
            '          </div>' +
            '        </div>' +
            '        <button type="button" class="standalone-module-btn" id="btn-office-notice-settings">设置提示</button>' +
            '        <button type="button" class="standalone-module-btn" id="btn-entry-import">📥 数据导入</button>' +
            '        <button class="app-icon-btn" type="button" id="btn-theme-switch" title="界面主题" aria-label="界面主题" aria-haspopup="true"><i class="bi bi-palette"></i></button>' +
            '      </div>' +
            '      <div class="topbar-term" id="topbarTerm" style="display:flex;align-items:center;gap:6px;">' +
            '        <span style="font-size:13px;color:#666;white-space:nowrap;">学年学期</span>' +
            '        <select id="globalTermSelect" style="font-size:13px;height:30px;border:1px solid #ddd;border-radius:4px;padding:0 6px;"></select>' +
            '      </div>' +
            '      <div class="topbar-stats" id="topbarStats"></div>' +
            '      <div class="user-info" id="topbarUserInfo" style="margin-left:16px;">' +
            '        <button type="button" class="standalone-module-btn" id="btn-account">' +
            '          <span class="user-avatar" id="topbarUserAvatar" style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:#1677ff;color:#fff;font-size:12px;margin-right:6px;vertical-align:middle;">' + firstChar + '</span>' +
            '          <span style="vertical-align:middle;">账号</span>' +
            '          <i class="bi bi-chevron-down" style="margin-left:4px;font-size:11px;"></i>' +
            '        </button>' +
            '      </div>' +
            '    </header>' +
            schoolBannerHtml +
            '    <div class="office-notice info" id="officeNoticeBanner" aria-live="polite">' +
            '      <span class="office-notice-label" id="officeNoticeLabel">📢 普通提示</span>' +
            '      <div class="office-notice-viewport" id="officeNoticeViewport">' +
            '        <div class="office-notice-track" id="officeNoticeTrack">' +
            '          <span class="office-notice-copy"></span>' +
            '          <span class="office-notice-copy" aria-hidden="true"></span>' +
            '        </div>' +
            '      </div>' +
            '      <span class="office-notice-countdown" id="officeNoticeCountdown"></span>' +
'      <div class="office-notice-drop" id="officeNoticeDrop"></div>' +
            '    </div>' +
            '    <main class="content" id="main-content"></main>' +
            '  </div>' +
            '</div>';

        // 注入到 #app
        var $app = $('#app');
        if ($app.length === 0) {
            $('body').append('<div id="app"></div>');
            $app = $('#app');
        }
        $app.html(html);
        if (global.ThemeSwitcher && global.ThemeSwitcher.mount) {
            try { global.ThemeSwitcher.mount($('#btn-theme-switch')); } catch (e) {}
        }
        $('#app-loading').stop().fadeOut(200);
        // 顶栏随每次渲染重建，这里重新绑定「设置提示」按钮，避免切换模块后点击无响应
        if (window.OfficeNotice) window.OfficeNotice.init();

        // 账户管理模态框
        function openAccountModal() {
            $('#acctMask').remove();
            var user = global.SJ.Auth.currentUser() || { username: '' };
            var username = user.username || '';
            var isAdmin = username === 'rlkjdzxx';
            if (!$('#accountModalCss').length) {
                $('head').append('<style id="accountModalCss">' +
                    '.acct-mask{position:fixed;inset:0;background:rgba(15,23,42,.55);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);z-index:99998;display:flex;align-items:center;justify-content:center;padding:16px;}' +
                    '.acct-box{width:440px;max-width:100%;max-height:calc(100vh - 48px);background:#f7f8fa;border-radius:16px;box-shadow:0 24px 70px rgba(0,0,0,.35);overflow:hidden;display:flex;flex-direction:column;animation:acctIn .18s ease-out;}' +
                    // 数据包面板内容更宽（数据集 + 计数 + 按钮），单独放宽，避免挤成窄条
                    '.acct-box.is-wide{width:620px;}' +
                    '@keyframes acctIn{from{opacity:0;transform:translateY(10px) scale(.98);}to{opacity:1;transform:none;}}' +
                    '.acct-header{background:linear-gradient(135deg,#1e3c72,#2a5298);color:#fff;padding:20px 22px;display:flex;align-items:center;gap:14px;flex-shrink:0;}' +
                    '.acct-avatar{width:46px;height:46px;border-radius:50%;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.35);display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:600;flex-shrink:0;}' +
                    '.acct-user{flex:1;min-width:0;display:flex;align-items:center;gap:10px;}' +
                    '.acct-user h3{margin:0;font-size:17px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;}' +
                    '.acct-user p{margin:0;font-size:12px;opacity:.9;display:flex;align-items:center;gap:6px;white-space:nowrap;flex-shrink:0;}' +
                    '.acct-role{background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.3);border-radius:20px;padding:1px 8px;font-size:11px;}' +
                    '.acct-close{background:none;border:none;color:#fff;font-size:22px;line-height:1;cursor:pointer;opacity:.75;padding:4px 8px;border-radius:6px;}' +
                    '.acct-close:hover{opacity:1;background:rgba(255,255,255,.12);}' +
                    '.acct-body{padding:6px 16px 18px;overflow-y:auto;flex:1 1 auto;min-height:0;}' +
                    '.acct-group-title{font-size:12px;color:#8c8c8c;font-weight:600;margin:14px 8px 8px;letter-spacing:.5px;}' +
                    '.acct-group{background:#fff;border:1px solid #eef0f3;border-radius:12px;overflow:hidden;}' +
                    '.acct-item{width:100%;display:flex;align-items:center;gap:12px;padding:13px 14px;background:#fff;border:none;border-bottom:1px solid #f2f3f5;text-align:left;cursor:pointer;font-family:inherit;transition:background .15s;}' +
                    '.acct-item:last-child{border-bottom:none;}' +
                    '.acct-item:hover{background:#f8fafc;}' +
                    '.acct-item:disabled{cursor:not-allowed;opacity:.55;background:#fafafa;}' +
                    '.acct-item-ico{width:32px;height:32px;border-radius:9px;background:#eef4ff;color:#1677ff;display:flex;align-items:center;justify-content:center;font-size:15px;flex-shrink:0;}' +
                    '.acct-item-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;}' +
                    '.acct-item-name{font-size:14px;color:#1f1f1f;font-weight:500;}' +
                    '.acct-item-desc{font-size:12px;color:#8c8c8c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
                    '.acct-item-arrow{color:#bfbfbf;font-size:13px;}' +
                    '.acct-item-danger .acct-item-name{color:#ff4d4f;}' +
                    '.acct-item-danger .acct-item-ico{background:#fff1f0;color:#ff4d4f;}' +
                    '.acct-item-danger:hover{background:#fff8f8;}' +
                    '.acct-view[hidden]{display:none;}' +
                    '.acct-subheader{display:flex;align-items:center;gap:8px;padding:14px 2px 4px;}' +
                    '.acct-back{background:none;border:none;font-size:18px;color:#595959;cursor:pointer;padding:4px 8px;border-radius:6px;line-height:1;}' +
                    '.acct-back:hover{background:#ececf0;}' +
                    '.acct-subheader h4{margin:0;font-size:15px;font-weight:600;color:#1f1f1f;}' +
                    '.acct-field{display:flex;align-items:center;gap:10px;margin-top:12px;}' +
                    '.acct-field label{flex:0 0 76px;font-size:14px;color:#595959;margin:0;white-space:nowrap;text-align:right;}' +
                    '.acct-input-wrap{position:relative;}' +
                    '.acct-field .acct-input-wrap{flex:1;min-width:0;}' +
                    '.acct-field>.acct-input{flex:1;min-width:0;width:auto;}' +
                    '.acct-input{width:100%;height:40px;padding:0 12px;border:1px solid #d9d9d9;border-radius:8px;font-size:14px;box-sizing:border-box;font-family:inherit;background:#fff;transition:border-color .2s,box-shadow .2s;}' +
                    '.acct-input:focus{border-color:#1677ff;outline:none;box-shadow:0 0 0 3px rgba(22,119,255,.12);}' +
                    '.acct-input-wrap .acct-input{padding-right:42px;}' +
                    '.acct-eye{position:absolute;right:5px;top:50%;transform:translateY(-50%);border:none;background:none;color:#8c8c8c;cursor:pointer;padding:7px;font-size:15px;line-height:1;border-radius:6px;}' +
                    '.acct-eye:hover{color:#1677ff;}' +
                    '.acct-hint{font-size:12px;color:#8c8c8c;margin-top:8px;line-height:1.5;}' +
                    '.acct-msg{font-size:12px;margin-top:8px;display:none;}' +
                    '.acct-msg.show{display:block;}' +
                    '.acct-msg.error{color:#ff4d4f;}' +
                    '.acct-msg.success{color:#52c41a;}' +
                    '.acct-actions{display:flex;gap:10px;margin-top:18px;}' +
                    '.acct-btn{flex:1;height:40px;border:none;border-radius:8px;font-size:14px;cursor:pointer;font-weight:500;font-family:inherit;transition:background .15s;}' +
                    '.acct-btn-primary{background:#1677ff;color:#fff;}' +
                    '.acct-btn-primary:hover{background:#0958d9;}' +
                    '.acct-btn-primary:disabled{background:#bae0ff;cursor:not-allowed;}' +
                    '.acct-btn-ghost{background:#f0f1f3;color:#595959;}' +
                    '.acct-btn-ghost:hover{background:#e5e6e9;}' +
                    '.acct-btn-danger{background:#ff4d4f;color:#fff;}' +
                    '.acct-btn-danger:hover{background:#d9363e;}' +
                    '.acct-btn-danger:disabled{background:#ffccc7;cursor:not-allowed;}' +
                    '.acct-alert{background:#fff2f0;border:1px solid #ffccc7;border-radius:10px;padding:12px 14px;font-size:12px;color:#cf1322;line-height:1.6;margin-top:14px;}' +
                    '.acct-alert strong{display:block;font-size:13px;margin-bottom:2px;}' +
                    '.acct-userlist{padding:2px 0 6px;}' +
                    '.acct-urow{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #eef0f3;border-radius:10px;padding:10px 12px;margin-top:8px;}' +
                    '.acct-uinfo{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;}' +
                    '.acct-uname{font-size:14px;font-weight:500;color:#1f1f1f;word-break:break-all;}' +
                    '.acct-udesc{font-size:12px;color:#8c8c8c;}' +
                    '.acct-uempty{color:#8c8c8c;font-size:13px;text-align:center;padding:20px 0;}' +
                    '.acct-ureset{height:30px;padding:0 12px;border:1px solid #d9d9d9;background:#fff;border-radius:6px;font-size:12px;color:#1677ff;cursor:pointer;flex-shrink:0;font-family:inherit;}' +
                    '.acct-ureset:hover{border-color:#1677ff;background:#f0f7ff;}' +
                    '.acct-toast{position:fixed;left:50%;top:50%;transform:translate(-50%,-8px);display:flex;align-items:center;gap:8px;max-width:min(90vw,420px);padding:10px 16px;border-radius:8px;background:#fff;box-shadow:0 6px 20px rgba(0,0,0,.18);font-size:14px;line-height:1.5;color:#1f1f1f;opacity:0;visibility:hidden;transition:opacity .2s,transform .2s,visibility .2s;z-index:99999;pointer-events:none;}' +
                    '.acct-toast.show{opacity:1;visibility:visible;transform:translate(-50%,0);}' +
                    '.acct-toast i{font-size:16px;flex-shrink:0;}' +
                    '.acct-toast.success i{color:#52c41a;}' +
                    '.acct-toast.error i{color:#ff4d4f;}' +
                '</style>');
            }
            var escAcct = function (s) {
                return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
                    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
                });
            };
            var html = [
                '<div class="acct-mask" id="acctMask">',
                '<div class="acct-box" role="dialog" aria-modal="true" aria-label="账户管理">',
                '<div class="acct-header">',
                '<div class="acct-avatar">政</div>',
                '<div class="acct-user"><h3>' + escAcct(username) + '</h3><p>账户管理<span class="acct-role">' + (isAdmin ? '超级管理员' : '普通账号') + '</span></p></div>',
                '<button type="button" class="acct-close" data-act="close" aria-label="关闭">&times;</button>',
                '</div>',
                '<div class="acct-body">',
                '<div class="acct-view" data-view="list">',
                '<div class="acct-group-title">账号与安全</div>',
                '<div class="acct-group">',
                '<button type="button" class="acct-item" data-act="rename"' + (isAdmin ? ' disabled' : '') + '>',
                '<span class="acct-item-ico"><i class="bi bi-person-badge"></i></span>',
                '<span class="acct-item-main"><span class="acct-item-name">修改账号</span><span class="acct-item-desc">' + (isAdmin ? '超级管理员账号不可修改' : '当前账号：' + escAcct(username)) + '</span></span>',
                '<i class="bi bi-chevron-right acct-item-arrow"></i>',
                '</button>',
                '<button type="button" class="acct-item" data-act="password">',
                '<span class="acct-item-ico"><i class="bi bi-shield-lock"></i></span>',
                '<span class="acct-item-main"><span class="acct-item-name">修改密码</span><span class="acct-item-desc">定期更换密码，保障账号安全</span></span>',
                '<i class="bi bi-chevron-right acct-item-arrow"></i>',
                '</button>',
                '</div>',
                (isAdmin ? '<div class="acct-group-title">用户账号（仅超级管理员）</div><div class="acct-group"><button type="button" class="acct-item" data-act="accounts"><span class="acct-item-ico"><i class="bi bi-people"></i></span><span class="acct-item-main"><span class="acct-item-name">用户账号列表</span><span class="acct-item-desc">查看本机账号，可重置其密码</span></span><i class="bi bi-chevron-right acct-item-arrow"></i></button></div>' : ''),
                '<div class="acct-group-title">数据包</div>',
                '<div class="acct-group">',
                '<button type="button" class="acct-item" data-act="exportPkg">',
                '<span class="acct-item-ico"><i class="bi bi-box-arrow-up"></i></span>',
                '<span class="acct-item-main"><span class="acct-item-name">导出数据包</span><span class="acct-item-desc">打包本系统全部数据，供主系统导入政教处</span></span>',
                '<i class="bi bi-chevron-right acct-item-arrow"></i>',
                '</button>',
                '<button type="button" class="acct-item" data-act="importPkg">',
                '<span class="acct-item-ico"><i class="bi bi-box-arrow-in-down"></i></span>',
                '<span class="acct-item-main"><span class="acct-item-name">导入数据包</span><span class="acct-item-desc">从数据包恢复或换机迁移，自动对齐班级学生教师</span></span>',
                '<i class="bi bi-chevron-right acct-item-arrow"></i>',
                '</button>',
                '</div>',
                '<div class="acct-group-title">退出与注销</div>',
                '<div class="acct-group">',
                '<button type="button" class="acct-item" data-act="logout">',
                '<span class="acct-item-ico"><i class="bi bi-box-arrow-right"></i></span>',
                '<span class="acct-item-main"><span class="acct-item-name">退出登录</span><span class="acct-item-desc">退出后可重新登录，本机数据不受影响</span></span>',
                '</button>',
                '<button type="button" class="acct-item acct-item-danger" data-act="deleteView"' + (isAdmin ? ' disabled' : '') + '>',
                '<span class="acct-item-ico"><i class="bi bi-trash3"></i></span>',
                '<span class="acct-item-main"><span class="acct-item-name">注销账号</span><span class="acct-item-desc">' + (isAdmin ? '超级管理员账号不允许注销' : '永久删除本机保存的账号信息，不可恢复') + '</span></span>',
                '<i class="bi bi-chevron-right acct-item-arrow"></i>',
                '</button>',
                '</div>',
                '</div>',
                '<div class="acct-view" data-view="rename" hidden>',
                '<div class="acct-subheader"><button type="button" class="acct-back" data-act="back" aria-label="返回"><i class="bi bi-chevron-left"></i></button><h4>修改账号</h4></div>',
                '<div class="acct-field"><label for="acctNewName">新账号</label><input type="text" class="acct-input" id="acctNewName" value="' + escAcct(username) + '" placeholder="请输入新账号"></div>',
                '<div class="acct-hint">修改成功后需使用新账号重新登录。</div>',
                '<div class="acct-msg" id="acctNameMsg"></div>',
                '<div class="acct-actions"><button type="button" class="acct-btn acct-btn-ghost" data-act="back">取消</button><button type="button" class="acct-btn acct-btn-primary" data-act="saveName">保存账号</button></div>',
                '</div>',
                '<div class="acct-view" data-view="password" hidden>',
                '<div class="acct-subheader"><button type="button" class="acct-back" data-act="back" aria-label="返回"><i class="bi bi-chevron-left"></i></button><h4>修改密码</h4></div>',
                '<div class="acct-field"><label for="acctOldPwd">当前密码</label><div class="acct-input-wrap"><input type="password" class="acct-input" id="acctOldPwd" placeholder="请输入当前密码"><button type="button" class="acct-eye" data-eye="acctOldPwd" aria-label="显示或隐藏密码"><i class="bi bi-eye"></i></button></div></div>',
                '<div class="acct-field"><label for="acctNewPwd">新密码</label><div class="acct-input-wrap"><input type="password" class="acct-input" id="acctNewPwd" placeholder="至少 6 位"><button type="button" class="acct-eye" data-eye="acctNewPwd" aria-label="显示或隐藏密码"><i class="bi bi-eye"></i></button></div></div>',
                '<div class="acct-field"><label for="acctNewPwd2">确认新密码</label><div class="acct-input-wrap"><input type="password" class="acct-input" id="acctNewPwd2" placeholder="请再次输入新密码"><button type="button" class="acct-eye" data-eye="acctNewPwd2" aria-label="显示或隐藏密码"><i class="bi bi-eye"></i></button></div></div>',
                '<div class="acct-hint">密码至少 6 位，建议包含字母和数字。</div>',
                '<div class="acct-msg" id="acctPwdMsg"></div>',
                '<div class="acct-actions"><button type="button" class="acct-btn acct-btn-ghost" data-act="back">取消</button><button type="button" class="acct-btn acct-btn-primary" data-act="savePwd">保存修改</button></div>',
                '</div>',
                '<div class="acct-view" data-view="delete" hidden>',
                '<div class="acct-subheader"><button type="button" class="acct-back" data-act="back" aria-label="返回"><i class="bi bi-chevron-left"></i></button><h4>注销账号</h4></div>',
                '<div class="acct-alert"><strong>将清空本机全部数据</strong>账号、宿舍、值周、台账等一律删除，不可恢复。</div>',
                '<div class="acct-field"><label for="acctDelPwd">当前密码</label><div class="acct-input-wrap"><input type="password" class="acct-input" id="acctDelPwd" placeholder="请输入当前密码"><button type="button" class="acct-eye" data-eye="acctDelPwd" aria-label="显示或隐藏密码"><i class="bi bi-eye"></i></button></div></div>',
                '<div class="acct-field"><label for="acctDelConfirm">确认</label><input type="text" class="acct-input" id="acctDelConfirm" autocomplete="off"></div>',
                '<div class="acct-msg" id="acctDelMsg"></div>',
                '<div class="acct-actions"><button type="button" class="acct-btn acct-btn-ghost" data-act="back">取消</button><button type="button" class="acct-btn acct-btn-danger" data-act="doDelete" disabled>确认注销</button></div>',
                '</div>',
                (isAdmin ? '<div class="acct-view" data-view="accounts" hidden><div class="acct-subheader"><button type="button" class="acct-back" data-act="back" aria-label="返回"><i class="bi bi-chevron-left"></i></button><h4>用户账号列表</h4></div><div class="acct-userlist" id="acctUserList"></div></div>' : ''),
                (isAdmin ? '<div class="acct-view" data-view="reset" hidden><div class="acct-subheader"><button type="button" class="acct-back" data-act="back" aria-label="返回"><i class="bi bi-chevron-left"></i></button><h4>重置密码</h4></div><div class="acct-field"><label for="acctResetName">账号</label><input type="text" class="acct-input" id="acctResetName" disabled></div><div class="acct-field"><label for="acctResetPwd">新密码</label><div class="acct-input-wrap"><input type="password" class="acct-input" id="acctResetPwd" placeholder="至少 6 位"><button type="button" class="acct-eye" data-eye="acctResetPwd" aria-label="显示或隐藏密码"><i class="bi bi-eye"></i></button></div></div><div class="acct-field"><label for="acctResetPwd2">确认新密码</label><div class="acct-input-wrap"><input type="password" class="acct-input" id="acctResetPwd2" placeholder="请再次输入新密码"><button type="button" class="acct-eye" data-eye="acctResetPwd2" aria-label="显示或隐藏密码"><i class="bi bi-eye"></i></button></div></div><div class="acct-msg" id="acctResetMsg"></div><div class="acct-actions"><button type="button" class="acct-btn acct-btn-ghost" data-act="accounts">返回</button><button type="button" class="acct-btn acct-btn-primary" data-act="doReset">保存新密码</button></div></div>' : ''),
                '<div class="acct-view" data-view="pkgExport" hidden><div id="dpExportHost"></div></div>',
                '<div class="acct-view" data-view="pkgImport" hidden><div id="dpImportHost"></div></div>',
                '</div></div>',
                '<div class="acct-toast" id="acctToast"><i class="bi bi-info-circle-fill"></i><span class="acct-toast-text"></span></div>',
                '</div>'
            ].join('');
            $('body').append(html);
            var $mask = $('#acctMask');
            var resetTarget = '';
            var acctToastTimer = null;
            // 提示浮在账户面板下方居中，样式与登录/注册页一致
            function acctMsg($el, text, type) {
                if ($el && $el.length) $el.removeClass('show error success').text('');
                var $t = $('#acctToast');
                $t.removeClass('success error').addClass(type);
                $t.find('i').attr('class', 'bi ' + (type === 'success' ? 'bi-check-circle-fill' : 'bi-x-circle-fill'));
                $t.find('.acct-toast-text').text(text);
                var box = document.querySelector('.acct-box');
                if (box) {
                    var rect = box.getBoundingClientRect();
                    var h = $t.outerHeight() || 40;
                    var top = rect.bottom + 14;
                    if (top + h > window.innerHeight - 10) top = Math.max(10, window.innerHeight - h - 10);
                    $t.css({ left: (rect.left + rect.width / 2) + 'px', top: top + 'px' });
                }
                $t.addClass('show');
                clearTimeout(acctToastTimer);
                acctToastTimer = setTimeout(function () { $t.removeClass('show success error'); }, 2400);
            }
            function renderUserList() {
                var list = global.SJ.Auth.getAccounts();
                var rows = '';
                if (!list.length) {
                    rows = '<div class="acct-uempty">暂无可管理的账号</div>';
                } else {
                    list.forEach(function (a) {
                        var created = a.createdAt ? String(a.createdAt).slice(0, 10) : '';
                        rows += '<div class="acct-urow">' +
                            '<div class="acct-uinfo"><span class="acct-uname">' + escAcct(a.username) + '</span>' +
                            '<span class="acct-udesc">' + (a.role === 'admin' ? '管理员' : '普通账号') + (created ? ' · 创建于 ' + created : '') + '</span></div>' +
                            '<button type="button" class="acct-ureset" data-act="resetFor" data-user="' + escAcct(a.username) + '">重置密码</button>' +
                            '</div>';
                    });
                }
                $('#acctUserList').html(rows);
            }
            function showView(name) {
                $mask.find('.acct-view').each(function () {
                    $(this).prop('hidden', $(this).data('view') !== name);
                });
                // 数据包视图用更宽的对话框；其余视图恢复常规宽度
                $mask.find('.acct-box').toggleClass('is-wide', name === 'pkgExport' || name === 'pkgImport');
                if (name === 'password') {
                    $('#acctOldPwd, #acctNewPwd, #acctNewPwd2').val('');
                    $('#acctPwdMsg').removeClass('show error success').text('');
                    $('#acctOldPwd').focus();
                } else if (name === 'rename') {
                    $('#acctNameMsg').removeClass('show error success').text('');
                    $('#acctNewName').val(username).focus();
                } else if (name === 'delete') {
                    $('#acctDelPwd, #acctDelConfirm').val('');
                    $('#acctDelMsg').removeClass('show error success').text('');
                    $mask.find('[data-act="doDelete"]').prop('disabled', true);
                } else if (name === 'accounts') {
                    renderUserList();
                } else if (name === 'reset') {
                    $('#acctResetName').val(resetTarget);
                    $('#acctResetPwd, #acctResetPwd2').val('');
                    $('#acctResetMsg').removeClass('show error success').text('');
                    $('#acctResetPwd').focus();
                } else if (name === 'pkgExport' || name === 'pkgImport') {
                    var _dpHost = name === 'pkgExport' ? '#dpExportHost' : '#dpImportHost';
                    var _dp = global.SJ && global.SJ.DataPackage;
                    if (_dp) {
                        _dp.mount(name === 'pkgExport' ? 'export' : 'import', $mask.find(_dpHost)[0], function () { showView('list'); });
                    } else {
                        $mask.find(_dpHost).html('<div class="acct-hint">数据包模块未加载，请重启系统后再试。</div>');
                    }
                }
            }
            // 回车键：跳到当前面板的下一个输入框；已是最后一个输入框时才执行对应操作
            $mask.on('keydown', '.acct-input', function (e) {
                if (e.key !== 'Enter' && e.keyCode !== 13) return;
                if (this.disabled) return;
                var $view = $(this).closest('.acct-view');
                var $fields = $view.find('.acct-input').filter(function () {
                    return !this.disabled && $(this).is(':visible');
                });
                var idx = $fields.index(this);
                if (idx > -1 && idx < $fields.length - 1) {
                    e.preventDefault();
                    $fields.eq(idx + 1).focus();
                } else {
                    e.preventDefault();
                    $view.find('.acct-btn-primary:not(:disabled), .acct-btn-danger:not(:disabled)').first().trigger('click');
                }
            });
            $mask.on('click', function (e) {
                var $act = $(e.target).closest('[data-act]');
                if (!$act.length) {
                    if (e.target === this) $mask.remove();
                    return;
                }
                var act = $act.data('act');
                if (act === 'close') { $mask.remove(); return; }
                if (act === 'back') { showView('list'); return; }
                if (act === 'rename') { showView('rename'); return; }
                if (act === 'password') { showView('password'); return; }
                if (act === 'deleteView') { showView('delete'); return; }
                if (act === 'accounts') { showView('accounts'); return; }
                if (act === 'resetFor') { resetTarget = String($act.data('user') || ''); showView('reset'); return; }
                if (act === 'doReset') {
                    var rp1 = $('#acctResetPwd').val();
                    var rp2 = $('#acctResetPwd2').val();
                    var $resetMsg = $('#acctResetMsg');
                    if (!rp1 || rp1.length < 6) { acctMsg($resetMsg, '新密码至少 6 位', 'error'); return; }
                    if (rp1 !== rp2) { acctMsg($resetMsg, '两次输入的新密码不一致', 'error'); return; }
                    if (global.SJ.Auth.resetPassword(resetTarget, rp1)) {
                        acctMsg($resetMsg, '已重置「' + resetTarget + '」的密码', 'success');
                        $('#acctResetPwd, #acctResetPwd2').val('');
                    } else {
                        acctMsg($resetMsg, '重置失败，账号不存在', 'error');
                    }
                    return;
                }
                if (act === 'saveName') {
                    var newName = $('#acctNewName').val().trim();
                    var $nameMsg = $('#acctNameMsg');
                    var nameRes = global.SJ.Auth.renameAccount(username, newName);
                    if (nameRes.ok) {
                        acctMsg($nameMsg, '账号修改成功，请使用新账号重新登录', 'success');
                        setTimeout(function () { location.reload(); }, 1200);
                    } else {
                        acctMsg($nameMsg, nameRes.msg || '修改失败', 'error');
                    }
                    return;
                }
                if (act === 'savePwd') {
                    var oldPwd = $('#acctOldPwd').val();
                    var newPwd = $('#acctNewPwd').val();
                    var newPwd2 = $('#acctNewPwd2').val();
                    var $pwdMsg = $('#acctPwdMsg');
                    if (!oldPwd) { acctMsg($pwdMsg, '请输入当前密码', 'error'); return; }
                    if (!newPwd || newPwd.length < 6) { acctMsg($pwdMsg, '新密码至少 6 位', 'error'); return; }
                    if (newPwd !== newPwd2) { acctMsg($pwdMsg, '两次输入的新密码不一致', 'error'); return; }
                    if (newPwd === oldPwd) { acctMsg($pwdMsg, '新密码不能与当前密码相同', 'error'); return; }
                    var pwdOk = global.SJ.Auth.changePassword(username, oldPwd, newPwd);
                    if (pwdOk) {
                        $('#acctOldPwd, #acctNewPwd, #acctNewPwd2').val('');
                        acctMsg($pwdMsg, '密码修改成功', 'success');
                    } else {
                        acctMsg($pwdMsg, '当前密码错误', 'error');
                    }
                    return;
                }
                if (act === 'exportPkg') { showView('pkgExport'); return; }
                if (act === 'importPkg') { showView('pkgImport'); return; }
                if (act === 'logout') {
                    global.SJ.Utils.confirm('确定要退出登录吗？', function () {
                        global.SJ.Auth.logout();
                        location.reload();
                    });
                    return;
                }
                if (act === 'doDelete') {
                    var delPwd = $('#acctDelPwd').val();
                    var $delMsg = $('#acctDelMsg');
                    if ($('#acctDelConfirm').val().trim() !== username) { acctMsg($delMsg, '输入有误，请重新确认', 'error'); return; }
                    if (!delPwd) { acctMsg($delMsg, '请输入当前密码', 'error'); return; }
                    var delRes = global.SJ.Auth.deleteAccount(username, delPwd);
                    if (delRes.ok) {
                        acctMsg($delMsg, '账号已注销，本机数据已清除，正在退出…', 'success');
                        setTimeout(function () { global.SJ.Auth.logout(); location.reload(); }, 900);
                    } else {
                        acctMsg($delMsg, delRes.msg || '注销失败', 'error');
                    }
                    return;
                }
            });
            $mask.on('click', '[data-eye]', function (e) {
                e.stopPropagation();
                var id = $(this).data('eye');
                var $i = $('#' + id);
                var isPwd = $i.attr('type') === 'password';
                $i.attr('type', isPwd ? 'text' : 'password');
                $(this).find('i').toggleClass('bi-eye', !isPwd).toggleClass('bi-eye-slash', isPwd);
            });
            $mask.on('input', '#acctDelConfirm', function () {
                $mask.find('[data-act="doDelete"]').prop('disabled', $(this).val().trim() !== username);
            });
        }
        window.openAccountModal = openAccountModal;

        // 账户按钮：打开账户管理模态框
        $('#btn-account').on('click', function () {
            openAccountModal();
        });

        // 学年学期选择器初始化
        var terms = global.SJ.Utils.listTerms();
        var currentTerm = global.SJ.Utils.getCurrentTerm();
        // 智能化：若未设置当前学期，自动定位到当年学年学期
        if (!currentTerm) {
            currentTerm = global.SJ.Utils.defaultTerm();
            global.SJ.Utils.setCurrentTerm(currentTerm);
        }
        // 首次进入某学期时：保证该学期的年级和班级数据完整。
        // 性能：该修复会全量读取并 JSON.parse 年级/班级/学生三张表，每次点击菜单
        // （整页跳转）都重复执行代价很大；且 ensureDefaultGrades 内部已调一次
        // ensureClassesFromStudents。改为按"会话+学期"只兜底一次——数据变更后的
        // 修复由各业务操作点自行保证（名册导入、学期管理、课程/排课页均会主动调用），
        // 切换学期后会 reload，新学期 key 不存在仍会执行一次。
        if (currentTerm) {
            var _ensureKey = 'sj_layout_ensured_' + currentTerm;
            if (!sessionStorage.getItem(_ensureKey)) {
                if (typeof global.SJ.ensureDefaultGrades === 'function') {
                    global.SJ.ensureDefaultGrades(currentTerm);
                } else if (typeof global.SJ.ensureClassesFromStudents === 'function') {
                    global.SJ.ensureClassesFromStudents(currentTerm);
                }
                sessionStorage.setItem(_ensureKey, '1');
                // 修复后重新获取学期列表（修复班级后可能产生新的学期关联）
                terms = global.SJ.Utils.listTerms();
            }
        }
        var termOptions = '';
        if (terms.length === 0) {
            // 没有任何学期数据，提示用户去添加
            termOptions = '<option value="">— 请先添加学期 —</option>';
        } else {
            termOptions = '<option value="">— 请选择学期 —</option>';
            // 如果当前学期不在列表中但已被设置，也加入列表
            if (currentTerm && terms.indexOf(currentTerm) < 0) {
                terms.push(currentTerm);
            }
            termOptions += terms.map(function (t) {
                return '<option value="' + t + '"' + (t === currentTerm ? ' selected' : '') + '>' + t + '</option>';
            }).join('');
        }
        $('#globalTermSelect').html(termOptions);
        // sj-term-fix-v3：改为 document 级委托绑定（只绑一次，且异步绑以脱离模块挂载窗口）。
        // 原直接绑定发生在首次 Layout.render 时——正处于 sjModBindGuard 的挂载跟踪窗口内，
        // 会被下一次模块重挂时的 __sjClearModBindings 解绑；而顶栏已存在时 render 提前返回、
        // 不会重新绑定。表现为：切换过页面后，学期下拉只改 UI 不落库、F5 后弹回原学期。
        if (!global.__sjTermSelDelegated) {
            global.__sjTermSelDelegated = true;
            setTimeout(function () {
                $(document).off('change.sjTermSel').on('change.sjTermSel', '#globalTermSelect', function () {
                    var val = $(this).val();
                    if (!val) return; // 空值不处理
                    global.SJ.Utils.setCurrentTerm(val);
                    // sj-term-fix-v2：等学期键真正提交进 IndexedDB 后再刷新，否则 reload 会中止
                    // 未完成的写事务，学期写丢，刷新后永远弹回原学期（数据量大时必现）。
                    var _doReload = function () { location.reload(); };
                    try {
                        if (global.SJ.Store && typeof global.SJ.Store.flush === 'function') {
                            global.SJ.Store.flush().then(_doReload).catch(_doReload);
                            setTimeout(_doReload, 1500);
                        } else { _doReload(); }
                    } catch (e) { _doReload(); }
                    // 切到新学期时：初始化默认年级 + 从该学期已有的学生数据补回班级（保持学期隔离）
                    if (typeof global.SJ.ensureDefaultGrades === 'function') {
                        global.SJ.ensureDefaultGrades(val);
                    }
                    if (typeof global.SJ.ensureClassesFromStudents === 'function') {
                        global.SJ.ensureClassesFromStudents(val);
                    }
                });
            }, 0);
        } /* sj-term-fix-v2: 原 location.reload() 已上移到 flush 之后 */


        // 初始化日期选择器（脚本已通过 &lt;script> 标签同步加载）
        if (global.SJDatePicker) {
            global.SJDatePicker.init();
            // 监听后续动态添加的日期输入框
            if (!global._sjDpObserver) {
                var obs = new MutationObserver(function (mutations) {
                    var needsRefresh = false;
                    mutations.forEach(function (m) {
                        m.addedNodes.forEach(function (node) {
                            if (node.nodeType === 1) {
                                if (node.tagName === 'INPUT' && node.type === 'date' && !$(node).hasClass('sj-dp-done')) {
                                    needsRefresh = true;
                                } else if (node.querySelectorAll) {
                                    if (node.querySelectorAll('input[type=date]:not(.sj-dp-done)').length) {
                                        needsRefresh = true;
                                    }
                                }
                            }
                        });
                    });
                    if (needsRefresh) {
                        global.SJDatePicker.refresh();
                        setTimeout(function(){ global.SJDatePicker.refresh(); }, 50);
                    }
                });
                obs.observe(document.body, { childList: true, subtree: true });
                global._sjDpObserver = obs;
            }
        }

        // 自动调整搜索框宽度（根据 placeholder / option 文字自适应）
        autoSizeSearchBoxes();

        // 监听后续动态添加的搜索框
        if (!global._sjSearchBoxObserver) {
            var sobs = new MutationObserver(function (mutations) {
                var needsResize = false;
                mutations.forEach(function (m) {
                    m.addedNodes.forEach(function (node) {
                        if (node.nodeType === 1) {
                            if ((node.tagName === 'INPUT' && node.placeholder) ||
                                (node.tagName === 'SELECT') ||
                                (node.querySelectorAll && (node.querySelectorAll('input[placeholder]').length || node.querySelectorAll('select').length))) {
                                needsResize = true;
                            }
                        }
                    });
                });
                if (needsResize) {
                    setTimeout(autoSizeSearchBoxes, 30);
                }
            });
            sobs.observe(document.body, { childList: true, subtree: true });
            global._sjSearchBoxObserver = sobs;
        }

        return $('#main-content');
    }

    // 根据 placeholder 文字测量并设置 input 宽度
    function autoSizeSearchBoxes() {
        var inputs = document.querySelectorAll('.search-box input[placeholder]:not([data-auto-sized]), #filterBar input[placeholder]:not([data-auto-sized])');
        Array.prototype.forEach.call(inputs, function (input) {
            var placeholder = input.placeholder;
            if (!placeholder) return;
            // 创建隐藏 span 测量文字宽度
            var span = document.createElement('span');
            span.style.visibility = 'hidden';
            span.style.position = 'absolute';
            span.style.whiteSpace = 'nowrap';
            span.style.zIndex = '-1';
            var cs = window.getComputedStyle(input);
            span.style.fontSize = cs.fontSize;
            span.style.fontFamily = cs.fontFamily;
            span.style.fontWeight = cs.fontWeight;
            span.style.letterSpacing = cs.letterSpacing;
            span.textContent = placeholder;
            document.body.appendChild(span);
            var textW = span.offsetWidth;
            document.body.removeChild(span);
            // 加上左右 padding + 边框 + 余量
            var pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth) + 16;
            var w = Math.ceil(textW + pad);
            if (w < 100) w = 100;
            if (w > 420) w = 420;
            input.style.width = w + 'px';
            input.style.maxWidth = 'none';
            input.style.flex = 'none';
            input.setAttribute('data-auto-sized', '1');
        });
    }

    global.Layout = {
        render: render,
        MENUS: MENUS,
        MENU_GROUPS: MENU_GROUPS,
        getDeptName: getDeptName,
        getCurrentDept: getCurrentDept,
        autoSizeSearchBoxes: autoSizeSearchBoxes
    };

})(window);

