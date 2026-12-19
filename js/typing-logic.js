/* TypeRacer Lite - pure typing logic (no DOM). Works in the browser and in Node tests. */
(function (root) {
    'use strict';
    var T = {};

    T.WORDS = ('the be to of and a in that have it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us great where between need large often hand high place hold turn move live point city play small number off always next quick quiet zero size zone box fix major enjoy jump quality question quite equal queen maze lazy zebra quiz extra expert exact relax fox six tax example just jacket jelly project subject object journey joy judge fresh window bridge garden family friend market money mountain river simple strong answer wonder weather yellow young zigzag voice value visit village vegetable travel village travel history happy kitchen letter laugh library machine morning pencil planet pocket rabbit remember silver summer teacher thunder together useful violet winter wrong yesterday').split(/\s+/);

    T.ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
    T.FINGERS = {};
    [['left pinky', 'qaz'], ['left ring finger', 'wsx'], ['left middle finger', 'edc'], ['left index finger', 'rfvtgb'],
     ['right index finger', 'yhnujm'], ['right middle finger', 'ik'], ['right ring finger', 'ol'], ['right pinky', 'p']]
        .forEach(function (f) { f[1].split('').forEach(function (ch) { T.FINGERS[ch] = f[0]; }); });

    T.fingerFor = function (ch) { return T.FINGERS[ch] || null; };

    /* ---------- word generation ---------- */
    T.generateWords = function (n, rng, focusKeys) {
        rng = rng || Math.random;
        var pool = T.WORDS;
        if (focusKeys && focusKeys.length) {
            var f = T.WORDS.filter(function (w) { return focusKeys.some(function (k) { return w.indexOf(k) !== -1; }); });
            if (f.length >= 8) pool = f;
        }
        var out = [], last = '';
        while (out.length < n) {
            var w = pool[Math.floor(rng() * pool.length)];
            if (w !== last) { out.push(w); last = w; }
        }
        return out;
    };

    /* ---------- mistake classification ---------- */
    /* expected = the word shown, typed = what the person typed */
    T.classify = function (expected, typed) {
        if (expected === typed) return null;
        var le = expected.length, lt = typed.length, i;
        if (le === lt) {
            var diffs = [];
            for (i = 0; i < le; i++) if (expected[i] !== typed[i]) diffs.push(i);
            if (diffs.length === 2 && diffs[1] === diffs[0] + 1 &&
                expected[diffs[0]] === typed[diffs[1]] && expected[diffs[1]] === typed[diffs[0]]) {
                return { type: 'swapped', detail: 'You swapped the letters "' + expected[diffs[0]] + expected[diffs[1]] + '" (typed "' + typed[diffs[0]] + typed[diffs[1]] + '")' };
            }
            var d0 = diffs[0];
            return { type: 'wrong-letter', detail: 'You typed "' + typed[d0] + '" instead of "' + expected[d0] + '"' + (diffs.length > 1 ? ' (and ' + (diffs.length - 1) + ' more wrong letter' + (diffs.length > 2 ? 's' : '') + ')' : '') };
        }
        if (lt === le - 1) {
            for (i = 0; i < le; i++) if (expected.slice(0, i) + expected.slice(i + 1) === typed) return { type: 'missing', detail: 'You left out the letter "' + expected[i] + '"' };
        }
        if (lt === le + 1) {
            for (i = 0; i < lt; i++) if (typed.slice(0, i) + typed.slice(i + 1) === expected) return { type: 'extra', detail: 'You added an extra "' + typed[i] + '"' };
        }
        if (lt < le) return { type: 'incomplete', detail: 'The word was cut short: "' + typed + '" instead of "' + expected + '"' };
        return { type: 'wrong-word', detail: 'You typed "' + typed + '" instead of "' + expected + '"' };
    };

    T.TYPE_LABEL = { swapped: 'Swapped letters', 'wrong-letter': 'Wrong letter', missing: 'Missing letter', extra: 'Extra letter', incomplete: 'Word cut short', 'wrong-word': 'Different word' };

    /* ---------- one typing test ---------- */
    function Session(words) {
        this.words = words; this.idx = 0; this.cur = ''; this.typed = []; this.log = [];
        this.startT = null; this.endT = null; this.backspaces = 0; this.wordStart = null; this.lastT = null;
        this.wordTimes = []; this.partial = false;
    }
    T.Session = Session;
    T.createSession = function (words) { return new Session(words); };

    Session.prototype.char = function (c, t) {
        if (this.endT != null || this.idx >= this.words.length) return null;
        if (this.startT == null) this.startT = t;
        var w = this.words[this.idx], pos = this.cur.length;
        if (pos >= w.length + 8) return null;                         // stop runaway extra letters
        if (pos === 0) this.wordStart = t;
        var expected = pos < w.length ? w[pos] : null, ok = expected === c;
        var dt = this.lastT == null ? null : t - this.lastT;
        this.lastT = t;
        this.log.push({ e: expected, k: c, ok: ok, dt: dt, w: this.idx, p: pos });
        this.cur += c;
        return { ok: ok, extra: expected === null };
    };
    Session.prototype.backspace = function (t) {
        if (this.endT != null || !this.cur.length) return false;
        this.cur = this.cur.slice(0, -1); this.backspaces++; this.lastT = t; return true;
    };
    Session.prototype.space = function (t) {
        if (this.endT != null || !this.cur.length) return false;
        var w = this.words[this.idx];
        for (var p = this.cur.length; p < w.length; p++) this.log.push({ e: w[p], k: ' ', ok: false, dt: null, w: this.idx, p: p, skipped: true });
        this.typed.push(this.cur);
        this.wordTimes.push(t - this.wordStart);
        this.cur = ''; this.idx++; this.lastT = t;
        return true;
    };
    Session.prototype.finish = function (t) {
        if (this.endT != null) return;
        this.endT = t;
        if (this.cur.length) { this.typed.push(this.cur); this.wordTimes.push(t - this.wordStart); this.partial = true; this.cur = ''; this.idx++; }
    };

    function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
    function r1(x) { return Math.round(x * 10) / 10; }

    Session.prototype.stats = function (now) {
        var end = this.endT != null ? this.endT : now;
        var ms = this.startT == null ? 0 : Math.max(1, end - this.startT), min = ms / 60000;
        var correctChars = 0, i;
        for (i = 0; i < this.typed.length; i++) {
            var w = this.words[i], t = this.typed[i];
            if (t === w) correctChars += w.length + (this.partial && i === this.typed.length - 1 ? 0 : 1);
            else if (this.partial && i === this.typed.length - 1 && w.indexOf(t) === 0) correctChars += t.length;
        }
        if (this.cur.length && this.words[this.idx] && this.words[this.idx].indexOf(this.cur) === 0) correctChars += this.cur.length;
        var spaces = this.typed.length - (this.partial ? 1 : 0);
        var typedChars = this.log.filter(function (k) { return !k.skipped; }).length + spaces;
        var total = this.log.length, okKeys = this.log.filter(function (k) { return k.ok; }).length;
        var finalTyped = 0, finalOk = 0;
        for (i = 0; i < this.typed.length; i++) {
            var tw = this.typed[i], ww = this.words[i];
            finalTyped += Math.max(tw.length, ww.length);
            for (var p = 0; p < tw.length && p < ww.length; p++) if (tw[p] === ww[p]) finalOk++;
        }
        return {
            ms: ms, secs: r1(ms / 1000),
            wpm: min > 0 ? r1(correctChars / 5 / min) : 0,
            raw: min > 0 ? r1(typedChars / 5 / min) : 0,
            accuracy: total ? r1(okKeys / total * 100) : 100,
            finalAccuracy: finalTyped ? r1(finalOk / finalTyped * 100) : 100,
            keystrokes: total, mistakes: total - okKeys, backspaces: this.backspaces,
            wordsTyped: this.typed.length, wordsCorrect: this.typed.filter(function (t, j) { return t === this.words[j]; }, this).length
        };
    };

    /* what went wrong and where */
    Session.prototype.analyze = function () {
        var keys = {}, confus = {}, wordErr = {}, firstErr = {}, i;
        this.log.forEach(function (k) {
            if (k.e != null) {
                var o = keys[k.e] || (keys[k.e] = { att: 0, err: 0, ms: [] });
                o.att++;
                if (!k.ok) o.err++; else if (k.dt != null && k.dt < 2000) o.ms.push(k.dt);
                if (!k.ok && !k.skipped) { var c = k.e + '>' + k.k; confus[c] = (confus[c] || 0) + 1; }
            }
            if (!k.ok) { wordErr[k.w] = (wordErr[k.w] || 0) + 1; if (!firstErr[k.w]) firstErr[k.w] = k; }
        });
        var problem = [], slow = [];
        for (i = 0; i < this.typed.length; i++) {
            var w = this.words[i], t = this.typed[i];
            if (this.partial && i === this.typed.length - 1 && w.indexOf(t) === 0) continue;   // unfinished last word is not a mistake
            var cl = T.classify(w, t), errs = wordErr[i] || 0;
            if (cl) problem.push({ word: w, typed: t, type: cl.type, detail: cl.detail, errors: errs, fixed: false });
            else if (errs) {
                var fe = firstErr[i];
                problem.push({ word: w, typed: t, type: 'corrected', errors: errs, fixed: true,
                    detail: fe && fe.e ? 'You hit "' + fe.k + '" instead of "' + fe.e + '" but corrected it' : 'You hit an extra key but corrected it' });
            } else if (this.wordTimes[i] > 0 && w.length >= 4) {
                slow.push({ word: w, wpm: r1(w.length / 5 / (this.wordTimes[i] / 60000)) });
            }
        }
        slow.sort(function (a, b) { return a.wpm - b.wpm; });
        problem.sort(function (a, b) { return (a.fixed - b.fixed) || (b.errors - a.errors); });
        var keyOut = {};
        Object.keys(keys).forEach(function (k) {
            var o = keys[k];
            keyOut[k] = { att: o.att, err: o.err, avgMs: o.ms.length ? Math.round(sum(o.ms) / o.ms.length) : null };
        });
        return { keys: keyOut, confusions: confus, problemWords: problem, slowWords: slow.slice(0, 5) };
    };

    /* ---------- heat map levels ---------- */
    T.heatLevel = function (att, err) {
        if (!att || att < 3) return 'na';
        var r = err / att;
        if (err === 0) return '0';
        return r < 0.05 ? '1' : r < 0.10 ? '2' : r < 0.20 ? '3' : '4';
    };

    /* ---------- history (list of entries, oldest first) ---------- */
    T.makeEntry = function (stats, analysis, ts) {
        var keys = {}, words = {};
        Object.keys(analysis.keys).forEach(function (k) { keys[k] = [analysis.keys[k].att, analysis.keys[k].err]; });
        analysis.problemWords.forEach(function (p) { words[p.word] = (words[p.word] || 0) + p.errors; });
        return { ts: ts, wpm: stats.wpm, raw: stats.raw, acc: stats.accuracy, finalAcc: stats.finalAccuracy, secs: stats.secs, keys: keys, words: words };
    };

    T.mergeKeys = function (entries) {
        var m = {};
        entries.forEach(function (e) { Object.keys(e.keys || {}).forEach(function (k) {
            var o = m[k] || (m[k] = { att: 0, err: 0 }); o.att += e.keys[k][0]; o.err += e.keys[k][1]; }); });
        return m;
    };

    T.weakKeys = function (entries, n) {
        var m = T.mergeKeys(entries);
        return Object.keys(m).filter(function (k) { return m[k].att >= 5 && m[k].err > 0; })
            .map(function (k) { return { key: k, att: m[k].att, err: m[k].err, rate: m[k].err / m[k].att }; })
            .sort(function (a, b) { return (b.rate - a.rate) || (b.err - a.err); }).slice(0, n || 5);
    };

    T.weakWords = function (entries, n) {
        var m = {};
        entries.forEach(function (e) { Object.keys(e.words || {}).forEach(function (w) { m[w] = (m[w] || 0) + e.words[w]; }); });
        return Object.keys(m).map(function (w) { return { word: w, errors: m[w] }; })
            .sort(function (a, b) { return b.errors - a.errors; }).slice(0, n || 8);
    };

    /* Compare the latest tests with the ones before them, key by key. */
    T.compareKeys = function (entries) {
        if (entries.length < 2) return null;
        var k = Math.min(3, Math.floor(entries.length / 2));
        var recent = T.mergeKeys(entries.slice(-k)), before = T.mergeKeys(entries.slice(-2 * k, -k));
        var improved = [], worse = [];
        Object.keys(recent).forEach(function (key) {
            var a = recent[key], b = before[key];
            if (!b || a.att < 5 || b.att < 5) return;
            var from = b.err / b.att, to = a.err / a.att, d = to - from;
            if (d <= -0.05) improved.push({ key: key, from: from, to: to, delta: d });
            else if (d >= 0.05) worse.push({ key: key, from: from, to: to, delta: d });
        });
        improved.sort(function (a, b) { return a.delta - b.delta; });
        worse.sort(function (a, b) { return b.delta - a.delta; });
        return { improved: improved, worse: worse, tests: k };
    };

    T.trend = function (entries) {
        if (entries.length < 2) return null;
        var k = Math.min(3, Math.floor(entries.length / 2));
        var avg = function (a, f) { return sum(a.map(f)) / a.length; };
        var r = entries.slice(-k), b = entries.slice(-2 * k, -k);
        return { wpm: r1(avg(r, function (e) { return e.wpm; }) - avg(b, function (e) { return e.wpm; })),
                 acc: r1(avg(r, function (e) { return e.acc; }) - avg(b, function (e) { return e.acc; })) };
    };

    T.tipForKey = function (key) {
        var f = T.fingerFor(key);
        return f ? '"' + key + '" is typed with your ' + f + '. Practise it slowly, keep your other fingers on the home row (ASDF JKL;).' : '';
    };

    root.TypingLogic = T;
    if (typeof module !== 'undefined' && module.exports) module.exports = T;
})(typeof window !== 'undefined' ? window : this);
