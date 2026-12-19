(function () {
    'use strict';
    var T = window.TypingLogic;
    var $ = function (id) { return document.getElementById(id); };
    var KEY = 'typeracer-lite-history-v1';
    var S = { duration: 30, focus: null, session: null, words: [], els: [], timer: null, phase: 'idle', history: [], last: null, heat: 'test' };

    try { S.history = JSON.parse(localStorage.getItem(KEY)) || []; if (!Array.isArray(S.history)) S.history = []; } catch (e) { S.history = []; }
    function save() { try { localStorage.setItem(KEY, JSON.stringify(S.history.slice(-100))); } catch (e) { /* storage blocked */ } }
    function el(tag, text, cls, parent) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }
    function pct(x) { return (Math.round(x * 1000) / 10) + '%'; }

    /* ---------- test area ---------- */
    function newTest() {
        clearInterval(S.timer); S.phase = 'idle';
        S.words = T.generateWords(220, Math.random, S.focus);
        S.session = T.createSession(S.words);
        $('testView').hidden = false; $('results').hidden = true;
        $('timeLeft').textContent = S.duration; $('liveWpm').textContent = '0';
        $('modeNote').textContent = S.focus ? 'Practice mode: words with your weak keys (' + S.focus.join(', ') + ')' : '';
        $('hint').hidden = false;
        var box = $('words'); box.textContent = ''; S.els = [];
        var inner = el('div', null, 'inner', box); S.inner = inner;
        S.words.forEach(function (w) { var s = el('span', null, 'w', inner); w.split('').forEach(function (c) { el('span', c, 'c', s); }); S.els.push(s); inner.appendChild(document.createTextNode(' ')); });
        S.els[0].className = 'w cur'; scroll();
        $('box').focus();
    }

    function drawWord(i) {
        var w = S.words[i], typed = i === S.session.idx ? S.session.cur : S.session.typed[i] || '', s = S.els[i];
        s.textContent = '';
        for (var k = 0; k < Math.max(w.length, typed.length); k++) {
            var c = el('span', k < w.length ? w[k] : typed[k], 'c', s);
            if (k < typed.length) c.className = 'c ' + (k >= w.length ? 'extra' : typed[k] === w[k] ? 'ok' : 'bad');
            if (i === S.session.idx && k === typed.length) c.className += ' caret';
        }
        if (i === S.session.idx && typed.length >= w.length) s.className = 'w cur end';
    }

    function scroll() {
        var cur = S.els[S.session.idx]; if (!cur) return;
        var first = S.els[0].offsetTop, lineH = cur.offsetHeight + 8;
        var line = Math.floor((cur.offsetTop - first) / lineH);
        S.inner.style.marginTop = (-Math.max(0, line - 1) * lineH) + 'px';
    }

    function onKey(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Escape') { e.preventDefault(); newTest(); return; }
        if (S.phase === 'done') { if (e.key === 'Enter') { e.preventDefault(); newTest(); } return; }
        var tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        var now = performance.now(), s = S.session, i = s.idx;
        if (e.key === 'Backspace') { e.preventDefault(); if (s.backspace(now)) drawWord(i); return; }
        if (e.key === ' ') {
            e.preventDefault();
            if (s.space(now)) { drawWord(i); S.els[i].className = 'w ' + (s.typed[i] === S.words[i] ? 'done' : 'wrong'); S.els[s.idx].className = 'w cur'; drawWord(s.idx); scroll(); }
            return;
        }
        if (e.key.length !== 1) return;
        e.preventDefault();
        if (S.phase === 'idle') { S.phase = 'run'; $('hint').hidden = true; S.timer = setInterval(tick, 100); }
        if (s.char(e.key, now)) drawWord(i);
    }

    function tick() {
        var s = S.session, left = S.duration * 1000 - (performance.now() - s.startT);
        $('timeLeft').textContent = Math.max(0, Math.ceil(left / 1000));
        $('liveWpm').textContent = Math.round(s.stats(performance.now()).wpm);
        if (left <= 0) finish();
    }

    function finish() {
        clearInterval(S.timer); S.phase = 'done';
        var s = S.session; s.finish(s.startT + S.duration * 1000);
        var st = s.stats(), an = s.analyze();
        S.last = { stats: st, analysis: an, focus: S.focus };
        if (st.keystrokes >= 5) { S.history.push(T.makeEntry(st, an, Date.now())); save(); }
        showResults();
    }

    /* ---------- results ---------- */
    function showResults() {
        var st = S.last.stats, an = S.last.analysis;
        $('testView').hidden = true; $('results').hidden = false;
        $('rWpm').textContent = Math.round(st.wpm); $('rAcc').textContent = st.accuracy.toFixed(1);
        $('rRaw').textContent = Math.round(st.raw); $('rFinal').textContent = st.finalAccuracy.toFixed(1);
        $('rMist').textContent = st.mistakes; $('rBack').textContent = st.backspaces;
        var tr = T.trend(S.history), t = $('rTrend');
        if (!tr) t.textContent = 'Take a few more tests and I will show whether you are improving.';
        else {
            var w = tr.wpm, a = tr.acc;
            t.textContent = 'Compared with your earlier tests: speed ' + (w >= 0 ? '+' : '') + w + ' WPM, accuracy ' + (a >= 0 ? '+' : '') + a + '%. ' + (w > 0 && a >= 0 ? 'You are improving.' : w < 0 && a < 0 ? 'A dip - slow down and aim for accuracy first.' : 'Keep practising.');
        }
        renderHeat(); renderImprove(an); renderWords(an); renderProgress();
        $('weakBtn').disabled = $('practice').disabled = !T.weakKeys(S.history, 5).length;
        $('again').focus();
    }

    function renderHeat() {
        var data = S.heat === 'test' ? S.last.analysis.keys : (function () {
            var m = T.mergeKeys(S.history.slice(-30)); return m; })();
        var box = $('kbd'); box.textContent = '';
        T.ROWS.forEach(function (row, ri) {
            var r = el('div', null, 'row r' + ri, box);
            row.split('').forEach(function (ch) {
                var d = data[ch] || { att: 0, err: 0 }, lvl = T.heatLevel(d.att, d.err);
                var k = el('div', null, 'key l' + lvl, r); el('b', ch.toUpperCase(), null, k);
                el('small', d.att >= 3 ? pct(d.err / d.att) : '', null, k);
                k.title = d.att ? ch.toUpperCase() + ': ' + d.err + ' mistake' + (d.err === 1 ? '' : 's') + ' in ' + d.att + ' presses' : ch.toUpperCase() + ': not used yet';
            });
        });
    }

    function renderImprove(an) {
        var box = $('improve'); box.textContent = '';
        var cur = Object.keys(an.keys).filter(function (k) { return an.keys[k].err > 0 && an.keys[k].att >= 2; })
            .map(function (k) { return { key: k, att: an.keys[k].att, err: an.keys[k].err, rate: an.keys[k].err / an.keys[k].att, ms: an.keys[k].avgMs }; })
            .sort(function (a, b) { return (b.rate - a.rate) || (b.err - a.err); }).slice(0, 3);
        if (!cur.length) el('p', 'No wrong keys this time - clean typing! Try a longer test or push your speed.', 'good', box);
        else {
            el('h3', 'Keys that cost you the most in this test', null, box);
            var ul = el('ul', null, 'list', box);
            cur.forEach(function (c) {
                var li = el('li', null, null, ul); el('b', c.key.toUpperCase(), 'chip', li);
                el('span', ' missed ' + c.err + ' of ' + c.att + ' times (' + pct(c.rate) + '). ' + T.tipForKey(c.key), null, li);
            });
            var conf = Object.keys(an.confusions).map(function (k) { return [k, an.confusions[k]]; }).sort(function (a, b) { return b[1] - a[1]; })[0];
            if (conf) { var p = conf[0].split('>'); el('p', 'Most common mix-up: you pressed "' + p[1] + '" when you needed "' + p[0] + '"' + (conf[1] > 1 ? ' (' + conf[1] + ' times).' : '.'), 'note', box); }
        }
        var slowKeys = Object.keys(an.keys).filter(function (k) { return an.keys[k].avgMs && an.keys[k].att >= 4; })
            .sort(function (a, b) { return an.keys[b].avgMs - an.keys[a].avgMs; }).slice(0, 3);
        if (slowKeys.length) el('p', 'Slowest keys: ' + slowKeys.map(function (k) { return k.toUpperCase() + ' (' + an.keys[k].avgMs + ' ms)'; }).join(', ') + '.', 'note', box);
        if (an.slowWords.length) el('p', 'Slowest words you typed correctly: ' + an.slowWords.map(function (w) { return w.word; }).join(', ') + '.', 'note', box);

        var cmp = T.compareKeys(S.history);
        if (cmp) {
            el('h3', 'Over your last ' + cmp.tests + ' test' + (cmp.tests > 1 ? 's' : '') + ' compared with the ' + cmp.tests + ' before', null, box);
            if (cmp.improved.length) { var g = el('p', null, 'good', box); g.textContent = 'Improving: ' + cmp.improved.slice(0, 4).map(function (x) { return x.key.toUpperCase() + ' (' + pct(x.from) + ' → ' + pct(x.to) + ')'; }).join(', '); }
            if (cmp.worse.length) { var w = el('p', null, 'bad', box); w.textContent = 'Getting worse: ' + cmp.worse.slice(0, 4).map(function (x) { return x.key.toUpperCase() + ' (' + pct(x.from) + ' → ' + pct(x.to) + ')'; }).join(', '); }
            if (!cmp.improved.length && !cmp.worse.length) el('p', 'No big change in any key yet. Keep practising.', 'note', box);
        }
    }

    function renderWords(an) {
        var box = $('wordsWrong'); box.textContent = '';
        if (!an.problemWords.length) el('p', 'Every word was typed perfectly.', 'good', box);
        else {
            var tbl = el('table', null, 'tbl', box), hd = el('tr', null, null, tbl);
            ['Word', 'You typed', 'What happened'].forEach(function (h) { el('th', h, null, hd); });
            an.problemWords.slice(0, 10).forEach(function (p) {
                var tr = el('tr', null, p.fixed ? 'fixed' : '', tbl);
                el('td', p.word, 'mono', tr); el('td', p.fixed ? '(fixed)' : p.typed, 'mono bad', tr);
                var td = el('td', null, null, tr);
                if (!p.fixed) el('b', (T.TYPE_LABEL[p.type] || '') + ': ', null, td);
                td.appendChild(document.createTextNode(p.detail));
            });
        }
        var ww = T.weakWords(S.history, 8);
        if (ww.length > 1 || (ww.length === 1 && S.history.length > 1)) {
            el('h3', 'Words you miss most often (all tests)', null, box);
            var row = el('p', null, 'chips', box);
            ww.forEach(function (w) { el('span', w.word + ' ×' + w.errors, 'chip', row); });
        }
    }

    function lineChart(host, vals, label, unit) {
        var NS = 'http://www.w3.org/2000/svg', W = 640, H = 170, L = 36, R = 12, T0 = 14, B = 22;
        var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label);
        function mk(tag, attrs, text) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; svg.appendChild(e); return e; }
        var lo = Math.floor(Math.min.apply(null, vals) - 2), hi = Math.ceil(Math.max.apply(null, vals) + 2); if (hi - lo < 6) hi = lo + 6;
        var step = vals.length > 1 ? (W - L - R) / (vals.length - 1) : 0;
        var x = function (i) { return vals.length > 1 ? L + i * step : (W + L) / 2; }, y = function (v) { return T0 + (hi - v) / (hi - lo) * (H - T0 - B); };
        for (var g = 0; g <= 2; g++) { var v = lo + (hi - lo) * g / 2; mk('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }); mk('text', { x: L - 5, y: y(v) + 4, class: 'ax end' }, Math.round(v)); }
        mk('path', { d: vals.map(function (v, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); }).join(' '), class: 'pl' });
        vals.forEach(function (v, i) { mk('circle', { cx: x(i), cy: y(v), r: 3.5, class: 'pd' }); if (vals.length <= 12 || i === vals.length - 1) mk('text', { x: x(i), y: y(v) - 8, class: 'ax mid' }, v + unit); });
        mk('text', { x: x(0), y: H - 5, class: 'ax mid' }, 'test 1'); if (vals.length > 1) mk('text', { x: x(vals.length - 1), y: H - 5, class: 'ax mid' }, 'test ' + vals.length);
        host.appendChild(svg);
    }

    function renderProgress() {
        var box = $('progress'); box.textContent = '';
        if (S.history.length < 2) { el('p', 'Complete at least two tests to see your progress graphs.', 'note', box); return; }
        var recent = S.history.slice(-20);
        el('h3', 'Speed (WPM)', null, box); lineChart(el('div', null, 'chart', box), recent.map(function (e) { return Math.round(e.wpm); }), 'WPM per test', '');
        el('h3', 'Accuracy (%)', null, box); lineChart(el('div', null, 'chart', box), recent.map(function (e) { return Math.round(e.acc * 10) / 10; }), 'Accuracy per test', '%');
        var best = Math.max.apply(null, S.history.map(function (e) { return e.wpm; }));
        el('p', 'Tests taken: ' + S.history.length + ' · Best speed: ' + Math.round(best) + ' WPM · Average accuracy: ' + (S.history.reduce(function (a, e) { return a + e.acc; }, 0) / S.history.length).toFixed(1) + '%', 'note', box);
    }

    /* ---------- wiring ---------- */
    function practiceWeak() {
        var wk = T.weakKeys(S.history, 3).map(function (x) { return x.key; });
        if (!wk.length) return; S.focus = wk; newTest();
    }
    document.addEventListener('keydown', onKey);
    $('box').addEventListener('click', function () { $('box').focus(); });
    $('durations').addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        S.duration = Number(b.getAttribute('data-d'));
        Array.prototype.forEach.call($('durations').children, function (c) { c.className = c === b ? 'on' : ''; });
        b.blur(); newTest();
    });
    $('heatTabs').addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return; S.heat = b.getAttribute('data-h');
        Array.prototype.forEach.call($('heatTabs').children, function (c) { c.className = c === b ? 'on' : ''; }); b.blur(); renderHeat();
    });
    $('restart').addEventListener('click', function () { S.focus = null; this.blur(); newTest(); });
    $('again').addEventListener('click', function () { newTest(); });
    $('practice').addEventListener('click', practiceWeak);
    $('weakBtn').addEventListener('click', function () { this.blur(); if (T.weakKeys(S.history, 3).length) practiceWeak(); else $('hint').textContent = 'Take one or two tests first so I can find your weak keys.'; });
    $('clear').addEventListener('click', function () { if (window.confirm('Delete all saved test history?')) { S.history = []; save(); showResults(); } });
    newTest();
})();
