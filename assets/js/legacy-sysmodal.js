(function () {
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

    // ===== 版本与 GitHub 更新检查 =====
    // TODO: 把 repo 替换为你的 GitHub 仓库（owner/name），例如 'yourname/zhengjiao-system'
    // 公开仓库 token 留空即可；私有仓库需填一个有 repo 权限的个人访问令牌
    var UPDATE_CFG = { repo: 'weiaijin/moral-affairs-system', token: '' };
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function parseVer(v) {
        return String(v || '').replace(/^v/i, '').trim().split(/[.\-+]/).map(function (n) { return parseInt(n, 10) || 0; });
    }
    // 返回 >0 表示 a 更新，<0 表示 b 更新，0 相同
    function cmpVer(a, b) {
        var x = parseVer(a), y = parseVer(b);
        for (var i = 0; i < Math.max(x.length, y.length); i++) {
            if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
        }
        return 0;
    }
    function releaseDownloadUrl(rel) {
        if (rel && rel.assets && rel.assets.length) {
            for (var i = 0; i < rel.assets.length; i++) {
                if (rel.assets[i].browser_download_url) return rel.assets[i].browser_download_url;
            }
        }
        return (rel && rel.html_url) || '';
    }
    // 检查更新：statusEl 状态行，noteEl 更新说明区，actionEl 下载按钮容器
    function checkUpdate(statusEl, noteEl, actionEl) {
        var cur = B.appVersion ? B.appVersion() : '1.0.0';
        actionEl.innerHTML = '';
        if (!UPDATE_CFG.repo || UPDATE_CFG.repo === 'OWNER/REPO') {
            statusEl.textContent = '尚未配置更新仓库';
            noteEl.textContent = '请在 legacy-sysmodal.js 的 UPDATE_CFG.repo 填写 GitHub 仓库（owner/name）后再检查。';
            return;
        }
        statusEl.textContent = '正在检查更新…';
        noteEl.textContent = '';
        var api = 'https://api.github.com/repos/' + UPDATE_CFG.repo + '/releases/latest';
        var headers = UPDATE_CFG.token ? { Authorization: 'token ' + UPDATE_CFG.token } : null;
        B.httpGet(api, 8000, headers).then(function (txt) {
            var rel;
            try { rel = JSON.parse(txt); } catch (e) { throw new Error('解析失败'); }
            if (!rel || !rel.tag_name) throw new Error('暂无发布版本');
            if (cmpVer(rel.tag_name, cur) > 0) {
                statusEl.innerHTML = '发现新版本 <b>v' + esc(rel.tag_name) + '</b>（当前 v' + esc(cur) + '）';
                var note = String(rel.body || '').trim();
                noteEl.textContent = note ? '更新说明：' + note : '暂无更新说明。';
                var url = releaseDownloadUrl(rel);
                if (url) {
                    var b = document.createElement('button');
                    b.className = 'sjsys-btn pri'; b.textContent = '前往下载';
                    b.onclick = function () { if (B.openExternal) B.openExternal(url); };
                    actionEl.appendChild(b);
                }
            } else {
                statusEl.textContent = '当前已是最新版本（v' + cur + '）';
            }
        }).catch(function () {
            statusEl.textContent = '检查更新失败：网络或仓库地址不可达';
        });
    }

    // 独立的「检查更新」小弹窗：检查中 / 结果 / 下载按钮都在这个弹窗里
    function openUpdateDialog() {
        var m = document.createElement('div');
        m.className = 'sjsys-mask';
        m.style.zIndex = '2147483001';
        m.innerHTML = '<div class="sjsys-card" style="width:430px;height:auto;max-height:72vh;">'
            + '<div class="sjsys-bar"><span>检查更新</span><button type="button" id="ud-x">✕</button></div>'
            + '<div class="sjsys-body">'
            + '<div class="sjsys-row"><b>更新检查</b><span id="ud-status">正在检查更新…</span></div>'
            + '<div class="sjsys-muted" id="ud-note" style="margin-bottom:8px;line-height:1.8;"></div>'
            + '<div id="ud-action" style="margin-bottom:6px;"></div>'
            + '</div>'
            + '<div class="sjsys-foot"><button class="sjsys-btn pri" id="ud-close">关闭</button></div></div>';
        document.body.appendChild(m);
        var closeUd = function () { if (m.parentNode) m.parentNode.removeChild(m); };
        m.querySelector('#ud-x').onclick = closeUd;
        m.querySelector('#ud-close').onclick = closeUd;
        m.addEventListener('click', function (e) { if (e.target === m) closeUd(); });
        checkUpdate(m.querySelector('#ud-status'), m.querySelector('#ud-note'), m.querySelector('#ud-action'));
    }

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
        var curVer = B.appVersion ? B.appVersion() : '1.0.0';
        body.innerHTML = '<h1>政教处管理系统</h1><div class="sjsys-sub">德育与政教管理 · 单机桌面版</div>'
            + '<div class="sjsys-desc">面向学校政教处的一体化管理工具，覆盖德育量化、宿舍、值周、班主任与物资台账。<br>本机运行，数据不上传，打开即用。</div><hr>'
            + '<div class="sjsys-row"><b>当前版本</b><span id="sjsys-ver">v' + esc(curVer) + '</span></div>'
            + '<div class="sjsys-row"><b>更新检查</b><span id="sjsys-update-status">点击下方「检查更新」按钮查看最新版本</span></div>'
            + '<div class="sjsys-muted" id="sjsys-update-note" style="margin-bottom:8px;"></div>'
            + '<div id="sjsys-update-action" style="margin-bottom:10px;"></div>'
            + '<div class="sjsys-row"><b>功能涵盖</b><span>德育量化与政教管理、宿舍与值周安排、<br>班主任与台账、师生名册与学籍档案。</span></div>'
            + '<div class="sjsys-row"><b>数据与文件</b><span>按学期自动建项目文件夹；导出自动归类，模板覆盖下载；<br>数据自动备份，误删可回滚到历史时点。</span></div>'
            + '<div class="sjsys-muted" id="sjsys-center">数据位置：</div><div class="sjsys-muted">政教处管理系统 · 本地版</div>';
        btn('知道了', true, close);
        var chk = document.createElement('button');
        chk.className = 'sjsys-btn'; chk.textContent = '检查更新';
        chk.setAttribute('data-act', 'check-update');
        foot.insertBefore(chk, foot.firstChild);
        // 弹窗内按钮统一走 mask 事件委托，避免直接 onclick 被覆盖
        mask.addEventListener('click', function (e) {
            var btnEl = e.target.closest('[data-act]');
            if (!btnEl) return;
            if (btnEl.getAttribute('data-act') === 'check-update') openUpdateDialog();
        });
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
