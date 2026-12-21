
(function () {
    'use strict';

    var STORE_KEY = 'sj_moral_ledger_v1';

    var CATEGORIES = [
        // 德育宣传
        '宣传用品', '奖状奖旗', '德育资料',
        // 宿舍管理
        '宿舍用品', '宿舍家具',
        // 卫生与值周
        '卫生用品', '值周用品',
        // 设备器材
        '广播设备', '体育器材', '维修工具',
        // 其他
        '其他'
    ];
    var UNITS = ['台', '件', '套', '张', '个', '幢', '批', '册', '把', '块', '组'];
    var STATUSES = ['在用', '闲置', '维修中', '损坏', '已报废'];
    var STATUS_CLS = {
        '在用': 'al-badge-inuse', '闲置': 'al-badge-idle', '维修中': 'al-badge-repair',
        '损坏': 'al-badge-damaged', '已报废': 'al-badge-scrapped'
    };

    // 当前筛选条件
    var filter = { keyword: '', category: '' };
    // 默认定位到当前月；当前月不在本学期月份范围内（如寒暑假）时退回「综合」
    var viewMonth = (function () {
        var m = new Date().getMonth() + 1;
        return getTermMonths().indexOf(m) >= 0 ? m : 0;
    })();
    // ========== 出入库流水（智能核实库存） ==========
    var FLOW_TYPES = [{ name: '入库', dir: 1 }, { name: '出库', dir: -1 }, { name: '领用', dir: -1 }, { name: '损坏', dir: -1 }, { name: '报废', dir: -1 }, { name: '退回', dir: 1 }];
    var flowItemId = null;
    function getFlows(it) { return (it && Array.isArray(it.flows)) ? it.flows : []; }
        /** 流水方向：优先取流水自身 dir 字段，旧数据按类型关键字兜底 */
    function flowDirOf(f) {
        if (f && (f.dir === 1 || f.dir === -1)) return f.dir;
        return flowTypeDir(f && f.type);
    }
    /** 本学期起始时间（第一学期 8/26 开学，第二学期 2/26 开学） */
    function termStartMs() {
        var term = currentTermKey() || '';
        var y = parseInt(term, 10) || new Date().getFullYear();
        return term.indexOf('第二学期') >= 0 ? new Date(y + 1, 1, 26).getTime() : new Date(y, 7, 26).getTime();
    }
    /** 跨学期追溯：同一物品在所有学期的流水 */
    function allTermFlows(itemId) {
        var raw = null;
        try { raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch (e) { return []; }
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
        var out = [];
        Object.keys(raw).forEach(function (term) {
            var list = raw[term];
            if (!Array.isArray(list)) return;
            list.forEach(function (it) {
                if (!it || it.id !== itemId) return;
                getFlows(it).forEach(function (fl) { out.push({ term: term, flow: fl }); });
            });
        });
        return out;
    }
    function escFlowHtml(v) {
        return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    /** 跨学期追溯：在出入库弹窗下方列出同一物品其它学期的流水（只读） */
    function renderFlowHistory(itemId) {
        var $t = $('[id$="-flow-tbody"]');
        if (!$t.length) return;
        var p = ($t.attr('id') || '').replace(/-flow-tbody$/, '');
        $('#' + p + '-flow-history').remove();
        var cur = currentTermKey(), groups = {};
        allTermFlows(itemId).forEach(function (h) {
            if (!h || h.term === cur) return;
            (groups[h.term] = groups[h.term] || []).push(h.flow);
        });
        var terms = Object.keys(groups).sort().reverse();
        if (!terms.length) return;
        var html = '<div id="' + p + '-flow-history" class="mt-3">' +
            '<div class="fw-bold mb-2">跨学期流水（只读 · 同一物品）</div>' +
            '<div class="table-responsive"><table class="data-table table-sm">' +
            '<thead><tr><th style="width:var(--ds-col-w-170);">学期</th><th style="width:var(--ds-col-w-130);">日期</th><th style="width:var(--ds-col-w-80);">类型</th><th style="width:var(--ds-col-w-76);">数量</th><th style="width:var(--ds-col-w-100);">经办人</th><th>备注</th></tr></thead><tbody>';
        terms.forEach(function (t) {
            groups[t].slice().sort(function (a, b) { return new Date(b.time) - new Date(a.time); }).forEach(function (fl) {
                var dir = flowDirOf(fl);
                html += '<tr><td>' + escFlowHtml(t) + '</td><td>' + fmtFlowTime(fl.time) + '</td>' +
                    '<td>' + escFlowHtml(fl.type) + '</td>' +
                    '<td class="' + (dir > 0 ? 'num-positive' : 'num-negative') + '">' + (dir > 0 ? '+' : '') + (fl.qty || 0) + '</td>' +
                    '<td>' + escFlowHtml(fl.operator || '—') + '</td><td>' + escFlowHtml(fl.remark || '—') + '</td></tr>';
            });
        });
        html += '</tbody></table></div></div>';
        var $anchor = $t.closest('.table-responsive');
        if ($anchor.length) $anchor.after(html); else $t.closest('table').after(html);
    }
    /** 主档同步：同一物品的名称/类别/单位/单价/地点/保管人/状态/备注在主档唯一，跨学期保持一致 */
    function syncMasterFields(id, master) {
        if (!id || !master) return;
        var all = null;
        try { all = JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch (e) { return; }
        if (!all || typeof all !== 'object' || Array.isArray(all)) return;
        var cur = currentTermKey(), changed = false;
        Object.keys(all).forEach(function (t) {
            if (t === cur || !Array.isArray(all[t])) return;
            all[t].forEach(function (x) {
                if (!x || x.id !== id) return;
                Object.keys(master).forEach(function (k) {
                    if (k === 'id' || k === 'qty' || k === 'flows' || k === 'createdAt' || k === 'updatedAt' || k === 'purchaseDate') return;
                    if (master[k] !== undefined && x[k] !== master[k]) { x[k] = master[k]; changed = true; }
                });
            });
        });
        if (changed) { try { localStorage.setItem(STORE_KEY, JSON.stringify(all)); } catch (e) {} }
    }
    /** 筛选下拉宽度自适应：按最长选项文字设置宽度，避免「全部类别」被截断 */
    function autoFitSelect(sel) {
        var $s = $(sel);
        if (!$s.length) return;
        var el = $s.get(0);
        var cs = window.getComputedStyle(el);
        var ctx = document.createElement('canvas').getContext('2d');
        ctx.font = cs.fontSize + ' ' + cs.fontFamily;
        var w = 0;
        $s.find('option').each(function () {
            w = Math.max(w, ctx.measureText($(this).text()).width);
        });
        var padL = parseFloat(cs.paddingLeft) || 0;
        var padR = parseFloat(cs.paddingRight) || 0;
        el.style.width = Math.ceil(w + padL + padR + 12) + 'px';
    }
function flowTypeDir(name) {
        for (var i = 0; i < FLOW_TYPES.length; i++) { if (FLOW_TYPES[i].name === name) return FLOW_TYPES[i].dir; }
        // 兼容旧数据或其它台账的类型写法：不认识的类型按 0 处理会导致「登记后库存不变」
        if (/归还|入库|退回|采购|调入|盘盈/.test(name || '')) return 1;
        if (/出库|借出|发放|领用|损坏|报废|损耗|丢失|调出|盘亏/.test(name || '')) return -1;
        return 0;
    }
    /** 登记日期（毫秒）：优先登记日期，其次登记/更新时间；无法解析返回 0（视为最早，始终显示） */
    function itemDateMs(it) {
        var v = it && (it.purchaseDate || it.createdAt || it.updatedAt);
        if (!v) return 0;
        var d = new Date(v);
        if (isNaN(d.getTime()) && typeof normDate === 'function') {
            var nd = normDate(v);
            if (nd && nd.val) d = new Date(nd.val.replace(/-/g, '/'));
        }
        if (isNaN(d.getTime())) d = new Date(String(v).replace(/[年月\/.]/g, '-').replace('日', ''));
        return isNaN(d.getTime()) ? 0 : d.getTime();
    }
    /** 指定月份结束（下月1日0点）的时间戳：跨学年结转的数据按真实日期比较，不会误判 */
    function monthEndMs(m) {
        var term = SJ.Utils.getCurrentTerm() || SJ.Utils.defaultTerm();
        var startYear = parseInt(term, 10) || new Date().getFullYear();
        var month = parseInt(m, 10);
        var year = (term.indexOf('第一学期') >= 0 && month >= 9) ? startYear : startYear + 1;
        return new Date(year, month, 1).getTime();
    }
    /** 库存（可指定「截至某月」：只累计该月及以前的出入库，用于按月查看的历史结存） */
    function stockOf(it, uptoMonth) {
        var s = Number(it && it.qty) || 0;
        var limit = uptoMonth ? monthEndMs(uptoMonth) : Infinity;
        getFlows(it).forEach(function (f) {
            var t = new Date(f.time).getTime();
            if (uptoMonth && t >= limit) return;
            s += flowDirOf(f) * (Number(f.qty) || 0);
        });
        return s;
    }
    /** 月初时间戳（与 monthEndMs 的同学年口径） */
    function monthStartMs(m) {
        var term = SJ.Utils.getCurrentTerm() || SJ.Utils.defaultTerm();
        var startYear = parseInt(term, 10) || new Date().getFullYear();
        var month = parseInt(m, 10);
        var year = (term.indexOf('第一学期') >= 0 && month >= 9) ? startYear : startYear + 1;
        return new Date(year, month - 1, 1).getTime();
    }
    /** 流水时间（时间无效时回退到登记日期，避免被误算进每一个月份） */
    function flowMsOf(f, it) {
        var t = new Date(f && f.time).getTime();
        if (isNaN(t)) t = itemDateMs(it);
        return t;
    }
    /** 数量：按月=月初结存（期初），综合=登记数量 */
    function openQtyOf(it, m) {
        if (!m) {
            var ts0 = termStartMs(), q0 = Number(it && it.qty) || 0, base0 = 0;
            if (itemDateMs(it) < ts0) {
                base0 = q0;
                getFlows(it).forEach(function (f) {
                    if (flowMsOf(f, it) < ts0) base0 += flowDirOf(f) * (Number(f.qty) || 0);
                });
            }
            return base0;
        }
        var st = monthStartMs(m);
        var s = itemDateMs(it) < st ? (Number(it && it.qty) || 0) : 0;
        getFlows(it).forEach(function (f) {
            if (flowMsOf(f, it) < st) s += flowDirOf(f) * (Number(f.qty) || 0);
        });
        return s;
    }
    /** 入库：按月=当月入库（登记当月把登记数量记入入库），综合=全部加项 */
    function monthInQty(it, m) {
        if (!m) {
            var ts1 = termStartMs(), in0 = (itemDateMs(it) >= ts1) ? (Number(it && it.qty) || 0) : 0;
            getFlows(it).forEach(function (f) {
                if (flowMsOf(f, it) >= ts1 && flowDirOf(f) > 0) in0 += Number(f.qty) || 0;
            });
            return in0;
        }
        var st = monthStartMs(m), en = monthEndMs(m), s = 0;
        var d = itemDateMs(it);
        if (d >= st && d < en) s += Number(it && it.qty) || 0;
        getFlows(it).forEach(function (f) {
            var t = flowMsOf(f, it);
            if (t >= st && t < en && flowDirOf(f) > 0) s += Number(f.qty) || 0;
        });
        return s;
    }
    /** 出库：按月=当月出库，综合=全部减项 */
    function monthOutQty(it, m) {
        if (!m) {
            var ts2 = termStartMs(), out0 = 0;
            getFlows(it).forEach(function (f) {
                if (flowMsOf(f, it) >= ts2 && flowDirOf(f) < 0) out0 += Number(f.qty) || 0;
            });
            return out0;
        }
        var st = monthStartMs(m), en = monthEndMs(m), s = 0;
        getFlows(it).forEach(function (f) {
            var t = flowMsOf(f, it);
            if (t >= st && t < en && flowDirOf(f) < 0) s += Number(f.qty) || 0;
        });
        return s;
    }
    /** 库存：按月=月末结存，综合=当前库存（月初结存 + 当月入库 − 当月出库） */
    function stockInView(it, m) {
        return openQtyOf(it, m) + monthInQty(it, m) - monthOutQty(it, m);
    }
    function pad2(n) { return n < 10 ? '0' + n : '' + n; }
        function fmtFlowTime(v) {
        if (!v) return '—';
        var s = String(v).trim().slice(0, 10).replace(/[\/.]/g, '-');
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
        var d = new Date(v);
        if (isNaN(d.getTime())) return SJ.Utils.escape(String(v));
        return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    }
    function nowLocalValue() {
        var d = new Date();
        // 按月查看时：仅当所选月份属于当前学期才取该月（9~1月第一学期，3~7月第二学期），否则取今天
        if (viewMonth && getTermMonths().indexOf(viewMonth) >= 0 && (d.getMonth() + 1) !== viewMonth) {
            var term = SJ.Utils.getCurrentTerm() || SJ.Utils.defaultTerm();
            var sy = parseInt(term, 10) || d.getFullYear();
            // 9~12 月属学年起始年，1~7 月属次年
            d = new Date(viewMonth >= 9 ? sy : sy + 1, viewMonth - 1, 1);
        }
        return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    }
    function ensureFlowModal() {
        if ($('#alFlowModal').length) return;
        $('body').append(
            '<div class="modal fade" id="alFlowModal" tabindex="-1">' +
            '<div class="modal-dialog modal-lg modal-dialog-centered"><div class="modal-content">' +
            '<div class="modal-header"><h5 class="modal-title">出入库登记</h5><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="关闭"></button></div>' +
            '<div class="modal-body">' +
            '<div id="al-flow-info" class="alert alert-info mb-2"></div>' +
            '<div class="row g-2 align-items-end">' +
            '<div class="col-md-2"><label class="form-label mb-1">类型</label><select id="al-flow-type" class="form-select form-select-sm"></select></div>' +
            '<div class="col-md-2"><label class="form-label mb-1">数量</label><input id="al-flow-qty" type="number" min="1" class="form-control form-control-sm"></div>' +
            '<div class="col-md-3"><label class="form-label mb-1">日期</label><input id="al-flow-time" type="date" class="form-control form-control-sm"></div>' +
            '<div class="col-md-2"><label class="form-label mb-1">经办人</label><input id="al-flow-operator" class="form-control form-control-sm"></div>' +
            '<div class="col-md-3"><label class="form-label mb-1">备注</label><input id="al-flow-remark" class="form-control form-control-sm"></div>' +
            '<div class="col-12 text-end"><button type="button" id="al-flow-save" class="btn btn-primary btn-sm">登记</button></div>' +
            '</div>' +
            '<div class="table-responsive mt-3"><table class="data-table table-sm">' +
            '<thead><tr><th style="width:var(--ds-col-w-140);">日期</th><th style="width:var(--ds-col-w-80);">类型</th><th style="width:var(--ds-col-w-76);">数量</th><th style="width:var(--ds-col-w-100);">经办人</th><th>备注</th><th style="width:var(--ds-col-w-76);white-space:nowrap;">操作</th></tr></thead>' +
            '<tbody id="al-flow-tbody"></tbody></table></div>' +
            '</div></div></div></div>'
        );
    }
    function findFlowItem() {
        var list = getData();
        return { list: list, item: list.find(function (x) { return x.id === flowItemId; }) };
    }
    function renderFlowBody() {
        var f = findFlowItem();
        if (!f.item) return;
        var stock = stockOf(f.item);
        $('#al-flow-info').html('编号：<b>' + SJ.Utils.escape(f.item.code || '—') + '</b>　名称：<b>' + SJ.Utils.escape(f.item.name || '') + '</b>　当前库存：<b class="' + (stock <= 0 ? 'num-negative' : '') + '">' + stock + '</b> ' + SJ.Utils.escape(f.item.unit || '件'));
        var flows = getFlows(f.item).slice().sort(function (a, b) { return new Date(b.time) - new Date(a.time); });
        var rows = flows.map(function (fl) {
            var dir = flowDirOf(fl);
            return '<tr><td>' + fmtFlowTime(fl.time) + '</td>' +
                '<td><span class="badge ' + (dir > 0 ? 'badge-success' : 'badge-danger') + '">' + SJ.Utils.escape(fl.type) + '</span></td>' +
                '<td class="' + (dir > 0 ? 'num-positive' : 'num-negative') + '">' + (dir > 0 ? '+' : '') + (fl.qty || 0) + '</td>' +
                '<td>' + SJ.Utils.escape(fl.operator || '—') + '</td>' +
                '<td>' + SJ.Utils.escape(fl.remark || '—') + '</td>' +
                '<td><button type="button" class="btn btn-link btn-sm p-0 text-danger al-flow-del" data-fid="' + fl.id + '">删除</button></td></tr>';
        });
        $('#al-flow-tbody').html(rows.length ? rows.join('') : '<tr><td colspan="6" class="text-center text-muted">暂无出入库流水</td></tr>');
        renderFlowHistory(flowItemId);
    }
    function openFlowModal(id) {
        ensureFlowModal();
        flowItemId = id;
                $('#al-flow-type').html(FLOW_TYPES.map(function (t) {
            return '<option value="' + t.name + '">' + t.name + (t.dir > 0 ? '（+）' : '（−）') + '</option>';
        }).join(''));
        $('#al-flow-type').val(FLOW_TYPES[0].name);
        $('#al-flow-qty').val('');
        $('#al-flow-time').val(nowLocalValue());
        $('#al-flow-operator').val('');
        $('#al-flow-remark').val('');
        renderFlowBody();
        new bootstrap.Modal($('#alFlowModal')[0]).show();
    }
    function saveFlow() {
        var f = findFlowItem();
        if (!f.item) return;
        var type = $('#al-flow-type').val();
        var qty = parseInt($('#al-flow-qty').val(), 10);
        var timeVal = $('#al-flow-time').val();
        if (!qty || qty <= 0) { SJ.Utils.alert('请填写大于 0 的数量', 'warning'); return; }
        if (!timeVal) { SJ.Utils.alert('请选择操作日期', 'warning'); return; }
        var dir = flowTypeDir(type);
        var stock = stockOf(f.item);
        if (dir < 0 && qty > stock) {
            SJ.Utils.alert('库存不足，已拦截：当前库存 ' + stock + '，无法' + type + ' ' + qty + ' ' + (f.item.unit || '件') + '。', 'warning');
            return;
        }
        if (!f.item.flows) f.item.flows = [];
        f.item.flows.push({
            id: 'f' + Date.now() + Math.random().toString(36).slice(2, 5),
            type: type, dir: flowTypeDir(type), qty: qty, time: timeVal.replace('T', ' ').slice(0, 10),
            operator: $.trim($('#al-flow-operator').val()) || '—',
            remark: $.trim($('#al-flow-remark').val()), createdAt: Date.now()
        });
        setData(f.list);
        // 流水所在月份与当前查看月份不同时，自动切到该月（或综合），避免「减了却看不出变化」
        var fm = parseInt(String(timeVal).slice(5, 7), 10);
        var switched = false;
        if (viewMonth && fm && fm !== viewMonth) {
            viewMonth = getTermMonths().indexOf(fm) >= 0 ? fm : 0;
            switched = true;
        }
        if (switched) { $('[id$="-month-tabs"]').replaceWith(renderMonthTabs()); }
        refreshView();
        $('#al-flow-qty').val('');
        renderFlowBody();
    }
    function deleteFlow(fid) {
        var f = findFlowItem();
        if (!f.item) return;
        SJ.Utils.confirm('确定删除这笔出入库流水？删除后库存会自动恢复。', function () {
            f.item.flows = getFlows(f.item).filter(function (x) { return x.id !== fid; });
            setData(f.list);
            refreshView();
            renderFlowBody();
        });
    }
    $(document).on('click', '.al-btn-flow', function () { openFlowModal($(this).attr('data-id')); });
    $(document).on('click', '#al-flow-save', saveFlow);
    $(document).on('click', '.al-flow-del', function () { deleteFlow($(this).attr('data-fid')); });

    var editingId = null;
    var importPlan = null;

    // ========== 数据层 ==========
    function safeGet(key, def) {
        try {
            var raw = localStorage.getItem(key);
            if (!raw) return def;
            return JSON.parse(raw);
        } catch (e) { return def; }
    }
    function safeSet(key, val) {
        try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
    }
    /** 学期隔离：台账数据按当前学期存放；旧版全局数组首次访问自动迁移到当前学期 */
    function currentTermKey() {
        return SJ.Utils.getCurrentTerm() || '未设置学期';
    }
    function readAllTerms() {
        var raw = safeGet(STORE_KEY, null);
        if (Array.isArray(raw)) {
            var map = {};
            map[currentTermKey()] = raw;
            safeSet(STORE_KEY, map);
            return map;
        }
        return (raw && typeof raw === 'object') ? raw : {};
    }
        // 按「类别」自动归类排序：先按类别预设顺序，再按编号/名称
    function sortByCategory(list) {
        var order = {};
        (typeof CATEGORIES !== 'undefined' ? CATEGORIES : []).forEach(function (c, i) { order[c] = i; });
        return (list || []).slice().sort(function (a, b) {
            var ca = String((a && a.category) || '').trim(), cb = String((b && b.category) || '').trim();
            if (!ca && cb) return 1;
            if (ca && !cb) return -1;
            var oa = order[ca] == null ? 999 : order[ca];
            var ob = order[cb] == null ? 999 : order[cb];
            if (oa !== ob) return oa - ob;
            if (ca !== cb) return ca.localeCompare(cb, 'zh-CN');
            return String((a && (a.code || a.name)) || '').localeCompare(String((b && (b.code || b.name)) || ''), 'zh-CN');
        });
    }
function getData() {
        var list = readAllTerms()[currentTermKey()] || [];
        // 一次性迁移旧版政府口径资金来源 → 企办学校口径
        var migrated = false;
        var LEGACY_FUND = { '财政拨款': '公司拨款', '自筹资金': '学校自筹' };
        var LEGACY_STATUS = { '完好': '在用', '正常使用': '在用', '轻度使用': '在用', '重度使用': '在用', '有损坏': '损坏' };
        list.forEach(function (it) {
            if (LEGACY_FUND[it.fundSource]) { it.fundSource = LEGACY_FUND[it.fundSource]; migrated = true; }
            // 状况统一：完好/正常使用/轻度使用/重度使用 → 在用；有损坏 → 损坏
            if (LEGACY_STATUS[it.status]) { it.status = LEGACY_STATUS[it.status]; migrated = true; }
        });
        if (migrated) setData(list);
        return sortByCategory(list);
    }
    function setData(list) {
        var all = readAllTerms();
        all[currentTermKey()] = list;
        safeSet(STORE_KEY, all);
    }

    /** 生成下一个资产编号：BG-0001（政教处 ZJ 字头，取现有编号最大序号 +1） */
    function nextCode(list) {
        var max = 0;
        (list || getData()).forEach(function (it) {
            var m = String(it.code || '').match(/(\d+)\s*$/);
            if (m) max = Math.max(max, parseInt(m[1], 10));
        });
        var n = max + 1;
        return 'ZJ-' + ('000' + n).slice(-4);
    }

    // ========== 渲染 ==========
    function render() {
        var $content = Layout.render('moralLedger', {
            title: '政教处台账',
            breadcrumb: '系统首页 / 政教处台账'
        });
        $content.addClass('is-fill');   // 台账页：整页不滚，表格卡片内部滚动

        var html = '' +
  '<div class="panel is-fill">' +
    '<div class="panel-toolbar">' +
      renderMonthTabs() +
      '<div class="search-box">' +
        '<input type="text" class="form-control form-control-sm" id="al-search" placeholder="搜索编号 / 名称 / 地点 / 保管人">' +
        '<select class="form-select form-select-sm" id="al-filter-category"></select>' +
      '</div>' +
      '<div class="al-stat-row tb-info" id="al-stats"></div>' +
      '<div class="btn-group-action">' +
        '<button class="btn btn-primary btn-sm" id="al-btn-add">新增资产</button>' +
        '<button class="btn btn-outline-secondary btn-sm" id="al-btn-import" title="选择按本页模板填好的Excel：编号或名称相同的更新，没有的自动新增">导入Excel</button>' +
        '<select class="form-select form-select-sm" id="al-export-mode" title="综合=本学期全部数据一个工作表；分工作表=综合 + 本学期每月各一个工作表"><option value="all">综合</option><option value="bymonth">分工作表</option></select>' +
        '<button class="btn btn-outline-success btn-sm" id="al-btn-export">导出Excel</button>' +
        '<div class="ds-more">' +
          '<button type="button" class="btn btn-sm btn-outline-secondary ds-more-btn" aria-haspopup="true" aria-expanded="false"><i class="bi bi-three-dots"></i><span>更多</span></button>' +
          '<div class="ds-menu">' +
            '<div class="ds-menu-label">导入导出</div>' +
            '<button type="button" class="ds-menu-item" id="al-btn-template" title="下载导入模板，Excel里填好后再点「导入Excel」"><i class="bi bi-file-earmark-arrow-down"></i><span>下载模板</span></button>' +
            '<div class="ds-menu-sep"></div>' +
            '<div class="ds-menu-label">批量操作</div>' +
            '<button type="button" class="ds-menu-item is-danger" id="al-btn-batch-del"><i class="bi bi-trash3"></i><span>删除选中</span> <span class="al-bd-cnt" id="al-bd-cnt"></span></button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="table-card">' +
      '<table class="data-table ledger-table ml-assets">' + renderTableHeader() +
      '<tbody id="al-tbody"></tbody></table>' +
    '</div>' +
      '<div class="al-addrow-bar">' +
        '<button class="btn btn-outline-primary btn-sm" id="al-btn-addrow" type="button">增加行</button>' +
      '<span class="al-sum-inline"></span>' +
        '<span class="tip">表格内可直接输入，回车即保存</span>' +
      '</div>' +
  '</div>';

        $content.html(html);

        // 行内直接编辑：失焦/回车即保存
        $content.off('.alcell');
        $content.on('change.alcell', '#al-tbody .al-cell', function () { saveCell(this); });
        $content.on('keydown.alcell', '#al-tbody input.al-cell', function (e) {
            if (e.key === 'Enter') { e.preventDefault(); this.blur(); }
        });
        $content.on('click.alcell', '#al-btn-addrow', function () { addBlankRow(); });

        $content.off('click', '.al-month-tab');
        $content.on('click', '.al-month-tab', function () {
            var m = parseInt($(this).attr('data-m'), 10) || 0;
            if (m === viewMonth) return;
            viewMonth = m;
            $('[id$="-month-tabs"]').replaceWith(renderMonthTabs());
            refreshView();
        });

        // 筛选下拉
        // 筛选下拉：固定类别 + 历史数据中出现的其它类别
        var catOpts = CATEGORIES.slice();
        getData().forEach(function (it) {
            if (it.category && catOpts.indexOf(it.category) < 0) catOpts.push(it.category);
        });
        $('#al-filter-category').html('<option value="">全部类别</option>' +
            catOpts.map(function (c) { return '<option value="' + c + '"' + (filter.category === c ? ' selected' : '') + '>' + c + '</option>'; }).join(''));
        autoFitSelect('#al-filter-category');
        $('#al-search').val(filter.keyword);
        fitSearchWidth();

        refreshView();
    }

    /** 搜索框宽度按占位文字内容自适应（.search-box 全局样式带 flex:1，需先解除才能自定义宽度） */
    function fitSearchWidth() {
        var el = $('#al-search').get(0);
        if (!el) return;
        el.style.flex = '0 0 auto';
        var fs = window.getComputedStyle(el);
        var ctx = document.createElement('canvas').getContext('2d');
        ctx.font = fs.fontSize + ' ' + fs.fontFamily;
        var w = ctx.measureText(el.placeholder || '').width;
        var pad = parseFloat(fs.paddingLeft) + parseFloat(fs.paddingRight);
        el.style.width = Math.max(280, Math.ceil(w + pad + 36)) + 'px';
    }

    /** 按当前筛选条件过滤 */
    /** 当前学期月份（参考超市台账） */
    function getTermMonths() {
        var term = SJ.Utils.getCurrentTerm() || SJ.Utils.defaultTerm();
        return term.indexOf('第一学期') >= 0 ? [9, 10, 11, 12, 1] : [3, 4, 5, 6, 7];
    }

    /** 日期 -> <input type="date"> 值（YYYY-MM-DD），无法解析时返回空串 */
    function dateInputVal(v) {
        if (!v) return '';
        var d = new Date(v);
        if (isNaN(d.getTime()) && typeof normDate === 'function') {
            var nd = normDate(v);
            if (nd && nd.val) d = new Date(nd.val.replace(/-/g, '/'));
        }
        if (isNaN(d.getTime())) d = new Date(String(v).replace(/[年月\/.]/g, '-').replace('日', ''));
        if (isNaN(d.getTime())) return '';
        var p = function (n) { return (n < 10 ? '0' : '') + n; };
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }

    /** 月份切换标签：综合 + 当前学期各月份（参考超市台账） */
    function renderMonthTabs() {
        // 学期切换后若原所选月份不属于当前学期，回到「综合」，避免日期落到错误年份
        if (viewMonth && getTermMonths().indexOf(viewMonth) < 0) viewMonth = 0;
        var months = getTermMonths();
        var html = '<div class="al-month-tabs d-flex flex-wrap align-items-center gap-2" id="al-month-tabs">' +
            '<span class="text-muted fw-bold" title="按月查看=截至该月的结存：该月及以前登记、未出库或损坏的资产继续显示">按月查看：</span>' +
            '<button type="button" class="btn btn-sm ' + (viewMonth === 0 ? 'btn-primary' : 'btn-outline-primary') + ' al-month-tab" data-m="0">综合</button>';
        months.forEach(function (m) {
            html += '<button type="button" class="btn btn-sm ' + (viewMonth === m ? 'btn-primary' : 'btn-outline-primary') + ' al-month-tab" data-m="' + m + '">' + m + '月</button>';
        });
        return html + '</div>';
    }

    function getFilteredList(list) {
        var kw = $.trim(filter.keyword).toLowerCase();
        return list.filter(function (it) {
            // 按月查看 = 截至该月的结存：该月及以前登记、且未出库/损坏的资产继续显示（不随月份消失）
            if (viewMonth && itemDateMs(it) >= monthEndMs(viewMonth)) return false;   // 该月之后才登记的资产不提前显示
            if (filter.category && it.category !== filter.category) return false;
            if (kw) {
                var hay = [it.code, it.name, it.custodian, it.location, it.spec, it.remark]
                    .map(function (x) { return String(x || '').toLowerCase(); }).join(' ');
                if (hay.indexOf(kw) < 0) return false;
            }
            return true;
        });
    }

    function renderTableHeader() {
        return '<thead><tr>' +
            '<th class="col-chk" style="width:var(--ds-col-w-40);"><input type="checkbox" id="al-check-all" title="全选/取消全选当前列表"></th>' +
            '<th style="width:var(--ds-col-w-44);">序号</th>' +
            '<th style="width:var(--ds-col-w-90);">资产编号</th>' +
            '<th>资产名称</th>' +
            '<th style="width:var(--ds-col-w-84);">类别</th>' +
            '<th style="width:78px;">单位</th>' +
            '<th style="width:var(--ds-col-w-56);">结存</th>' +
            '<th style="width:var(--ds-col-w-60);">单价(元)</th>' +
            '<th style="width:var(--ds-col-w-66);">总价(元)</th>' +
            '<th style="width:var(--ds-col-w-92);">存放地点</th>' +
            '<th style="width:var(--ds-col-w-60);">保管人</th>' +
            '<th style="width:var(--ds-col-w-60);">状况</th>' +
            '<th style="width:var(--ds-col-w-90);">备注</th>' +
            '<th style="width:var(--ds-col-w-250);">操作</th>' +
            '</tr></thead>';
    }

    /** 刷新统计卡片 + 表格（不重渲染布局，筛选输入不丢焦点） */
    function fmtMoney(v) {
        var n = Math.round((v || 0) * 100) / 100;
        return n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    /** 顶部统计（行内编辑只刷新统计，不重建表格，避免输入框失焦） */
    function updateStats(all) {
        var totalQty = 0, totalValue = 0, scrappedCnt = 0;
        (all || []).forEach(function (it) {
            totalQty += (it.qty || 0);
            totalValue += (it.qty || 0) * (it.unitPrice || 0);
            if (it.status === '已报废') scrappedCnt++;
        });
        $('#al-stats').html(
            '<div class="al-stat"><span class="lbl">资产种类</span><span class="val">' + (all || []).length + '</span></div>' +
            '<div class="al-stat"><span class="lbl">资产总数量</span><span class="val v-blue">' + totalQty + '</span></div>' +
            '<div class="al-stat"><span class="lbl">资产总价值（元）</span><span class="val v-green">' + fmtMoney(totalValue) + '</span></div>' +
            '<div class="al-stat"><span class="lbl">已报废（项）</span><span class="val v-red">' + scrappedCnt + '</span></div>'
        );
    }

    // ========== 行内直接编辑 ==========
    // 按内容估算列宽：中文 13px、其它 7px，让列随最长内容自适应
    var CELL_MIN = { name: 132, category: 108, unit: 64, unitPrice: 80, location: 100, custodian: 80, status: 88, remark: 120, author: 90, publisher: 100, type: 72, grade: 80 };
    var CELL_MAX = { name: 340, category: 220, unit: 110, unitPrice: 150, location: 260, custodian: 150, status: 130, remark: 340, author: 220, publisher: 260, type: 130, grade: 130 };
    function cellW(f, text) {
        var s = String(text === null || text === undefined ? '' : text);
        var w = 24;
        for (var i = 0; i < s.length; i++) { w += s.charCodeAt(i) > 255 ? 13 : 7; }
        var mn = CELL_MIN[f] || 80, mx = CELL_MAX[f] || 260;
        return Math.max(mn, Math.min(mx, w));
    }
    function cellInput(it, f, attrs) {
        var v = (it[f] === undefined || it[f] === null) ? '' : it[f];
        return '<input class="al-cell" data-id="' + it.id + '" data-f="' + f + '" style="width:' + cellW(f, v) + 'px" value="' +
            SJ.Utils.escape(String(v)) + '" ' + (attrs || '') + '>';
    }
    function cellSelect(it, f, opts) {
        var cur = it[f] || '';
        var longest = cur;
        opts.forEach(function (o) { if (cellW(f, o) > cellW(f, longest)) longest = o; });
        var html = '<select class="al-cell" data-id="' + it.id + '" data-f="' + f + '" style="width:' + cellW(f, longest) + 'px">';
        opts.forEach(function (o) {
            html += '<option value="' + SJ.Utils.escape(o) + '"' + (o === cur ? ' selected' : '') + '>' + SJ.Utils.escape(o) + '</option>';
        });
        if (cur && opts.indexOf(cur) < 0) {
            html += '<option value="' + SJ.Utils.escape(cur) + '" selected>' + SJ.Utils.escape(cur) + '</option>';
        }
        return html + '</select>';
    }
    /** 单元格变化即写入数据（编号不参与编辑） */
    function saveCell(el) {
        var $el = $(el);
        var id = $el.attr('data-id');
        var f = $el.attr('data-f');
        if (!id || !f) return;
        var list = getData();
        var it = null, isNew = false;
        for (var i = 0; i < list.length; i++) { if (list[i].id === id) { it = list[i]; break; } }
        if (!it) {
            // 占位空行：首次输入时才创建真实记录并分配编号
            it = placeholderRec();
            it.id = id;
            it.code = nextCode(list);
            list.push(it);
            isNew = true;
            $el.closest('tr').find('.col-code').text(it.code || '—');
        }
        var v = $el.val();
        if (f === 'unitPrice') {
            v = Math.round(Math.max(0, parseFloat(v) || 0) * 100) / 100;
        } else {
            v = $.trim(v);
            if (f === 'category' && !v) v = '其他';
            if (f === 'unit' && !v) v = '件';
            if (f === 'status' && !v) v = '在用';
        }
        var old = (it[f] === undefined || it[f] === null) ? '' : it[f];
        if (!isNew && String(old) === String(v)) return;
        it[f] = v;
        it.updatedAt = Date.now();
        setData(list);
        refreshCodes();
        syncMasterFields(id, it);
        $el.css('width', cellW(f, v) + 'px');
        var $tr = $el.closest('tr');
        var total = (it.qty || 0) * (it.unitPrice || 0);
        $tr.find('.al-total').text(total ? fmtMoney(total) : '—');
        if (f === 'status') $tr.toggleClass('row-scrapped', v === '已报废');
        updateStats(getData());
    }
    /** 表格下方「增加行」：生成空记录并自动分配编号 */
    function addBlankRow() {
        var list = getData();
        var it = {
            id: (SJ.Utils.genId ? SJ.Utils.genId('A') : ('al_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7))),
            code: nextCode(list),
            name: '', category: CATEGORIES[0], unit: '件', qty: 0, unitPrice: 0,
            location: '', custodian: '', status: '在用', remark: '',
            purchaseDate: nowLocalValue(),
            createdAt: Date.now(), updatedAt: Date.now()
        };
        list.push(it);
        setData(list);
        // 清空筛选并回到综合视图，保证新行可见
        filter.keyword = '';
        filter.category = '';
        $('#al-search').val('');
        $('#al-filter-category').val('');
        if (viewMonth) {
            viewMonth = 0;
            $('[id$="-month-tabs"]').replaceWith(renderMonthTabs());
        }
        refreshView();
        var $row = $('#al-tbody tr[data-id="' + it.id + '"]');
        if ($row.length) {
            $row.find('.al-cell[data-f="name"]').focus();
            if ($row.get(0).scrollIntoView) $row.get(0).scrollIntoView({ block: 'nearest' });
        }
    }

    /** 单行渲染（真实数据行与末尾占位空行共用） */
    function rowHtml(it, idx) {
        var itVal = (it.qty || 0) * (it.unitPrice || 0);
        var rowCls = it.status === '已报废' ? ' class="row-scrapped"' : '';
        return '<tr' + rowCls + ' data-id="' + it.id + '">' +
            '<td class="col-chk"><input type="checkbox" class="al-row-check" data-id="' + it.id + '" title="选择该资产"></td>' +
            '<td>' + (idx + 1) + '</td>' +
            '<td class="col-code">' + SJ.Utils.escape(it.code || '—') + '</td>' +
            '<td class="col-name">' + cellInput(it, 'name', 'placeholder="资产名称"') + '</td>' +
            '<td>' + cellSelect(it, 'category', CATEGORIES) + '</td>' +
            '<td>' + cellSelect(it, 'unit', UNITS) + '</td>' +
            '<td class="col-num num-negative">' + stockInView(it, viewMonth) + '</td>' +
            '<td class="col-money">' + cellInput(it, 'unitPrice', 'type="number" step="0.01" min="0" placeholder="0.00"') + '</td>' +
            '<td class="col-money al-total">' + (itVal ? fmtMoney(itVal) : '—') + '</td>' +
            '<td class="col-left">' + cellInput(it, 'location', 'placeholder="存放地点"') + '</td>' +
            '<td>' + cellInput(it, 'custodian', 'placeholder="保管人"') + '</td>' +
            '<td>' + cellSelect(it, 'status', STATUSES) + '</td>' +
            '<td class="col-remark">' + cellInput(it, 'remark', 'placeholder="备注"') + '</td>' +
            '<td class="al-act-btns">' + (it._ph ? '' :
                '<button class="btn btn-outline-success btn-sm al-btn-flow" data-id="' + it.id + '">出入库</button> ' +
                '<button class="btn btn-outline-primary btn-sm al-btn-edit" data-id="' + it.id + '">编辑</button>' +
            '') + '</td>' +
        '</tr>';
    }
    /** 默认占位空行：仅展示，首次输入时才创建记录 */
    function placeholderRec() {
        return {
            _ph: 1,
            id: (SJ.Utils.genId ? SJ.Utils.genId('A') : ('al_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7))),
            code: '', name: '', category: CATEGORIES[0], unit: '件', qty: 0, unitPrice: 0,
            location: '', custodian: '', status: '在用', remark: '', flows: [],
            purchaseDate: nowLocalValue()
        };
    }
    /** 给占位空行补编号：按现有最大编号顺延（仅展示，落库时正式分配） */
    function refreshCodes() {
        var list = getData(), map = {}, max = 0;
        list.forEach(function (it) {
            map[it.id] = 1;
            var m = String(it.code || '').match(/(\d+)\s*$/);
            if (m) max = Math.max(max, parseInt(m[1], 10));
        });
        $('#al-tbody tr[data-id]').each(function () {
            var $tr = $(this);
            if (map[$tr.attr('data-id')]) return;
            max += 1;
            $tr.find('.col-code').text('ZJ-' + ('000' + max).slice(-4));
        });
    }
    function refreshView() {
        var all = getData();
        var list = getFilteredList(all);

        // —— 统计卡片：始终基于全部资产 ——
        updateStats(all);

        // —— 表格 ——
        var canPad = !filter.keyword && !filter.category;
        var MIN_ROWS = 10;
        var html = '';
        if (!list.length && !canPad) {
            html = '<tr class="al-empty-row"><td colspan="18">没有符合筛选条件的资产</td></tr>';
        } else {
            var sumQty = 0, sumValue = 0;
            html = list.map(function (it, idx) {
                sumQty += (it.qty || 0);
                sumValue += (it.qty || 0) * (it.unitPrice || 0);
                return rowHtml(it, idx);
            }).join('');
            if (canPad) {
                for (var k = list.length; k < MIN_ROWS; k++) { html += rowHtml(placeholderRec(), k); }
            }
            var sumTxt = '合计 ' + list.length + ' 项' + ' · 金额 ' + fmtMoney(sumValue) + ' 元';
            var $sumInline = $(".al-sum-inline");
            if ($sumInline.length) $sumInline.text(sumTxt);
        }
        $('#al-tbody').html(html);
        refreshCodes();
        syncCheckAll();
        SJ.Utils.emptyActionGuard(!all.length, ['#al-btn-export'], ['#al-btn-clear']);
    }

    // ========== 列表勾选（参考宿舍管理页面） ==========
    function syncCheckAll() {
        var $rows = $('.al-row-check');
        var n = $rows.length, c = $rows.filter(':checked').length;
        $('#al-check-all').prop('checked', n > 0 && c === n).prop('indeterminate', c > 0 && c < n);
        $('#al-bd-cnt').text(c > 0 ? String(c) : '');
    }

    // ========== 新增 / 编辑 ==========
    function fillSelect($sel, options, val, allowEmpty, emptyText) {
        var html = allowEmpty ? '<option value="">' + (emptyText || '请选择') + '</option>' : '';
        html += options.map(function (o) {
            return '<option value="' + o + '"' + (o === val ? ' selected' : '') + '>' + o + '</option>';
        }).join('');
        // 自定义值（导入的非标准类别）也保留
        if (val && options.indexOf(val) < 0) {
            html += '<option value="' + SJ.Utils.escape(val) + '" selected>' + SJ.Utils.escape(val) + '</option>';
        }
        $sel.html(html);
    }

    function openModal(item) {
        editingId = item ? item.id : null;
        $('#al-modal-title').text(item ? '编辑政教处物资' : '新增政教处物资');
        $('#al-btn-modal-del').toggle(!!item);

        $('#al-f-code').val(item ? (item.code || '') : nextCode(getData()));
        $('#al-f-name').val(item ? (item.name || '') : '');
        fillSelect($('#al-f-category'), CATEGORIES, item ? (item.category || '其他') : CATEGORIES[0], false);
        fillSelect($('#al-f-unit'), UNITS, item ? (item.unit || '件') : '件', false);
        $('#al-f-qty').val(item && item.qty ? item.qty : '');
        $('#al-f-price').val(item && item.unitPrice ? item.unitPrice : '');
        fillSelect($('#al-f-status'), STATUSES, item ? (item.status || '在用') : '在用', false);
        $('#al-f-location').val(item ? (item.location || '') : '');
        $('#al-f-custodian').val(item ? (item.custodian || '') : '');
        $('#al-f-remark').val(item ? (item.remark || '') : '');
        $('#al-f-date').val(dateInputVal(item ? (item.purchaseDate || item.createdAt) : null) || nowLocalValue());

        new bootstrap.Modal($('#alAssetModal')[0]).show();
        setTimeout(function () { $('#al-f-name').focus(); }, 300);
    }

    function saveAsset() {
        var name = $.trim($('#al-f-name').val());
        if (!name) { SJ.Utils.alert('请填写资产名称', 'warning'); $('#al-f-name').focus(); return; }
        var code = $.trim($('#al-f-code').val());
        var qty = Math.max(0, parseInt($('#al-f-qty').val(), 10) || 0);
        var price = Math.max(0, parseFloat($('#al-f-price').val()) || 0);
        price = Math.round(price * 100) / 100;

        var list = getData();
        // 编号唯一性校验（留空自动编号 BG-xxxx）
        if (!code) code = nextCode(list);
        var dup = list.some(function (it) { return it.id !== editingId && String(it.code || '') === code; });
        if (dup) { SJ.Utils.alert('资产编号「' + code + '」已被其他资产使用，请更换或留空自动编号', 'warning'); $('#al-f-code').focus(); return; }

        var data = {
            code: code,
            name: name,
            category: $('#al-f-category').val() || '其他',
            unit: $('#al-f-unit').val() || '件',
            qty: qty,
            unitPrice: price,
            location: $.trim($('#al-f-location').val()),
            custodian: $.trim($('#al-f-custodian').val()),
            status: $('#al-f-status').val() || '在用',
            remark: $.trim($('#al-f-remark').val()),
            purchaseDate: $('#al-f-date').val() || '',
            updatedAt: Date.now()
        };

        if (editingId) {
            var idx = list.findIndex(function (x) { return x.id === editingId; });
            if (idx >= 0) list[idx] = $.extend({}, list[idx], data);
        } else {
            data.id = SJ.Utils.genId ? SJ.Utils.genId('A') : ('al_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7));
            data.createdAt = Date.now();
            list.push(data);
        }
        setData(list);
        syncMasterFields(editingId || data.id, data);
        bootstrap.Modal.getInstance($('#alAssetModal')[0]).hide();
        refreshView();
    }

    function deleteAsset(id) {
        var list = getData();
        var it = list.find(function (x) { return x.id === id; });
        if (!it) return;
        var tip = (it.status === '已报废')
            ? '确定删除资产「' + it.name + '」吗？'
            : '确定删除资产「' + it.name + '」吗？（若只是报废，建议改状况为已报废保留记录）';
        SJ.Utils.confirm(tip, function () {
            setData(list.filter(function (x) { return x.id !== id; }));
            refreshView();
        });
    }

    // ========== 导出 / 模板 ==========
    var EXPORT_HEADERS = ['序号', '资产编号', '资产名称', '类别', '单位', '期初', '入库', '出库', '结存',
        '单价(元)', '总价(元)', '存放地点', '保管人', '使用状况', '备注', '登记日期'];

    function assetRow(it, idx, m) {
        var qty = it.qty || 0;
        var price = it.unitPrice || 0;
        return [idx + 1, it.code || '', it.name || '', it.category || '', it.unit || '',
            openQtyOf(it, m), monthInQty(it, m), monthOutQty(it, m), stockInView(it, m), price || '', price ? Math.round(qty * price * 100) / 100 : '',
            it.location || '', it.custodian || '', it.status || '', it.remark || '', it.purchaseDate || '', ];
    }

        function exportExcel() {
        if (!window.XLSX) { SJ.Utils.alert('导出库未加载，请刷新'); return; }
        var X = window.XLSX;
        var term = SJ.Utils.getCurrentTerm() || '';
        var schoolName = (SJ.SCHOOL && SJ.SCHOOL.nameCN) || '';
        var list = getData();
        if (!list.length) { SJ.Utils.alert('暂无数据，无需导出', 'warning'); return; }
        var COLS = EXPORT_HEADERS.length;
        var mode = $('#al-export-mode').val() || 'all';
        var wb = X.utils.book_new();
        var monthCount = 0;

        // 生成一个工作表：sheetLabel 为空=综合表；m 为该月结存时点（null=当前全部）
        function buildSheet(sub, sheetLabel, m) {
            var rows = sub.map(function (it, i) { return assetRow(it, i, m); });
            var sumQty = 0, sumValue = 0;
            sub.forEach(function (it) {
                sumQty += (it.qty || 0);
                sumValue += (it.qty || 0) * (it.unitPrice || 0);
            });
            var sumRowArr = new Array(COLS).fill('');
            sumRowArr[2] = '合计'; sumRowArr[5] = sub.reduce(function (a, x) { return a + openQtyOf(x, m); }, 0); sumRowArr[6] = sub.reduce(function (a, x) { return a + monthInQty(x, m); }, 0); sumRowArr[7] = sub.reduce(function (a, x) { return a + monthOutQty(x, m); }, 0); sumRowArr[10] = Math.round(sumValue * 100) / 100;
            rows.push(sumRowArr);

            var title = ExcelExport.buildExportTitle(term, '政教处物资台账' + (sheetLabel ? '（' + sheetLabel + '）' : ''));
            var aoa = [[title], EXPORT_HEADERS.slice()].concat(rows);
            var sumRowIdx = aoa.length - 1;
            var foot = ExcelExport.appendFooterRows(aoa, COLS, schoolName);
            var ws = X.utils.aoa_to_sheet(aoa);
            ws['!merges'] = [
                { s: { r: 0, c: 0 }, e: { r: 0, c: COLS - 1 } },
                { s: { r: sumRowIdx, c: 0 }, e: { r: sumRowIdx, c: 5 } }
            ].concat(foot.merges);
            ws['!cols'] = ExcelExport.autoColWidths(aoa, 1, sumRowIdx + 1);
            EXPORT_HEADERS.forEach(function (h, ci) {
                if ((h.indexOf('名称') >= 0 || h.indexOf('备注') >= 0) && ws['!cols'][ci] && ws['!cols'][ci].wch < 16) {
                    ws['!cols'][ci].wch = 16;
                }
            });
            ExcelExport.applyStandardSheetStyle(ws, COLS, aoa.length, { sumRow: sumRowIdx, sumLabelEnd: 5 });
            var sheetName = (sheetLabel || '政教处物资台账').replace(/[:\\\/\?\*\[\]]/g, '_').substring(0, 31) || '政教处物资台账';
            X.utils.book_append_sheet(wb, ws, sheetName);
            if (m) monthCount++;
        }

        buildSheet(list, '', null);
        if (mode === 'bymonth') {
            getTermMonths().forEach(function (m) {
                var lim = monthEndMs(m);
                var sub = list.filter(function (it) { return !lim || itemDateMs(it) <= lim; });
                if (sub.length) buildSheet(sub, m + '月', m);
            });
        }
        ExcelExport.saveWorkbook(wb, ExcelExport.makeFileName(term, '政教处物资台账（' + (mode === 'bymonth' ? '综合+分工作表' : '综合') + '）', '导出'));
    }

    function downloadTemplate() {
        if (!window.XLSX) { SJ.Utils.alert('导出库未加载，请刷新'); return; }
        var X = window.XLSX;
        var term = SJ.Utils.getCurrentTerm() || '';
        var COLS = EXPORT_HEADERS.length;

        var aoa = [[ExcelExport.buildExportTitle(term, '政教处物资台账')], EXPORT_HEADERS.slice()];
        for (var ri = 0; ri < 30; ri++) { aoa.push(new Array(COLS).fill('')); }
        var ws = X.utils.aoa_to_sheet(aoa);
        ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: COLS - 1 } }];
        ws['!cols'] = ExcelExport.autoColWidths(aoa, 1);
        EXPORT_HEADERS.forEach(function (h, ci) {
            if ((h.indexOf('名称') >= 0 || h.indexOf('备注') >= 0) && ws['!cols'][ci] && ws['!cols'][ci].wch < 16) {
                ws['!cols'][ci].wch = 16;
            }
        });
        ExcelExport.applyStandardSheetStyle(ws, COLS, aoa.length, { hasFooter: false });

        var wb = X.utils.book_new();
        X.utils.book_append_sheet(wb, ws, '政教处台账导入模板');
        ExcelExport.saveWorkbook(wb, ExcelExport.makeFileName(term, '政教处物资台账导入模板', '模板'));
    }

    // ========== 导入 ==========
    /** 数字单元格容错：null=留空跳过；{error}=无法识别；数字=有效 */
    function parseNum(v, isMoney) {
        if (v === null || v === undefined || v === '') return null;
        if (typeof v === 'number') {
            if (isNaN(v)) return { error: true, text: String(v) };
            return Math.max(0, isMoney ? Math.round(v * 100) / 100 : Math.round(v));
        }
        var t = String(v).trim();
        if (!t) return null;
        var n = parseFloat(t.replace(/[^\d.-]/g, ''));
        if (isNaN(n)) return { error: true, text: t };
        return Math.max(0, isMoney ? Math.round(n * 100) / 100 : Math.round(n));
    }

    /** 日期归一：支持 2026-09-05 / 2026/9/5 / 2026.9.5 / 2026年9月5日 / 20260905 / 2026-09 / 9/5/2026 / 带时间 / 全角 / Excel 序列号；无法识别返回 {error:true} */
    function normDate(v) {
        if (v === undefined || v === null || v === '') return { val: '' };
        if (typeof v === 'number' && v > 20000 && v < 90000) {
            var d0 = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
            return { val: d0.getUTCFullYear() + '-' + ('0' + (d0.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d0.getUTCDate()).slice(-2) };
        }
        var raw = String(v).trim();
        // 全角数字与全角分隔符转半角
        var s = raw.replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 65248); })
                   .replace(/／/g, '/').replace(/．/g, '.').replace(/－/g, '-').replace(/／/g, '/');
        var y, m, d, mm;
        if ((mm = /^(\d{4})(\d{2})(\d{2})$/.exec(s))) {
            // 20260905
            y = +mm[1]; m = +mm[2]; d = +mm[3];
        } else if ((mm = /^(\d{4})\s*[-\/.年]\s*(\d{1,2})\s*[-\/.月]\s*(\d{1,2})/.exec(s))) {
            // 2026-09-05 / 2026/9/5 / 2026.9.5 / 2026年9月5日 / 带时分
            y = +mm[1]; m = +mm[2]; d = +mm[3];
        } else if ((mm = /^(\d{4})\s*[-\/.年]\s*(\d{1,2})\s*月?$/.exec(s))) {
            // 2026-09 / 2026年9月（按当月 1 日）
            y = +mm[1]; m = +mm[2]; d = 1;
        } else if ((mm = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(s))) {
            // 9/5/2026（月/日/年）
            y = +mm[3]; m = +mm[1]; d = +mm[2];
        } else if (/^\d{5}$/.test(s)) {
            // 以文本形式保存的 Excel 日期序列号
            var dn = new Date(Date.UTC(1899, 11, 30) + parseInt(s, 10) * 86400000);
            return { val: dn.getUTCFullYear() + '-' + ('0' + (dn.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + dn.getUTCDate()).slice(-2) };
        }
        if (!y) return { error: true, text: raw };
        if (m < 1 || m > 12 || d < 1 || d > 31) return { error: true, text: raw };
        var chk = new Date(y, m - 1, d);
        if (chk.getFullYear() !== y || chk.getMonth() !== m - 1 || chk.getDate() !== d) return { error: true, text: raw };
        return { val: y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2) };
    }

    $('#alImportFile').on('change', function (e) {
        var file = e.target.files[0];
        if (!file) return;
        var headerMap = {
            '登记日期': 'purchaseDate', '登记时间': 'purchaseDate', '购置日期': 'purchaseDate', '日期': 'purchaseDate',
            '当前库存': 'stockNow', '库存': 'stockNow', '结存': 'stockNow',
            '资产编号': 'code', '编号': 'code',
            '资产名称': 'name', '名称': 'name', '品名': 'name',
            '类别': 'category', '资产类别': 'category', '分类': 'category',
            '规格型号': 'spec', '规格': 'spec', '型号': 'spec',
            '单位': 'unit',
            '期初': 'qty', '数量': 'qty',
            '单价': 'unitPrice', '单价(元)': 'unitPrice', '价格': 'unitPrice', '金额单价': 'unitPrice',
            '购置日期': 'purchaseDate', '购置时间': 'purchaseDate', '购入日期': 'purchaseDate', '日期': 'purchaseDate',
            '资金来源': 'fundSource', '经费来源': 'fundSource',
            '使用部门/存放地点': 'location', '存放地点': 'location', '使用部门': 'location', '地点': 'location',
            '保管人': 'custodian', '责任人': 'custodian', '使用人': 'custodian',
            '使用状况': 'status', '状况': 'status', '状态': 'status',
            '备注': 'remark'
        };
        // 表头容错：空格/全半角括号/冒号差异
        Object.keys(headerMap).forEach(function (k) {
            var norm = k.replace(/\s|\u3000|（|）|\(|\)|：|:/g, '');
            if (!headerMap[norm]) headerMap[norm] = headerMap[k];
        });

        ExcelExport.importExcel(file, function (err, rows) {
            if (err) { SJ.Utils.alert('导入失败：' + err, 'error'); return; }
            if (!rows || rows.length === 0) {
                SJ.Utils.alert('未解析到有效数据，请使用系统模板', 'warning');
                return;
            }
            buildImportPlan(rows);
        }, headerMap);
    });

    function buildImportPlan(rows) {
        var cur = getData();
        var newList = cur.map(function (it) { return $.extend(true, {}, it); });
        var byCode = {}, byName = {};
        newList.forEach(function (it) {
            if (it.code && !byCode[it.code]) byCode[it.code] = it;
            if (it.name && !byName[it.name]) byName[it.name] = it;
        });

        var plan = { rowCnt: rows.length, addCnt: 0, updateCnt: 0, cellCnt: 0, noNameCnt: 0, badCells: [], detail: [], newList: newList };

        rows.forEach(function (row) {
            var name = $.trim(String(row.name || ''));
            var code = $.trim(String(row.code || ''));
            if (name === '合计' || name === '小计') return;

            // 解析数值列
            var f = { has: false, bad: [] };
            function num(key, label, isMoney) {
                var p = parseNum(row[key], isMoney);
                if (p === null) return;
                if (p.error) { f.bad.push((name || code || '未命名行') + ' ' + label + '："' + p.text + '"'); return; }
                f[key] = p; f.has = true;
            }
            num('qty', '数量');
            num('unitPrice', '单价', true);

            // 文本列
            function txt(key) {
                var v = row[key];
                if (v === undefined || v === null) return undefined;
                var t = $.trim(String(v));
                return t === '' ? undefined : t;
            }
            f.code = code || undefined;
            f.name = name || undefined;
            f.spec = txt('spec'); f.unit = txt('unit');
            // 资金来源归一为企办口径（误填政府口径也能自动纠正）
            var fundRaw = txt('fundSource');
            if (fundRaw !== undefined) {
                var LEGACY = { '财政拨款': '公司拨款', '自筹资金': '学校自筹' };
                f.fundSource = LEGACY[fundRaw] || fundRaw;
            }
            f.location = txt('location');
            f.custodian = txt('custodian'); f.remark = txt('remark');
            var catRaw = txt('category');
            if (catRaw !== undefined) f.category = catRaw;
            // 状况：旧值自动归一（完好/正常使用/轻度使用/重度使用 → 在用，有损坏 → 损坏），其余非法值警告并默认在用
            var stRaw = txt('status');
            if (stRaw !== undefined) {
                var ST_ALIAS = { '完好': '在用', '正常使用': '在用', '轻度使用': '在用', '重度使用': '在用', '有损坏': '损坏' };
                if (ST_ALIAS[stRaw]) stRaw = ST_ALIAS[stRaw];
                if (STATUSES.indexOf(stRaw) >= 0) f.status = stRaw;
                else f.bad.push((name || code || '未命名行') + ' 使用状况："' + stRaw + '" 无法识别（默认按「在用」）');
            }
            // 日期
            if (row.purchaseDate !== undefined && row.purchaseDate !== null && $.trim(String(row.purchaseDate)) !== '') {
                var dr = normDate(row.purchaseDate);
                if (dr.error) f.bad.push((name || code || '未命名行') + ' 购置日期："' + dr.text + '" 无法识别（已跳过该格）');
                else { f.purchaseDate = dr.val; f.has = true; }
            }
            [['spec'], ['unit'], ['fundSource'], ['location'], ['custodian'], ['remark'], ['category'], ['code'], ['name']].forEach(function (kv) {
                if (f[kv[0]] !== undefined) f.has = true;
            });
            if (f.bad.length) plan.badCells = plan.badCells.concat(f.bad);

            if (!name) { if (f.has) plan.noNameCnt++; return; }

            // 匹配：编号是唯一键——填了编号只按编号匹配（匹配不到即新增，同名不同编号=不同物品）；无编号才按名称匹配
            var target = code ? (byCode[code] || null) : (byName[name] || null);
            var LABELS = {
                code: '资产编号', name: '资产名称', category: '类别', spec: '规格型号', unit: '单位',
                qty: '数量', unitPrice: '单价', purchaseDate: '购置日期', fundSource: '资金来源',
                location: '使用部门/地点', custodian: '保管人', status: '使用状况', remark: '备注'
            };

            if (target) {
                var changes = [];
                Object.keys(LABELS).forEach(function (k) {
                    if (f[k] === undefined) return;
                    var oldV = (target[k] === undefined || target[k] === null) ? '' : String(target[k]);
                    var newV = String(f[k]);
                    if (oldV !== newV) {
                        changes.push(LABELS[k] + ' ' + (oldV || '空') + '→' + newV);
                        target[k] = f[k];
                    }
                });
                if (changes.length) {
                    target.updatedAt = Date.now();
                    plan.updateCnt++;
                    plan.cellCnt += changes.length;
                    plan.detail.push({ type: '更新', code: target.code || '', name: name, desc: changes.join('；') });
                }
            } else {
                var item = {
                    id: SJ.Utils.genId ? SJ.Utils.genId('A') : ('al_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)),
                    code: f.code || nextCode(newList),
                    name: name,
                    category: f.category || CATEGORIES[1],
                    spec: f.spec || '',
                    unit: f.unit || '件',
                    qty: f.qty || 0,
                    unitPrice: f.unitPrice || 0,
                    purchaseDate: f.purchaseDate || '',
                    fundSource: f.fundSource || '公司拨款',
                    location: f.location || '',
                    custodian: f.custodian || '',
                    status: f.status || '在用',
                    remark: f.remark || '',
                    createdAt: Date.now(),
                    updatedAt: Date.now()
                };
                newList.push(item);
                byName[name] = item;
                if (item.code) byCode[item.code] = item;
                plan.addCnt++;
                var desc = [];
                if (item.code) desc.push('编号 ' + item.code);
                desc.push('类别 ' + item.category);
                if (item.qty) desc.push('数量 ' + item.qty + item.unit);
                if (item.purchaseDate) desc.push('购置 ' + item.purchaseDate);
                if (item.custodian) desc.push('保管人 ' + item.custodian);
                plan.detail.push({ type: '新增', code: item.code, name: name, desc: desc.join('；') });
            }
        });

        // ===== 导入补充：登记日期 + 当前库存校准（数量=登记数，差异补盘盈/盘亏流水） =====
        var impToday = (function () { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); })();
        var mapCode = {}, mapName = {};
        newList.forEach(function (it) {
            if (it.code && !mapCode[it.code]) mapCode[it.code] = it;
            if (it.name && !mapName[it.name]) mapName[it.name] = it;
        });
        var impAdj = 0;
        rows.forEach(function (row) {
            var nm2 = $.trim(String(row.name || ''));
            var cd2 = $.trim(String(row.code || ''));
            if (nm2 === '合计' || nm2 === '小计') return;
            var item2 = (cd2 && mapCode[cd2]) || (nm2 && mapName[nm2]);
            if (!item2) return;
            var dv = normDate(row.purchaseDate);
            if (dv && !dv.error && dv.val) {
                item2.purchaseDate = dv.val;
                item2.createdAt = item2.createdAt || new Date(dv.val.replace(/-/g, '/') + ' 00:00:00').getTime();
            }
            var sp = parseNum(row.stockNow);
            if (sp === null || sp.error) return;
            var diff2 = sp - stockOf(item2);
            if (!Math.abs(diff2)) return;
            item2.flows = Array.isArray(item2.flows) ? item2.flows : [];
            item2.flows.push({
                id: 'imp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
                type: diff2 > 0 ? '盘盈' : '盘亏', dir: diff2 > 0 ? 1 : -1,
                qty: Math.abs(diff2),
                time: item2.purchaseDate || impToday,
                operator: '导入',
                remark: '导入库存校准',
                createdAt: Date.now()
            });
            impAdj++;
        });
        plan.adjCnt = impAdj;
        showImportPreview(plan);
    }

    function showImportPreview(plan) {
        // 严重问题：缺少必填资产名称 / 数值或状态无法识别 → 禁止导入，必须修正文件后重新导入
        var errs = [];
        if (plan.noNameCnt > 0) errs.push('有 ' + plan.noNameCnt + ' 行填了数据但缺少「资产名称」，无法导入（请检查表头是否为「资产名称」）');
        plan.badCells.forEach(function (b) { errs.push(b); });
        plan.errors = errs;
        if (plan.addCnt + plan.updateCnt + (plan.adjCnt || 0) === 0 && errs.length === 0) {
            var msg;
            if (plan.noNameCnt > 0) {
                msg = '没有可导入的数据：' + plan.noNameCnt + ' 行缺少「资产名称」被跳过（请检查表头是否为「资产名称」）';
            } else {
                msg = '没有可导入的变更：文件内容与系统当前数据一致，无新增、无修改';
            }
            SJ.Utils.alert(msg, 'info');
            return;
        }
        importPlan = plan;
        $('#al-imp-summary').html('共解析 <b>' + plan.rowCnt + '</b> 行：' +
            '<b class="num-positive">新增 ' + plan.addCnt + '</b> 项资产，' +
            '<b>更新 ' + plan.updateCnt + '</b> 项资产（共 ' + plan.cellCnt + ' 处修改）——导入前系统共 <b>' + (plan.newList.length - plan.addCnt) + '</b> 项资产');
        $('#al-imp-error').html(errs.length
            ? '<div class="alert alert-danger" style="max-height:130px;overflow:auto;"><b>文件有 ' + errs.length + ' 处问题，已禁止导入，请修正后重新导入：</b><br>' +
              SJ.Utils.escape(errs.slice(0, 50).join('\n')).replace(/\n/g, '<br>') +
              (errs.length > 50 ? '<br>… 共 ' + errs.length + ' 处问题' : '') + '</div>'
            : '');
        $('#al-imp-ok').prop('disabled', errs.length > 0)
            .css({ opacity: errs.length ? 0.5 : 1, cursor: errs.length ? 'not-allowed' : 'pointer' })
            .attr('title', errs.length ? '文件有错误，请先修正后重新导入' : '');
        var warns = [];
        if (plan.adjCnt) warns.push('有 ' + plan.adjCnt + ' 项资产按导入的「当前库存」补记了盘盈/盘亏流水（库存以导入表为准）');
        if (plan.updateCnt > 0) {
            var updNames = plan.detail.filter(function (d) { return d.type === '更新'; })
                .map(function (d) { return d.name + (d.code ? '（' + d.code + '）' : ''); });
            warns.push('以下 ' + plan.updateCnt + ' 项已存在资产将被覆盖更新（明细见下表蓝色「更新」行，已排在最前）：' + updNames.join('、'));
        }
        $('#al-imp-warn').html(warns.length
            ? '<div class="alert alert-warning">' + warns.join('<br>') + '</div>'
            : '');
        // 更新行排在最前，便于核对覆盖内容
        plan.detail.sort(function (a, b) { return (a.type === '更新' ? 0 : 1) - (b.type === '更新' ? 0 : 1); });
        var html = '<table class="data-table table-sm">' +
            '<thead><tr>' +
            '<th>序号</th>' +
            '<th>类型</th>' +
            '<th>编号</th>' +
            '<th>资产名称</th>' +
            '<th>变更内容</th>' +
            '</tr></thead><tbody>';
        plan.detail.forEach(function (d, i) {
            html += '<tr>' +
                '<td>' + (i + 1) + '</td>' +
                '<td class="' + (d.type === '新增' ? 'num-positive' : '') + '">' + d.type + '</td>' +
                '<td>' + SJ.Utils.escape(d.code || '—') + '</td>' +
                '<td>' + SJ.Utils.escape(d.name) + '</td>' +
                '<td>' + SJ.Utils.escape(d.desc) + '</td>' +
                '</tr>';
        });
        html += '</tbody></table>';
        $('#al-imp-detail').html(html);
        new bootstrap.Modal($('#alImportModal')[0]).show();
    }

    // ========== 事件（一次性委托，重渲染不丢失） ==========
    $(document).on('click', '#al-btn-add', function () { openModal(null); });
    $(document).on('click', '.al-btn-edit', function () {
        var id = $(this).data('id');
        var it = getData().find(function (x) { return x.id === id; });
        if (it) openModal(it);
    });
    $(document).on('click', '.al-btn-del', function () {
        deleteAsset($(this).data('id'));
    });
    $(document).on('click', '#al-btn-modal-del', function () {
        if (!editingId) return;
        bootstrap.Modal.getOrCreateInstance(document.getElementById('alAssetModal')).hide();
        deleteAsset(editingId);
    });
    $(document).on('click', '#al-btn-save', saveAsset);

    // ========== 勾选 & 批量删除 / 清除 ==========
    $(document).on('change', '#al-check-all', function () {
        $('.al-row-check').prop('checked', this.checked);
        syncCheckAll();
    });
    $(document).on('change', '.al-row-check', syncCheckAll);
    $(document).on('click', '#al-btn-batch-del', function () {
        var ids = $('.al-row-check:checked').map(function () { return String($(this).data('id')); }).get();
        if (!ids.length) { SJ.Utils.alert('请勾选要删除的资产'); return; }
        var idSet = {};
        ids.forEach(function (id) { idSet[id] = 1; });
        var names = getData().filter(function (it) { return idSet[String(it.id)]; })
            .map(function (it) { return it.name || '未知'; });
        var nameTip = names.length ? '（' + names.slice(0, 8).join('、') + (names.length > 8 ? ' 等' : '') + '）' : '';
        SJ.Utils.confirm('确定删除选中的 ' + ids.length + ' 项资产吗？' + nameTip, function () {
            setData(getData().filter(function (x) { return !idSet[String(x.id)]; }));
            refreshView();
            SJ.Utils.alert('已删除 ' + ids.length + ' 项资产');
        });
    });
    $(document).on('click', '#al-btn-clear', function () {
        if (!getData().length) { SJ.Utils.alert('系统暂无数据，无需清除', 'warning'); return; }
        SJ.Utils.confirm('确认清除全部资产记录吗？\n此操作不可恢复！', function () {
            setData([]);
            refreshView();
            SJ.Utils.alert('已清除全部资产记录', 'success');
        });
    });

    $(document).on('input', '#al-search', function () {
        filter.keyword = $(this).val();
        refreshView();
    });
    $(document).on('change', '#al-filter-category', function () {
        filter.category = $(this).val();
        refreshView();
    });

    $(document).on('click', '#al-btn-export', exportExcel);
    $(document).on('click', '#al-btn-import', function () { $('#alImportFile').val('').click(); });
    $(document).on('click', '#al-btn-template', downloadTemplate);
    $(document).on('click', '#al-imp-ok', function () {
        if (!importPlan) return;
        if (importPlan.errors && importPlan.errors.length) return;  // 兜底：存在严重问题时不写库
        var p = importPlan;
        importPlan = null;
        setData(p.newList);
        var modal = bootstrap.Modal.getInstance($('#alImportModal')[0]);
        if (modal) modal.hide();
        render();
        SJ.Utils.alert('导入完成：新增 ' + p.addCnt + ' 项资产，更新 ' + p.updateCnt + ' 项资产（共 ' + p.cellCnt + ' 处修改）', 'success');
    });

    /** 页面就绪 */
    SJ.onReady(function () {
        if (!SJ.Auth.guard()) return;
        render();
    });

})();
