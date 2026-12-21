/**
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

    /* 在校口径（与名册页 isLeavingStudent 完全一致）：
       学籍状态为 退学/开除，或老数据只勾了 dropout 标记 → 不计入在校学生。
       休学/转学仍保留学籍，暂按在校统计。 */
    function isLeavingStudent(s) {
        if (!s) return false;
        var st = s.status || (s.dropout ? '退学' : '在读');
        return st === '退学' || st === '开除' || !!s.dropout;
    }

    var term = '';
    try { term = SJ.Utils.getCurrentTerm(); } catch (e) {}

    var stats = [
        { label: '在校学生', value: count('sj_students', function (s) { return !isLeavingStudent(s); }), icon: 'bi-people-fill' },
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
        '<div class="mg-banner" id="mgBanner">' +
          '<div class="mg-banner-track" id="mgBannerTrack"></div>' +
          '<button type="button" class="mg-banner-arrow prev" id="mgBannerPrev" aria-label="上一张">‹</button>' +
          '<button type="button" class="mg-banner-arrow next" id="mgBannerNext" aria-label="下一张">›</button>' +
          '<div class="mg-banner-dots" id="mgBannerDots"></div>' +
          '<div class="mg-banner-empty" id="mgBannerEmpty">' +
            '<div class="mg-banner-empty-t">暂无首页图片</div>' +
            '<div class="mg-banner-empty-p" id="mgBannerPath"></div>' +
            '<div class="mg-banner-empty-a">' +
              '<button type="button" class="btn btn-outline-secondary btn-sm" id="mgBannerOpen">打开图片文件夹</button>' +
              '<button type="button" class="btn btn-outline-secondary btn-sm" id="mgBannerRefresh">刷新</button>' +
            '</div>' +
          '</div>' +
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

    /* ==================== 首页图片轮播 ====================
     * 图片来自 数据中心\{当前学期}\首页图片，放进去即可自动读取；
     * 按修改时间新→旧排列，5 秒自动切换，支持左右箭头、圆点、悬停暂停。
     */
    (function initBanner() {
        var $banner = $('#mgBanner');
        if (!$banner.length) return;
        var NB = window.NativeBridge;
        var MAX_BYTES = 15 * 1024 * 1024;
        var MAX_COUNT = 20;
        var state = { slides: [], idx: 0, timer: null, sig: '', dir: '', loaded: false };

        function showEmpty(title, pathText) {
            stopAuto();
            $banner.addClass('is-empty');
            $('#mgBannerTrack').empty();
            $('#mgBannerDots').empty();
            $('#mgBannerEmpty .mg-banner-empty-t').text(title);
            $('#mgBannerPath').text(pathText || '');
        }

        function render() {
            if (!state.slides.length) return;
            $banner.removeClass('is-empty');
            $('#mgBannerTrack').html(state.slides.map(function (s, i) {
                return '<div class="mg-banner-slide' + (i === 0 ? ' active' : '') + '"><img src="' + s.url + '"' +
                    ' decoding="async" draggable="false" alt="校园图片"></div>';
            }).join(''));
            $('#mgBannerDots').html(state.slides.map(function (_, i) {
                return '<span class="mg-banner-dot' + (i === 0 ? ' active' : '') + '" data-i="' + i + '"></span>';
            }).join(''));
            show(0);
            startAuto();
        }

        function show(i) {
            if (!state.slides.length) return;
            state.idx = (i + state.slides.length) % state.slides.length;
            $('#mgBannerTrack .mg-banner-slide').removeClass('active').eq(state.idx).addClass('active');
            $('#mgBannerDots .mg-banner-dot').removeClass('active').eq(state.idx).addClass('active');
        }

        function startAuto() {
            stopAuto();
            if (state.slides.length < 2) return;
            state.timer = setInterval(function () { show(state.idx + 1); }, 5000);
        }
        function stopAuto() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }

        function load(force) {
            if (!NB || typeof NB.listBannerImages !== 'function') {
                showEmpty('当前为浏览器打开，首页轮播图请在桌面端查看', '');
                return;
            }
            Promise.resolve(NB.listBannerImages(term)).then(function (res) {
                var files = (res && res.files) || [];
                var dir = (res && res.dir) || '';
                state.dir = dir;
                var sig = files.map(function (f) { return f.name + '|' + f.mtime; }).join(';');
                if (!force && state.loaded && sig === state.sig) return;
                state.sig = sig;
                state.loaded = true;
                var usable = files.filter(function (f) { return f.size <= MAX_BYTES; }).slice(0, MAX_COUNT);
                var slides = [];
                usable.forEach(function (f) {
                    var url = '';
                    try { url = NB.readBannerImage(f.name, f.dir || dir, f.mtime || '') || ''; } catch (e) { url = ''; }
                    if (url) slides.push({ url: url, name: f.name });
                });
                state.slides = slides;
                state.idx = 0;
                if (!slides.length) {
                    var tip = files.length
                        ? '图片过大（单张需小于 15MB），压缩后放入该文件夹即可'
                        : '把校园图片放进该文件夹后会自动读取并轮播';
                    showEmpty(files.length ? '图片过大，暂不展示' : '暂无首页图片', tip + (dir ? '　' + dir : ''));
                    return;
                }
                render();
            }).catch(function () {
                showEmpty('首页图片读取失败', state.dir || '');
            });
        }

        $('#mgBannerPrev').on('click', function () { show(state.idx - 1); startAuto(); });
        $('#mgBannerNext').on('click', function () { show(state.idx + 1); startAuto(); });
        $('#mgBannerDots').on('click', '.mg-banner-dot', function () {
            show(parseInt($(this).attr('data-i'), 10) || 0); startAuto();
        });
        $banner.on('mouseenter', stopAuto).on('mouseleave', startAuto);
        $('#mgBannerOpen').on('click', function () {
            if (!NB || typeof NB.openFile !== 'function' || !state.dir) return;
            NB.openFile(state.dir);
        });
        $('#mgBannerRefresh').on('click', function () { load(true); });

        // 顶部校名横幅 7 秒后向上收起，这里把让出的高度接过来（有富余空间时），
        // 图片区随之上移并加高，不会留一条空白。
        document.addEventListener('sj:school-banner-hide', function (e) {
            var freed = (e && e.detail && e.detail.height) || 0;
            if (!freed || !$banner.length) return;
            var mc = document.getElementById('main-content');
            var wrap = mc && mc.querySelector('.mg-dash');
            if (!mc || !wrap) return;
            var cs = window.getComputedStyle(mc);
            var padT = parseFloat(cs.paddingTop) || 0;
            var padB = parseFloat(cs.paddingBottom) || 0;
            var boxTop = mc.getBoundingClientRect().top + padT;
            var last = wrap.lastElementChild || wrap;
            var used = last.getBoundingClientRect().bottom - boxTop;
            var spare = (mc.clientHeight - padT - padB) - used;
            var grow = Math.max(0, Math.min(freed, spare + freed));
            if (grow < 8) return;
            var cur = $banner[0].offsetHeight;
            $banner[0].style.height = Math.round(cur + grow) + 'px';
        });
        // 改过内联高度后，窗口尺寸一变就回到响应式高度，避免不同屏幕下变形
        $(window).on('resize.mgBanner', function () { if ($banner.length) $banner[0].style.height = ''; });

        load(false);
        // 运行中往文件夹里丢图片：定时 + 窗口聚焦时静默重扫，无需重启
        setInterval(function () { load(false); }, 60000);
        $(window).on('focus', function () { load(false); });
    })();
});
