/**
 * ===================================================================
 * data-package.js  政教处管理系统 ↔ 主系统 数据包
 * ===================================================================
 * 作用：
 *   1) 导出：把本系统全部业务数据打成 sj-dept-package（dept=zjc）JSON，
 *      主系统「系统设置 → 导入政教处数据包」可直接合并，字段与记录一一对应。
 *   2) 导入：读取本系统数据包（换机迁移）或主系统反向导出的政教处数据包，
 *      按业务键对齐 id 后写入，班级/学生/教师引用自动改写，不产生孤儿数据。
 *   3) 预览：导入前逐数据集列出「包内 / 本机 / 新增 / 更新」，确认后再落库。
 *
 * 包格式（v2，兼容 v1）：
 *   { type:'sj-dept-package', version:2, dept:'zjc', source:'政教处管理系统',
 *     exportedAt, term, counts:{datasets,records,...}, data:{ 数据集名: 数据 } }
 *   data 的键：标准数据集用 SJ.KEYS 名（MORAL_RECORDS…），旁路业务键用存储键
 *   （teacher_salary_score_records、sj_moral_ledger_v1…）。
 * ===================================================================
 */
(function (global) {
    'use strict';

    var SJ = global.SJ;
    if (!SJ || !SJ.Store || !SJ.KEYS) return;

    var KEYS = SJ.KEYS;
    var Store = SJ.Store;

    var PKG_TYPE = 'sj-dept-package';
    var PKG_VERSION = 2;
    var DEPT = 'zjc';
    var DEPT_NAME = '政教处';

    /* 不随数据包迁移的键：账号/登录态/外观偏好/当前学期/学校信息/通知/迁移标记 */
    var SKIP_RE = /^(sj_login|sj_auth|sj_accounts|sj_admin|sj_remember|sj_auto_backup|sj_schema|sj_current_term|sj_terms|sj_school_info|sj_office_notice|sj_theme_pref|sj_moral_tab|sj_teacher_moral_tab|sj_sidebar_collapsed|sj_roster_|sj_disk_restored|sj_layout_ensured_|sj_migrate_|sj_ticker_entered|sj_word_head|sj_manual_term_date|sj_legal_org|sj_sl_carry|sj_data_mtime|sj_import_|sj_exam_invig|sj_grading_|sj_fee_|sj_meal_cat|sj_supermarket_ledger_override|sj_exam_types|sj_exam_rooms|sj_positions|sj_resumes|sj_cards|sj_work_cards|sj_scores|sj_payroll|sj_fees|sj_fin_ledger|sj_school_assets|sj_office_assets|sj_canteen_assets|sj_library_books|sj_textbook_books|sj_uniform_items|sj_school_doc|sj_supermarket|sj_meal_fee|sj_meal_fin|sj_schedule_|sj_student_movements|sj_[a-z0-9_]*_migrated|sj_[a-z0-9_]*_inited|sj_[a-z0-9_]*_migrat|sj_[a-z0-9_]*_flag)/i;

    var EXTRA_LABEL = {
        'teacher_salary_score_records': '教职工加减分明细'
    };
    var EXTRA_ICON = {
        'teacher_salary_score_records': 'bi-person-plus'
    };

    /* 数据集顺序：先人/班级/维度（依赖），后业务 */
    var DEP_ORDER = ['GRADES', 'SUBJECTS', 'TEACHERS', 'CLASSES', 'STUDENTS', 'COURSES',
        'TEACHER_EVAL_ITEMS', 'CLASS_EVAL_ITEMS', 'TEACHER_EVAL_ROUNDS', 'DORM_ROOMS'];

    var SPEC = [
        { key: 'GRADES', dep: true, label: '年级', icon: 'bi-diagram-3' },
        { key: 'SUBJECTS', dep: true, label: '学科', icon: 'bi-book' },
        { key: 'TEACHERS', dep: true, label: '教职工', icon: 'bi-person-vcard' },
        { key: 'CLASSES', dep: true, label: '班级', icon: 'bi-people' },
        { key: 'STUDENTS', dep: true, label: '学生', icon: 'bi-person-lines-fill' },
        { key: 'COURSES', dep: true, label: '任课安排', icon: 'bi-journal-bookmark' },
        { key: 'TEACHER_EVAL_ITEMS', dep: true, label: '教师考核维度', icon: 'bi-sliders' },
        { key: 'CLASS_EVAL_ITEMS', dep: true, label: '班级评比维度', icon: 'bi-sliders2' },
        { key: 'TEACHER_EVAL_ROUNDS', dep: true, label: '教师考核轮次', icon: 'bi-calendar3' },
        { key: 'DORM_ROOMS', dep: true, label: '宿舍房间', icon: 'bi-door-closed' },

        { key: 'MORAL_RECORDS', label: '德育量化记录', icon: 'bi-clipboard-check' },
        { key: 'SCORE_RECORDS', label: '加减分明细（学生）', icon: 'bi-plus-slash-minus' },
        { key: 'MORAL_CUSTOM_RULES', label: '加减分细则', icon: 'bi-list-check' },
        { key: 'DISCIPLINE_HANDLINGS', label: '违纪处置（学生）', icon: 'bi-exclamation-triangle' },
        { key: 'TEACHER_DISCIPLINE_HANDLINGS', label: '违纪处置（教职工）', icon: 'bi-person-exclamation' },
        { key: 'MORAL_LEDGER_V1', label: '政教处台账', icon: 'bi-journal-text' },
        { key: 'DORM_BEDS', label: '住宿床位（旧版）', icon: 'bi-grid-3x3-gap' },
        { key: 'DORM_STAY_V1', label: '在住名单', icon: 'bi-door-open' },
        { key: 'DORM_ROOM_CFG_V1', label: '宿舍房间配置', icon: 'bi-gear' },
        { key: 'DORM_MOVEMENTS', label: '住宿异动', icon: 'bi-arrow-left-right' },
        { key: 'WEEKEND_STAY', label: '周末留校', icon: 'bi-house-heart' },
        { key: 'WEEK_DUTY_V1', label: '值周安排', icon: 'bi-calendar-check' },
        { key: 'WEEK_DUTY_SETTINGS_V1', label: '值周规则', icon: 'bi-sliders' },
        { key: 'CLASS_EVAL_RECORDS', label: '班级周评分', icon: 'bi-flag' },
        { key: 'TEACHER_EVAL_RECORDS', label: '教师考核评分', icon: 'bi-clipboard-data' },
        { key: 'TEACHER_ATTENDANCE', label: '教师考勤', icon: 'bi-clock-history' }
    ];

    var SPEC_BY = {};
    SPEC.forEach(function (d) { SPEC_BY[d.key] = d; });

    /* ================= 基础工具 ================= */

    function storeOf(name) { return KEYS[name] || name; }
    function asArr(v) { return Array.isArray(v) ? v : []; }
    function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
    function clone(v) { try { return JSON.parse(JSON.stringify(v)); } catch (e) { return v; } }
    function isEmpty(v) {
        if (v === null || v === undefined) return true;
        if (Array.isArray(v)) return v.length === 0;
        if (isObj(v)) return Object.keys(v).length === 0;
        return false;
    }
    function s(v) { return v === null || v === undefined ? '' : String(v).trim(); }
    function msg(e) { return (e && (e.message || e.msg)) || String(e); }
    function fmtNum(n) { return String(n == null ? 0 : n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
    function fmtTerm(t) {
        t = String(t || '');
        return t.replace(/^(\d{4}-\d{4})第/, '$1学年第');
    }
    function fmtTime(iso) {
        if (!iso) return '—';
        try { return new Date(iso).toLocaleString('zh-CN', { hour12: false }); } catch (e) { return String(iso); }
    }
    function esc(v) {
        return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function isTermMap(v) {
        if (!isObj(v)) return false;
        var ks = Object.keys(v);
        if (!ks.length) return false;
        for (var i = 0; i < ks.length; i++) { if (!/^\d{4}-\d{4}/.test(ks[i])) return false; }
        return true;
    }
    function kindOf(v) {
        if (Array.isArray(v)) return 'array';
        if (isObj(v)) return isTermMap(v) ? 'terms' : 'setting';
        return 'value';
    }
    function sizeOf(v) {
        var k = kindOf(v);
        if (k === 'array') return v.length;
        if (k === 'terms') return Object.keys(v).length;
        return isEmpty(v) ? 0 : 1;
    }
    function countOf(v) {
        if (v === null || v === undefined) return 0;
        if (Array.isArray(v)) return v.length;
        if (isObj(v)) {
            var n = 0;
            Object.keys(v).forEach(function (k) { n += countOf(v[k]); });
            return n;
        }
        return 1;
    }
    function labelOf(k) {
        return (SPEC_BY[k] && SPEC_BY[k].label) || EXTRA_LABEL[k] || k;
    }
    function iconOf(k) {
        return (SPEC_BY[k] && SPEC_BY[k].icon) || EXTRA_ICON[k] || 'bi-database';
    }
    function slotOf(k) {
        return ({ TEACHERS: 'teacher', CLASSES: 'cls', GRADES: 'grade', STUDENTS: 'stu',
            TEACHER_EVAL_ITEMS: 'item', CLASS_EVAL_ITEMS: 'citem',
            TEACHER_EVAL_ROUNDS: 'round', DORM_ROOMS: 'room' })[k] || '';
    }
    function allKeys() {
        if (typeof Store.allKeys === 'function') {
            try { return Store.allKeys() || []; } catch (e) { }
        }
        var a = [];
        try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k) a.push(k); } } catch (e2) { }
        return a;
    }
    function acceptExtra(k) {
        if (!k || SKIP_RE.test(k)) return false;
        if (k === 'teacher_salary_score_records') return true;
        return k.indexOf('sj_') === 0;
    }
    function acceptKey(k) {
        if (!k || SKIP_RE.test(k)) return false;
        if (SPEC_BY[k]) return true;
        if (k === 'teacher_salary_score_records') return true;
        return k.indexOf('sj_') === 0;
    }
    function genId(k) {
        try {
            if (SJ.Utils && typeof SJ.Utils.genId === 'function') return SJ.Utils.genId('IMP');
        } catch (e) { }
        return 'IMP_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    }

    /* ================= 业务键 / id 对齐 ================= */

    function reg(k, from, to, m) {
        var slot = slotOf(k);
        if (!slot || from === null || from === undefined) return;
        m[slot][String(from)] = to;
    }

    function gradeNameMap(data) {
        var map = {};
        asArr(Store.getJSON(storeOf('GRADES'))).forEach(function (g) { if (g) map[String(g.id)] = s(g.name); });
        asArr(data && data.GRADES).forEach(function (g) { if (g) map[String(g.id)] = s(g.name); });
        return map;
    }

    function natKey(k, r, gm) {
        if (!r) return '';
        switch (k) {
            case 'GRADES': return 'G|' + s(r.term) + '|' + s(r.name);
            case 'SUBJECTS': return 'SUB|' + s(r.name);
            case 'TEACHERS': {
                var no = r.teacherNo || r.empNo || '';
                return no ? 'T|no:' + s(no) : 'T|nm:' + s(r.name);
            }
            case 'CLASSES': return 'C|' + s(r.term) + '|' + s(r.name) + '|' + ((gm && gm[String(r.gradeId)]) || s(r.gradeId));
            case 'STUDENTS': {
                var sno = r.studentNo || '';
                return sno ? 'S|no:' + s(sno) : 'S|nm:' + s(r.name) + '|' + s(r.classId);
            }
            case 'COURSES': return 'CS|' + s(r.term) + '|' + s(r.teacherId) + '|' + s(r.classId) + '|' + s(r.subjectId);
            case 'TEACHER_EVAL_ITEMS': return 'TI|' + s(r.category) + '|' + s(r.name);
            case 'CLASS_EVAL_ITEMS': return 'CI|' + s(r.category) + '|' + s(r.name);
            case 'TEACHER_EVAL_ROUNDS': return 'RD|' + s(r.term) + '|' + s(r.name);
            case 'DORM_ROOMS': return 'RM|' + s(r.term) + '|' + s(r.building) + '|' + s(r.roomNo);
            case 'TEACHER_EVAL_RECORDS': return 'TER|' + s(r.term) + '|' + s(r.roundId) + '|' + s(r.teacherId) + '|' + s(r.week);
            case 'CLASS_EVAL_RECORDS': return 'CER|' + s(r.term) + '|' + s(r.roundId) + '|' + s(r.classId);
            case 'TEACHER_ATTENDANCE': return 'TA|' + s(r.term) + '|' + s(r.month) + '|' + s(r.teacherId);
            case 'MORAL_RECORDS': return 'MR|' + s(r.term) + '|' + s(r.month) + '|' + s(r.studentId);
            case 'DORM_STAY_V1': return 'DS|' + s(r.term) + '|' + s(r.studentId) + '|' + s(r.roomNo) + '|' + s(r.bedNo);
            case 'WEEK_DUTY_V1': return 'WD|' + s(r.term) + '|' + s(r.week);
            default: return '';
        }
    }

    function buildIndex(list, k, gm) {
        var idx = {};
        asArr(list).forEach(function (r, i) {
            if (!r) return;
            var nk = natKey(k, r, gm);
            if (nk && idx[nk] === undefined) idx[nk] = i;
        });
        return idx;
    }

    function findLocal(list, k, rec, gm, idx) {
        var nk = natKey(k, rec, gm);
        if (nk && idx[nk] !== undefined) return idx[nk];
        if (rec.id !== null && rec.id !== undefined) {
            for (var i = 0; i < list.length; i++) {
                if (list[i] && String(list[i].id) === String(rec.id)) return i;
            }
        }
        return -1;
    }

    /* 把包内 id 引用改写成当前系统 id */
    function remapRec(k, r, m) {
        if (!r) return;
        var mapT = function (id) { return m.teacher[String(id)] != null ? m.teacher[String(id)] : id; };
        var mapC = function (id) { return m.cls[String(id)] != null ? m.cls[String(id)] : id; };
        var mapG = function (id) { return m.grade[String(id)] != null ? m.grade[String(id)] : id; };
        var mapS = function (id) { return m.stu[String(id)] != null ? m.stu[String(id)] : id; };
        var mapR = function (id) { return m.room[String(id)] != null ? m.room[String(id)] : id; };

        if (r.teacherId != null) r.teacherId = mapT(r.teacherId);
        if (r.evaluator && m.teacher[String(r.evaluator)] != null) r.evaluator = mapT(r.evaluator);
        if (r.headTeacherId) r.headTeacherId = mapT(r.headTeacherId);
        if (Array.isArray(r.headTeacherIds)) r.headTeacherIds = r.headTeacherIds.map(mapT);
        if (Array.isArray(r.dormHeadIds)) r.dormHeadIds = r.dormHeadIds.map(mapT);
        if (r.classId) r.classId = mapC(r.classId);
        if (r.gradeId) r.gradeId = mapG(r.gradeId);
        if (r.studentId) r.studentId = mapS(r.studentId);
        if (r.roomId) r.roomId = mapR(r.roomId);
        if (r.roundId) {
            var rm = (k === 'CLASS_EVAL_RECORDS') ? m.cround : m.round;
            if (rm && rm[String(r.roundId)] != null) r.roundId = rm[String(r.roundId)];
        }
        /* 加减分明细 / 教师明细：ownerId 按 ownerType 改写 */
        if (r.ownerId) {
            if (s(r.ownerType) === 'teacher') r.ownerId = mapT(r.ownerId);
            else if (s(r.ownerType) === 'student' || !r.ownerType) r.ownerId = mapS(r.ownerId);
        }
        if (r.scores && isObj(r.scores)) {
            var im = (k === 'CLASS_EVAL_RECORDS') ? (m.citem || {}) : (m.item || {});
            var ns = {};
            Object.keys(r.scores).forEach(function (id) { ns[im[id] != null ? im[id] : id] = r.scores[id]; });
            r.scores = ns;
        }
        /* 周末留校：records[].studentId */
        if (Array.isArray(r.records)) {
            r.records.forEach(function (x) { if (x && x.studentId) x.studentId = mapS(x.studentId); });
        }
        /* 住宿异动：refund 记录里的 studentId 已在上面处理 */
        return r;
    }

    /* ================= 采集 / 打包 ================= */

    function collect() {
        var data = {}, rows = [];
        SPEC.forEach(function (d) {
            var v = Store.getJSON(storeOf(d.key));
            if (isEmpty(v)) return;
            data[d.key] = v;
            rows.push({ key: d.key, label: d.label, icon: d.icon, dep: !!d.dep, count: sizeOf(v), kind: kindOf(v) });
        });
        var known = {};
        SPEC.forEach(function (d) { known[storeOf(d.key)] = 1; });
        allKeys().forEach(function (k) {
            if (known[k] || !acceptExtra(k)) return;
            var v = Store.getJSON(k);
            if (isEmpty(v)) return;
            data[k] = v;
            rows.push({ key: k, label: EXTRA_LABEL[k] || k, icon: EXTRA_ICON[k] || 'bi-database', dep: false, count: sizeOf(v), kind: kindOf(v) });
        });
        return { data: data, rows: rows };
    }

    function statsOf(data) {
        var n = function (k) { return countOf(data[k]); };
        return {
            students: n('STUDENTS'),
            teachers: n('TEACHERS'),
            classes: n('CLASSES'),
            moral: n('MORAL_RECORDS') + n('SCORE_RECORDS'),
            discipline: n('DISCIPLINE_HANDLINGS') + n('TEACHER_DISCIPLINE_HANDLINGS'),
            dorm: n('DORM_STAY_V1') + n('DORM_ROOMS'),
            weekduty: n('WEEK_DUTY_V1'),
            ledger: n('MORAL_LEDGER_V1'),
            eval: n('TEACHER_EVAL_RECORDS') + n('CLASS_EVAL_RECORDS')
        };
    }

    function buildPackage() {
        var c = collect();
        var total = 0;
        c.rows.forEach(function (r) { total += r.count; });
        return {
            type: PKG_TYPE,
            version: PKG_VERSION,
            dept: DEPT,
            app: '政教处管理系统',
            source: '政教处管理系统',
            exportedAt: new Date().toISOString(),
            term: (SJ.Utils && SJ.Utils.getCurrentTerm) ? SJ.Utils.getCurrentTerm() : '',
            counts: { datasets: c.rows.length, records: total, stats: statsOf(c.data) },
            data: c.data
        };
    }

    function pkgData(pkg) {
        if (!pkg) return {};
        if (isObj(pkg.data)) return pkg.data;
        /* 兼容裸数据集导出 */
        var out = {};
        Object.keys(pkg).forEach(function (k) {
            if (['type', 'version', 'source', 'exportedAt', 'term', 'counts', 'dept', 'app'].indexOf(k) >= 0) return;
            out[k] = pkg[k];
        });
        return out;
    }

    function pkgDept(pkg) {
        if (!pkg) return '';
        if (pkg.dept) return String(pkg.dept);
        var src = String(pkg.source || '');
        if (src.indexOf('政教') >= 0) return 'zjc';
        var dn = { '办公室': 'office', '教务处': 'jwc', '财务处': 'cwc', '总务处': 'zwc', '校超市': 'cs', '实时教学': 'sj' };
        for (var k in dn) { if (src.indexOf(k) >= 0) return dn[k]; }
        return '';
    }

    /* ================= 导入预览 ================= */

    function analyze(pkg) {
        var data = pkgData(pkg);
        var gm = gradeNameMap(data);
        var rows = [], total = 0, recognized = 0;
        var keys = [];
        SPEC.forEach(function (d) { if (data[d.key] !== undefined && !isEmpty(data[d.key])) keys.push(d.key); });
        Object.keys(data).forEach(function (k) {
            if (keys.indexOf(k) >= 0) return;
            if (!acceptKey(k) || isEmpty(data[k])) return;
            keys.push(k);
        });
        keys.forEach(function (k) {
            var v = data[k];
            var spec = SPEC_BY[k];
            var local = Store.getJSON(storeOf(k));
            var row = {
                key: k, label: labelOf(k), icon: iconOf(k), dep: !!(spec && spec.dep),
                inCount: sizeOf(v), localCount: sizeOf(local), add: 0, upd: 0,
                hasLocal: !isEmpty(local), kind: kindOf(v)
            };
            if (Array.isArray(v)) {
                var idx = buildIndex(asArr(local), k, gm);
                v.forEach(function (r) {
                    if (!r) return;
                    if (findLocal(asArr(local), k, r, gm, idx) >= 0) row.upd++;
                    else row.add++;
                });
            } else if (isObj(v)) {
                var terms = Object.keys(v);
                row.terms = terms.length;
                row.termNames = terms.slice(0, 3).join('、') + (terms.length > 3 ? ' 等' : '');
                row.upd = row.inCount;
            }
            total += row.inCount;
            recognized++;
            rows.push(row);
        });
        return {
            rows: rows, total: total, recognized: recognized,
            dept: pkgDept(pkg),
            source: pkg.source || pkg.app || '未知来源',
            exportedAt: pkg.exportedAt || '',
            term: pkg.term || '',
            version: pkg.version || 1
        };
    }

    /* ================= 导入落库 ================= */

    function fillEmpty(dst, src) {
        var changed = false;
        Object.keys(src).forEach(function (f) {
            if (f === 'id') return;
            var cur = dst[f];
            if (cur === undefined || cur === null || cur === '') { dst[f] = src[f]; changed = true; }
        });
        return changed;
    }

    function mergeById(local, incoming) {
        var cur = asArr(local).slice(0), idx = {};
        cur.forEach(function (r, i) { if (r && r.id != null) idx[String(r.id)] = i; });
        incoming.forEach(function (r) {
            if (!r) return;
            var i = r.id != null && idx[String(r.id)] !== undefined ? idx[String(r.id)] : -1;
            if (i >= 0) cur[i] = r;
            else { cur.push(r); if (r.id != null) idx[String(r.id)] = cur.length - 1; }
        });
        return cur;
    }

    function mergeObject(base, incoming) {
        var out = clone(base) || {};
        Object.keys(incoming).forEach(function (t) {
            var a = out[t], b = incoming[t];
            if (Array.isArray(a) && Array.isArray(b)) out[t] = mergeById(a, b);
            else if (isObj(a) && isObj(b)) out[t] = mergeObject(a, b);
            else out[t] = b;
        });
        return out;
    }

    function applyPackage(pkg, mode) {
        var data = pkgData(pkg);
        var overwrite = mode === 'overwrite';
        var res = { added: 0, updated: 0, same: 0, keys: 0, failed: [], dangling: 0 };
        var map = { teacher: {}, cls: {}, grade: {}, stu: {}, item: {}, citem: {}, round: {}, room: {} };
        var gm = gradeNameMap(data);

        /* 1) 依赖数据：只补空字段，永远不覆盖本机已有内容 */
        DEP_ORDER.forEach(function (k) {
            var inc = data[k];
            if (!Array.isArray(inc) || !inc.length) return;
            try {
                var store = storeOf(k);
                var local = Store.getJSON(store);
                var cur = asArr(local);
                var idx = buildIndex(cur, k, gm);
                inc.forEach(function (r) {
                    if (!r) return;
                    remapRec(k, r, map);
                    var i = findLocal(cur, k, r, gm, idx);
                    if (i >= 0) {
                        reg(k, r.id, cur[i].id, map);
                        if (fillEmpty(cur[i], r)) res.updated++; else res.same++;
                    } else {
                        var nr = clone(r);
                        if (nr.id === null || nr.id === undefined) nr.id = genId(k);
                        cur.push(nr);
                        reg(k, r.id, nr.id, map);
                        var nk = natKey(k, nr, gm);
                        if (nk) idx[nk] = cur.length - 1;
                        res.added++;
                    }
                });
                Store.setJSON(store, cur);
                res.keys++;
            } catch (e) { res.failed.push(labelOf(k) + '（' + msg(e) + '）'); }
        });

        /* 2) 业务数据 */
        Object.keys(data).forEach(function (k) {
            if (DEP_ORDER.indexOf(k) >= 0) return;
            if (!acceptKey(k)) return;
            var inc = data[k];
            if (isEmpty(inc)) return;
            try {
                var store = storeOf(k);
                if (Array.isArray(inc)) {
                    var list = overwrite ? [] : asArr(Store.getJSON(store));
                    var idx2 = buildIndex(list, k, gm);
                    inc.forEach(function (r) {
                        if (!r) return;
                        remapRec(k, r, map);
                        var i = overwrite ? -1 : findLocal(list, k, r, gm, idx2);
                        if (i >= 0) {
                            r.id = list[i].id;
                            if (JSON.stringify(list[i]) === JSON.stringify(r)) res.same++;
                            else { list[i] = r; res.updated++; }
                        } else {
                            var nr = clone(r);
                            if (nr.id === null || nr.id === undefined) nr.id = genId(k);
                            list.push(nr);
                            var nk = natKey(k, nr, gm);
                            if (nk) idx2[nk] = list.length - 1;
                            res.added++;
                        }
                    });
                    Store.setJSON(store, list);
                } else if (isObj(inc)) {
                    /* 学期嵌套表（台账等）：逐学期按 id 合并；覆盖模式整键替换 */
                    Object.keys(inc).forEach(function (t) {
                        var arr = inc[t];
                        if (Array.isArray(arr)) arr.forEach(function (r) { if (r) remapRec(k, r, map); });
                    });
                    var localObj = Store.getJSON(store);
                    var out = overwrite ? clone(inc) : mergeObject(isObj(localObj) ? localObj : {}, inc);
                    if (!overwrite && JSON.stringify(out) === JSON.stringify(localObj)) res.same += countOf(inc);
                    else res.updated += countOf(inc);
                    Store.setJSON(store, out);
                } else {
                    Store.setJSON(store, inc);
                    res.updated++;
                }
                res.keys++;
            } catch (e2) { res.failed.push(labelOf(k) + '（' + msg(e2) + '）'); }
        });

        /* 3) 德育记录日期形态规范化（兼容字符串/空串/数组三种历史形态） */
        try { normalizeMoralDates(); } catch (e3) { }

        /* 4) 引用完整性检查：找不到对应学生/教师的记录数 */
        try {
            var stuIds = {}, teaIds = {};
            asArr(Store.getJSON(storeOf('STUDENTS'))).forEach(function (x) { if (x && x.id != null) stuIds[String(x.id)] = 1; });
            asArr(Store.getJSON(storeOf('TEACHERS'))).forEach(function (x) { if (x && x.id != null) teaIds[String(x.id)] = 1; });
            ['MORAL_RECORDS', 'DISCIPLINE_HANDLINGS', 'SCORE_RECORDS', 'DORM_STAY_V1', 'WEEKEND_STAY'].forEach(function (k) {
                var v = Store.getJSON(storeOf(k));
                if (Array.isArray(v)) {
                    v.forEach(function (r) {
                        if (!r) return;
                        if (r.studentId && !stuIds[String(r.studentId)]) res.dangling++;
                        if (Array.isArray(r.records)) r.records.forEach(function (x) { if (x && x.studentId && !stuIds[String(x.studentId)]) res.dangling++; });
                    });
                }
            });
            ['TEACHER_EVAL_RECORDS', 'TEACHER_ATTENDANCE', 'teacher_salary_score_records'].forEach(function (k) {
                var v = Store.getJSON(storeOf(k));
                if (Array.isArray(v)) v.forEach(function (r) { if (r && r.teacherId && !teaIds[String(r.teacherId)]) res.dangling++; });
            });
        } catch (e4) { }

        return res;
    }

    function normalizeMoralDates() {
        var recs = asArr(Store.getJSON(storeOf('MORAL_RECORDS')));
        if (!recs.length) return;
        var dh = {};
        asArr(Store.getJSON(storeOf('DISCIPLINE_HANDLINGS'))).forEach(function (h) {
            if (!h || !h.studentId || !h.violationDate) return;
            var mo = parseInt(String(h.violationDate).slice(5, 7), 10) || 0;
            var dk = String(h.studentId) + '|' + mo;
            if (!dh[dk] || String(h.violationDate) > dh[dk]) dh[dk] = String(h.violationDate);
        });
        var changed = false;
        recs.forEach(function (r) {
            if (!r) return;
            var fb = dh[String(r.studentId) + '|' + (parseInt(r.month, 10) || 0)] || '';
            ['deductions', 'additions'].forEach(function (f) {
                (r[f] || []).forEach(function (it) {
                    if (!it) return;
                    var ds = it.dates;
                    if (typeof ds === 'string') ds = ds ? [ds] : [];
                    if (!Array.isArray(ds)) ds = [];
                    ds = ds.filter(function (x) { return !!x; });
                    var n = parseInt(it.count, 10) || 1;
                    if (fb) { while (ds.length < n) ds.push(fb); }
                    var wasArray = Array.isArray(it.dates);
                    if (!wasArray || JSON.stringify(ds) !== JSON.stringify(it.dates)) { it.dates = ds; changed = true; }
                });
            });
        });
        if (changed) Store.setJSON(storeOf('MORAL_RECORDS'), recs);
    }

    /* ================= 保存文件 ================= */

    function fileName(prefix) {
        var d = new Date();
        var stamp = d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2);
        return '政教处管理系统_' + prefix + '_' + stamp + '.json';
    }

    function saveText(text, name, cb) {
        var B = global.NativeBridge;
        if (B && typeof B.saveFile === 'function') {
            try {
                var buf = new TextEncoder().encode(text);
                B.saveFile(name, buf.buffer).then(function (ok) {
                    cb(ok ? { ok: true, name: name } : { ok: false, canceled: true });
                }).catch(function (e) { cb({ ok: false, msg: msg(e) }); });
                return;
            } catch (e) { /* 落到浏览器下载 */ }
        }
        try {
            var blob = new Blob([text], { type: 'application/json' });
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = name;
            document.body.appendChild(a); a.click();
            setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
            cb({ ok: true, name: name });
        } catch (e2) { cb({ ok: false, msg: msg(e2) }); }
    }

    /* ================= 界面 ================= */

    var CSS_ID = 'dpCss';

    function ensureCss() {
        if (document.getElementById(CSS_ID)) return;
        var css = [
            '#acctMask .acct-box{background:var(--ds-bg-elev-2,#f7f8fa);color:var(--ds-text,#1f1f1f);}',
            '#acctMask .acct-group{background:var(--ds-bg-elev-1,#fff);border-color:var(--ds-line,#eef0f3);}',
            '#acctMask .acct-item{background:var(--ds-bg-elev-1,#fff);border-bottom-color:var(--ds-line,#f2f3f5);}',
            '#acctMask .acct-item:hover{background:var(--ds-bg-hover,#f8fafc);}',
            '#acctMask .acct-item-name{color:var(--ds-text,#1f1f1f);}',
            '#acctMask .acct-item-desc,#acctMask .acct-group-title{color:var(--ds-text-3,#8c8c8c);}',
            '#acctMask .acct-item-ico{background:color-mix(in srgb,var(--ds-accent,#1677ff) 12%,transparent);color:var(--ds-accent-text,#1677ff);}',
            '#acctMask .acct-subheader h4{color:var(--ds-text,#1f1f1f);}',
            '#acctMask .acct-input{background:var(--ds-bg-elev-1,#fff);border-color:var(--ds-line-2,#d9d9d9);color:var(--ds-text,#1f1f1f);}',
            '#acctMask .acct-back{color:var(--ds-text-2,#595959);}',
            '#acctMask .acct-back:hover{background:var(--ds-bg-hover,#ececf0);}',
            '#acctMask .acct-toast{background:var(--ds-bg-elev-1,#fff);color:var(--ds-text,#1f1f1f);}',

            '.dp{padding-bottom:6px;}',
            '.dp-sub{display:flex;align-items:center;gap:6px;padding:12px 0 4px;}',
            '.dp-sub h4{margin:0;font-size:15px;font-weight:600;color:var(--ds-text,#1f1f1f);}',
            '.dp-hero{display:flex;align-items:center;gap:12px;margin-top:12px;padding:14px;border-radius:12px;',
            '  background:linear-gradient(135deg,color-mix(in srgb,var(--ds-accent,#1e3c72) 16%,transparent),transparent);',
            '  border:1px solid var(--ds-line,#e8ecf2);}',
            '.dp-hero i{width:42px;height:42px;display:grid;place-items:center;border-radius:12px;font-size:20px;',
            '  background:var(--ds-bg-elev-1,#fff);color:var(--ds-accent-text,#2f6fbb);}',
            '.dp-hero b{display:block;font-size:14px;color:var(--ds-text,#1f1f1f);}',
            '.dp-hero span{display:block;margin-top:3px;font-size:12px;color:var(--ds-text-3,#8c8c8c);}',
            '.dp-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px;}',
            '.dp-kpi{padding:10px;border-radius:10px;background:var(--ds-bg-elev-1,#fff);border:1px solid var(--ds-line,#eef0f3);text-align:center;}',
            '.dp-kpi b{display:block;font-size:17px;line-height:1.2;color:var(--ds-text,#1f1f1f);}',
            '.dp-kpi span{display:block;margin-top:2px;font-size:11px;color:var(--ds-text-3,#8c8c8c);}',
            '.dp-title{margin:16px 8px 6px;font-size:12px;font-weight:600;color:var(--ds-text-3,#8c8c8c);letter-spacing:.4px;}',
            '.dp-list{max-height:232px;overflow:auto;border:1px solid var(--ds-line,#eef0f3);border-radius:10px;background:var(--ds-bg-elev-1,#fff);}',
            '.dp-row{display:flex;align-items:center;gap:10px;padding:9px 12px;border-bottom:1px solid var(--ds-divider,#f4f5f7);font-size:13px;}',
            '.dp-row:last-child{border-bottom:0;}',
            '.dp-row i{color:var(--ds-accent-text,#2f6fbb);font-size:14px;width:16px;text-align:center;}',
            '.dp-row .dp-name{flex:1;min-width:0;color:var(--ds-text,#1f1f1f);}',
            '.dp-row .dp-count{color:var(--ds-text-3,#8c8c8c);font-size:12px;white-space:nowrap;}',
            '.dp-row .dp-delta{font-size:11px;white-space:nowrap;}',
            '.dp-up{color:var(--ds-ok,#52c41a);}',
            '.dp-add{color:var(--ds-accent-text,#1677ff);}',
            '.dp-note{margin-top:10px;padding:10px 12px;border-radius:8px;font-size:12px;line-height:1.7;',
            '  background:var(--ds-bg-sunken,#f5f7fa);color:var(--ds-text-2,#595959);border:1px solid var(--ds-line,#eef0f3);}',
            '.dp-warn{margin-top:10px;padding:10px 12px;border-radius:8px;font-size:12px;line-height:1.7;',
            '  background:color-mix(in srgb,var(--ds-warn,#faad14) 12%,transparent);color:var(--ds-text,#7a5200);}',
            '.dp-actions{display:flex;gap:10px;margin-top:14px;}',
            '.dp-btn{flex:1;height:40px;border-radius:8px;border:1px solid transparent;font-size:14px;font-weight:500;cursor:pointer;font-family:inherit;}',
            '.dp-btn.primary{background:var(--ds-accent,#1677ff);color:var(--ds-accent-ink,#fff);}',
            '.dp-btn.primary:hover{filter:brightness(1.06);}',
            '.dp-btn.primary:disabled{opacity:.55;cursor:not-allowed;}',
            '.dp-btn.ghost{background:var(--ds-bg-elev-3,#eef0f3);color:var(--ds-text-2,#595959);}',
            '.dp-msg{margin-top:10px;font-size:12px;line-height:1.6;display:none;}',
            '.dp-msg.show{display:block;}',
            '.dp-msg.ok{color:var(--ds-ok,#3f9c35);}',
            '.dp-msg.err{color:var(--ds-danger,#ff4d4f);}',
            '.dp-drop{display:flex;flex-direction:column;align-items:center;gap:6px;margin-top:14px;padding:26px 16px;',
            '  border:1px dashed var(--ds-line-2,#cfd8e3);border-radius:12px;background:var(--ds-bg-elev-1,#fff);cursor:pointer;text-align:center;}',
            '.dp-drop:hover{border-color:var(--ds-accent,#1677ff);}',
            '.dp-drop i{font-size:26px;color:var(--ds-accent-text,#1677ff);}',
            '.dp-drop b{font-size:14px;color:var(--ds-text,#1f1f1f);}',
            '.dp-drop span{font-size:12px;color:var(--ds-text-3,#8c8c8c);line-height:1.6;}',
            '.dp-file{display:flex;align-items:center;gap:10px;margin-top:12px;padding:12px;border-radius:10px;',
            '  background:var(--ds-bg-elev-1,#fff);border:1px solid var(--ds-line,#eef0f3);}',
            '.dp-file i{font-size:20px;color:var(--ds-accent-text,#1677ff);}',
            '.dp-file b{display:block;font-size:13px;color:var(--ds-text,#1f1f1f);word-break:break-all;}',
            '.dp-file span{display:block;margin-top:2px;font-size:11px;color:var(--ds-text-3,#8c8c8c);}',
            '.dp-modes{display:flex;gap:8px;margin-top:10px;}',
            '.dp-mode{flex:1;display:flex;gap:8px;align-items:flex-start;padding:10px;border-radius:9px;cursor:pointer;',
            '  border:1px solid var(--ds-line,#e8ecf2);background:var(--ds-bg-elev-1,#fff);}',
            '.dp-mode input{margin-top:2px;}',
            '.dp-mode b{display:block;font-size:12px;color:var(--ds-text,#1f1f1f);}',
            '.dp-mode span{display:block;margin-top:2px;font-size:10px;line-height:1.5;color:var(--ds-text-3,#8c8c8c);}',
            '.dp-result{text-align:center;padding:18px 8px 4px;}',
            '.dp-result i{font-size:36px;color:var(--ds-ok,#3f9c35);}',
            '.dp-result h5{margin:8px 0 4px;font-size:16px;color:var(--ds-text,#1f1f1f);}',
            '.dp-result p{margin:0;font-size:12px;color:var(--ds-text-3,#8c8c8c);line-height:1.8;}'
        ].join('');
        var st = document.createElement('style');
        st.id = CSS_ID;
        st.textContent = css;
        document.head.appendChild(st);
    }

    function heroHtml(title, sub, icon) {
        return '<div class="dp-hero"><i class="bi ' + icon + '"></i><div><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></div></div>';
    }

    function backHtml(title) {
        return '<div class="dp-sub"><button type="button" class="acct-back" data-dp="back" aria-label="返回"><i class="bi bi-chevron-left"></i></button><h4>' + esc(title) + '</h4></div>';
    }

    /* ---- 导出面板 ---- */
    function renderExport(host) {
        ensureCss();
        var c = collect();
        var total = 0;
        c.rows.forEach(function (r) { total += r.count; });
        var term = (SJ.Utils && SJ.Utils.getCurrentTerm) ? SJ.Utils.getCurrentTerm() : '';
        var deps = c.rows.filter(function (r) { return r.dep; });
        var biz = c.rows.filter(function (r) { return !r.dep; });

        function rowsHtml(list) {
            return list.map(function (r) {
                var unit = r.kind === 'terms' ? ' 个学期' : (r.kind === 'setting' ? ' 份' : ' 条');
                return '<div class="dp-row"><i class="bi ' + r.icon + '"></i>' +
                    '<span class="dp-name">' + esc(r.label) + '</span>' +
                    '<span class="dp-count">' + fmtNum(r.count) + unit + '</span></div>';
            }).join('');
        }

        host.innerHTML = backHtml('导出数据包') +
            heroHtml('政教处数据包 · .json', '当前学期：' + (fmtTerm(term) || '未设置'), 'bi-box-seam') +
            '<div class="dp-kpis">' +
              '<div class="dp-kpi"><b>' + fmtNum(c.rows.length) + '</b><span>数据集</span></div>' +
              '<div class="dp-kpi"><b>' + fmtNum(total) + '</b><span>记录</span></div>' +
              '<div class="dp-kpi"><b>' + fmtNum(statsOf(c.data).students) + '</b><span>学生</span></div>' +
            '</div>' +
            (biz.length ? '<div class="dp-title">政教处业务数据</div><div class="dp-list" style="max-height:205px;">' + rowsHtml(biz) + '</div>' : '') +
            (deps.length ? '<div class="dp-title">基础数据（用于对齐班级 / 学生 / 教师）</div><div class="dp-list" style="max-height:164px;">' + rowsHtml(deps) + '</div>' : '') +
            (c.rows.length ? '' : '<div class="dp-note">当前系统还没有可导出的数据，请先录入后再导出。</div>') +
            '<div class="dp-note">导出后在主系统「系统设置 → 独立系统数据导入 → 导入政教处数据包」选择该文件，即可把数据合并进主系统；账号与登录状态不会写入数据包。</div>' +
            '<div class="dp-actions">' +
              '<button type="button" class="dp-btn ghost" data-dp="back">返回</button>' +
              '<button type="button" class="dp-btn primary" data-dp="doExport"' + (c.rows.length ? '' : ' disabled') + '>导出数据包</button>' +
            '</div>' +
            '<div class="dp-msg" id="dpExpMsg"></div>';

        var msgEl = host.querySelector('#dpExpMsg');
        var btn = host.querySelector('[data-dp="doExport"]');
        function say(text, type) {
            msgEl.className = 'dp-msg show ' + (type || '');
            msgEl.textContent = text;
        }
        if (btn) btn.addEventListener('click', function () {
            var pkg = buildPackage();
            if (!pkg.counts.datasets) { say('没有可导出的数据。', 'err'); return; }
            btn.disabled = true;
            var old = btn.textContent;
            btn.textContent = '正在导出…';
            var name = fileName('数据包');
            saveText(JSON.stringify(pkg, null, 2), name, function (r) {
                btn.disabled = false;
                btn.textContent = old;
                if (r.ok) {
                    say('已导出：' + r.name + '（' + pkg.counts.datasets + ' 个数据集 / ' + pkg.counts.records + ' 条记录）', 'ok');
                } else if (r.canceled) {
                    say('已取消导出。', '');
                } else {
                    say('导出失败：' + (r.msg || '未知错误'), 'err');
                }
            });
        });
    }

    /* ---- 导入面板 ---- */
    function renderImport(host) {
        ensureCss();
        host.innerHTML = backHtml('导入数据包') +
            heroHtml('从数据包恢复 / 迁移', '支持本系统导出的数据包，也支持主系统反向导出的政教处数据包', 'bi-box-arrow-in-down') +
            '<label class="dp-drop" id="dpDrop">' +
              '<i class="bi bi-cloud-arrow-up"></i>' +
              '<b>选择数据包文件</b>' +
              '<span>仅支持 .json；文件只在本机读取，不会上传</span>' +
              '<input type="file" accept=".json,application/json" id="dpFile" hidden>' +
            '</label>' +
            '<div class="dp-note">导入只影响本系统数据，不会修改主系统；账号、密码与登录状态不会被数据包覆盖。</div>' +
            '<div class="dp-msg" id="dpImpMsg"></div>';

        var input = host.querySelector('#dpFile');
        var msgEl = host.querySelector('#dpImpMsg');
        function say(text, type) {
            msgEl.className = 'dp-msg show ' + (type || '');
            msgEl.textContent = text;
        }
        if (input) input.addEventListener('change', function () {
            var f = input.files && input.files[0];
            if (!f) return;
            var fr = new FileReader();
            fr.onload = function (e) {
                var pkg;
                try { pkg = JSON.parse(e.target.result); }
                catch (err) { say('文件不是有效的数据包（JSON 解析失败）。', 'err'); return; }
                var info = analyze(pkg);
                if (!info.recognized) {
                    say('这个文件里没有政教处可识别的数据集，请确认选择的是「政教处数据包」。', 'err');
                    return;
                }
                renderPreview(host, pkg, info, f.name);
            };
            fr.onerror = function () { say('文件读取失败，请重试。', 'err'); };
            fr.readAsText(f);
        });
    }

    function renderPreview(host, pkg, info, fileName) {
        var deptWarn = '';
        if (info.dept && info.dept !== DEPT) {
            var dn = { office: '办公室', jwc: '教务处', cwc: '财务处', zwc: '总务处', cs: '校超市', sj: '实时教学运行' };
            deptWarn = '<div class="dp-warn">该数据包来源是「' + esc(dn[info.dept] || info.dept) + '」，不是政教处数据包。' +
                '导入后只会写入其中的共享数据（学生 / 教师 / 班级等），请确认是否继续。</div>';
        }
        var rows = info.rows.map(function (r) {
            var delta;
            if (r.kind === 'terms') delta = '<span class="dp-delta dp-up">' + r.terms + ' 个学期</span>';
            else if (r.kind === 'setting') delta = '<span class="dp-delta dp-up">整份配置</span>';
            else delta = '<span class="dp-delta"><span class="dp-add">新增 ' + fmtNum(r.add) + '</span> · <span class="dp-up">' + (r.dep ? '对齐 ' : '更新 ') + fmtNum(r.upd) + '</span></span>';
            return '<div class="dp-row"><i class="bi ' + r.icon + '"></i>' +
                '<span class="dp-name">' + esc(r.label) + '</span>' +
                '<span class="dp-count">包 ' + fmtNum(r.inCount) + ' / 本机 ' + fmtNum(r.localCount) + '</span>' +
                delta + '</div>';
        }).join('');

        host.innerHTML = backHtml('确认导入') +
            '<div class="dp-file"><i class="bi bi-file-earmark-code"></i><div><b>' + esc(fileName) + '</b>' +
              '<span>来源：' + esc(info.source) + '　·　导出时间：' + esc(fmtTime(info.exportedAt)) + '　·　版本 v' + esc(info.version) + '</span>' +
              '<span>数据包学期：' + esc(fmtTerm(info.term) || '未标注') + '　·　数据集：' + info.recognized + ' 个　·　记录：' + fmtNum(info.total) + ' 条</span>' +
            '</div></div>' +
            deptWarn +
            '<div class="dp-title">导入内容预览</div>' +
            '<div class="dp-list">' + rows + '</div>' +
            '<div class="dp-modes">' +
              '<label class="dp-mode"><input type="radio" name="dpMode" value="merge" checked><span><b>合并导入（推荐）</b><span>按学期 / 编号 / 姓名对齐，同一条记录用包内内容更新，本机多出的记录保留</span></span></label>' +
              '<label class="dp-mode"><input type="radio" name="dpMode" value="overwrite"><span><b>覆盖导入</b><span>整表替换为包内内容，适合换电脑迁移或从备份恢复</span></span></label>' +
            '</div>' +
            '<div class="dp-note">基础数据（年级 / 班级 / 学生 / 教师）只补齐本机缺少的字段，不会覆盖本机已有档案；' +
              '导入完成后班级、学生、教师的引用会自动对齐，不会出现「找不到学生」的空白行。</div>' +
            '<div class="dp-actions">' +
              '<button type="button" class="dp-btn ghost" data-dp="reselect">重新选择</button>' +
              '<button type="button" class="dp-btn primary" data-dp="doImport">开始导入</button>' +
            '</div>' +
            '<div class="dp-msg" id="dpImpMsg2"></div>';

        var msgEl = host.querySelector('#dpImpMsg2');
        function say(text, type) {
            msgEl.className = 'dp-msg show ' + (type || '');
            msgEl.textContent = text;
        }
        host.querySelector('[data-dp="reselect"]').addEventListener('click', function () { renderImport(host); });
        host.querySelector('[data-dp="doImport"]').addEventListener('click', function () {
            var modeEl = host.querySelector('input[name="dpMode"]:checked');
            var mode = modeEl ? modeEl.value : 'merge';
            if (mode === 'overwrite') {
                var ok = window.confirm('覆盖导入会把对应数据集整表替换为包内内容，本机多出的记录将被删除。\n\n确定继续吗？');
                if (!ok) return;
            }
            var btn = host.querySelector('[data-dp="doImport"]');
            btn.disabled = true;
            btn.textContent = '正在导入…';
            say('正在写入，请稍候…', '');
            setTimeout(function () {
                var res;
                try { res = applyPackage(pkg, mode); }
                catch (e) { res = { added: 0, updated: 0, keys: 0, failed: [msg(e)], dangling: 0 }; }
                renderResult(host, res, info);
            }, 30);
        });
    }

    function renderResult(host, res, info) {
        var lines = [];
        lines.push('新增 ' + fmtNum(res.added) + ' 条，更新 ' + fmtNum(res.updated) + ' 条' +
            (res.same ? '，未变化 ' + fmtNum(res.same) + ' 条' : '') + '，写入 ' + res.keys + ' 个数据集');
        if (res.dangling) lines.push('⚠ 有 ' + res.dangling + ' 条记录未匹配到本机学生 / 教师，请先导入名册');
        if (res.failed && res.failed.length) lines.push('⚠ 未写入：' + res.failed.join('；'));
        host.innerHTML = backHtml('导入结果') +
            '<div class="dp-result"><i class="bi bi-check-circle-fill"></i>' +
              '<h5>导入完成</h5>' +
              '<p>' + lines.map(esc).join('<br>') + '</p>' +
            '</div>' +
            '<div class="dp-note">页面即将刷新以显示最新数据。若名册为空，请先在「教职工名册 / 学生名册」导入对应数据。</div>' +
            '<div class="dp-actions"><button type="button" class="dp-btn primary" data-dp="done">完成</button></div>';
        var done = function () { location.reload(); };
        host.querySelector('[data-dp="done"]').addEventListener('click', done);
        setTimeout(done, 2200);
    }

    /* ================= 对外 ================= */
    global.SJ.DataPackage = {
        version: PKG_VERSION,
        dept: DEPT,
        spec: SPEC,
        collect: collect,
        build: buildPackage,
        analyze: analyze,
        apply: applyPackage,
        mount: function (kind, host, onBack) {
            if (!host) return;
            // 返回按钮在两种面板里都只在进入时渲染一次，之前没有绑定任何处理器，
            // 表现为“进了导出/导入面板后返回点不动、其他菜单项也点不动”（它们都在隐藏的列表视图里）。
            // 用事件委托绑在容器上，面板内部重绘后依然有效。
            host.__dpBack = (typeof onBack === 'function') ? onBack : null;
            if (!host.__dpBound) {
                host.__dpBound = true;
                host.addEventListener('click', function (e) {
                    var t = e.target && e.target.closest ? e.target.closest('[data-dp="back"]') : null;
                    if (!t || !host.contains(t)) return;
                    e.preventDefault();
                    if (typeof host.__dpBack === 'function') host.__dpBack();
                });
            }
            if (kind === 'export') renderExport(host);
            else renderImport(host);
        }
    };
})(window);
