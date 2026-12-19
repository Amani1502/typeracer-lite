// Run with:  node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../js/typing-logic.js');

function run(words, script, start = 1000, gap = 100) {
    const s = T.createSession(words); let t = start - gap;
    for (const step of script) {
        t += gap;
        if (step === ' ') s.space(t); else if (step === '<') s.backspace(t); else s.char(step, t);
    }
    return { s, t };
}

test('perfect typing: WPM = correct characters / 5 / minutes, accuracy 100', () => {
    const s = T.createSession(['the', 'cat']);
    'the'.split('').forEach((c, i) => s.char(c, 1000 + i * 100));
    s.space(1300);
    'cat'.split('').forEach((c, i) => s.char(c, 1400 + i * 100));
    s.finish(13000);                                  // 12 seconds after the first key
    const st = s.stats();
    assert.equal(st.secs, 12);
    assert.equal(st.wpm, 7);                          // (3+1+3)=7 chars / 5 / 0.2 min
    assert.equal(st.raw, 7);
    assert.equal(st.accuracy, 100);
    assert.equal(st.finalAccuracy, 100);
    assert.equal(st.mistakes, 0);
    assert.equal(st.wordsCorrect, 2);
});

test('wrong letters lower accuracy and WPM; classified as wrong letter', () => {
    const { s, t } = run(['the', 'cat'], ['t', 'h', 'a', ' ', 'c', 'a', 't']);
    s.finish(t + 100);
    const st = s.stats();
    assert.equal(st.keystrokes, 6);
    assert.equal(st.mistakes, 1);
    assert.equal(st.accuracy, 83.3);                  // 5 of 6
    assert.equal(st.finalAccuracy, 83.3);
    const a = s.analyze();
    assert.equal(a.problemWords.length, 1);
    assert.deepEqual([a.problemWords[0].word, a.problemWords[0].typed, a.problemWords[0].type], ['the', 'tha', 'wrong-letter']);
    assert.equal(a.problemWords[0].detail, 'You typed "a" instead of "e"');
    assert.deepEqual(a.keys.e, { att: 1, err: 1, avgMs: null });
    assert.equal(a.confusions['e>a'], 1);
});

test('a mistake fixed with backspace still counts against keystroke accuracy but not final accuracy', () => {
    const { s, t } = run(['the', 'cat'], ['t', 'x', '<', 'h', 'e', ' ', 'c', 'a', 't']);
    s.finish(t + 100);
    const st = s.stats();
    assert.equal(st.backspaces, 1);
    assert.equal(st.accuracy, 85.7);                  // 6 of 7 keystrokes
    assert.equal(st.finalAccuracy, 100);
    const p = s.analyze().problemWords;
    assert.equal(p.length, 1);
    assert.equal(p[0].fixed, true);
    assert.equal(p[0].detail, 'You hit "x" instead of "h" but corrected it');
});

test('pressing space early records the skipped letters as errors on those keys', () => {
    const { s, t } = run(['cat', 'dog'], ['c', 'a', ' ', 'd', 'o', 'g']);
    s.finish(t + 100);
    const a = s.analyze();
    assert.deepEqual(a.keys.t, { att: 1, err: 1, avgMs: null });
    assert.equal(a.problemWords[0].type, 'missing');
    assert.equal(a.problemWords[0].detail, 'You left out the letter "t"');
    assert.equal(s.stats().mistakes, 1);
});

test('the unfinished last word is not reported as a mistake', () => {
    const { s, t } = run(['the', 'quick'], ['t', 'h', 'e', ' ', 'q', 'u']);
    s.finish(t + 100);
    assert.equal(s.analyze().problemWords.length, 0);
    assert.equal(s.stats().wordsTyped, 2);
});

test('extra letters beyond the word are recorded but capped', () => {
    const s = T.createSession(['a']); let t = 0;
    for (let i = 0; i < 20; i++) s.char('z', (t += 10));
    assert.equal(s.cur.length, 9);                    // 1 + 8 extra
    assert.equal(s.stats(t).mistakes, 9);
    assert.equal(s.analyze().keys.z, undefined);      // extras have no expected key
});

test('backspace does nothing on an empty word; nothing works after finish', () => {
    const s = T.createSession(['hi']);
    assert.equal(s.backspace(1), false);
    assert.equal(s.space(2), false);
    s.char('h', 3); s.finish(10);
    assert.equal(s.char('i', 11), null);
    assert.equal(s.cur, '');
});

test('classify: every mistake type', () => {
    assert.equal(T.classify('the', 'the'), null);
    assert.equal(T.classify('the', 'teh').type, 'swapped');
    assert.equal(T.classify('the', 'teh').detail, 'You swapped the letters "he" (typed "eh")');
    assert.equal(T.classify('quick', 'quikc').type, 'swapped');
    assert.equal(T.classify('cat', 'cut').type, 'wrong-letter');
    assert.equal(T.classify('cats', 'cuts').detail, 'You typed "u" instead of "a"');
    assert.equal(T.classify('cat', 'xut').detail, 'You typed "x" instead of "c" (and 1 more wrong letter)');
    assert.deepEqual(T.classify('because', 'becuase').type, 'swapped');
    assert.equal(T.classify('letter', 'leter').detail, 'You left out the letter "t"');
    assert.equal(T.classify('letter', 'lettter').detail, 'You added an extra "t"');
    assert.equal(T.classify('remember', 'rem').type, 'incomplete');
    assert.equal(T.classify('cat', 'houses').type, 'wrong-word');
});

test('latency per key uses the gap since the previous keystroke (correct keys only)', () => {
    const { s, t } = run(['aaa'], ['a', 'a', 'a'], 1000, 200);
    s.finish(t + 10);
    assert.equal(s.analyze().keys.a.avgMs, 200);       // first key has no previous key, two gaps of 200 ms
    assert.equal(s.analyze().keys.a.att, 3);
});

test('slow words list only holds correctly typed words of 4+ letters, slowest first', () => {
    const s = T.createSession(['quick', 'jump', 'fox']);
    let t = 0;
    'quick'.split('').forEach((c) => s.char(c, (t += 600))); s.space((t += 600));   // slow
    'jump'.split('').forEach((c) => s.char(c, (t += 100))); s.space((t += 100));    // fast
    'fox'.split('').forEach((c) => s.char(c, (t += 100)));
    s.finish(t + 10);
    const slow = s.analyze().slowWords;
    assert.deepEqual(slow.map((x) => x.word), ['quick', 'jump']);
    assert.ok(slow[0].wpm < slow[1].wpm);
});

test('heat levels', () => {
    assert.equal(T.heatLevel(2, 2), 'na');            // not enough data
    assert.equal(T.heatLevel(0, 0), 'na');
    assert.equal(T.heatLevel(10, 0), '0');
    assert.equal(T.heatLevel(100, 4), '1');
    assert.equal(T.heatLevel(20, 1), '2');            // 5%
});

test('heat level boundaries are exact', () => {
    assert.equal(T.heatLevel(100, 5), '2');           // 5.0%  -> level 2 (>=5%)
    assert.equal(T.heatLevel(100, 10), '3');          // 10%   -> level 3
    assert.equal(T.heatLevel(100, 19), '3');
    assert.equal(T.heatLevel(100, 20), '4');
});

test('fingers and tips', () => {
    assert.equal(T.fingerFor('p'), 'right pinky');
    assert.equal(T.fingerFor('f'), 'left index finger');
    assert.equal(T.fingerFor('1'), null);
    assert.match(T.tipForKey('q'), /left pinky/);
    'abcdefghijklmnopqrstuvwxyz'.split('').forEach((c) => assert.ok(T.fingerFor(c), c));
});

test('generateWords: count, no immediate repeats, focus keys, deterministic with seed', () => {
    let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const w = T.generateWords(200, rng);
    assert.equal(w.length, 200);
    assert.ok(w.every((x, i) => i === 0 || x !== w[i - 1]));
    seed = 7; assert.deepEqual(T.generateWords(200, rng), w);
    const f = T.generateWords(60, Math.random, ['q', 'z']);
    assert.ok(f.every((x) => /[qz]/.test(x)));
    assert.ok(T.WORDS.every((x) => /^[a-z]+$/.test(x)));
});

function entry(keys, wpm, acc, words) { return { ts: 0, wpm, raw: wpm, acc, finalAcc: acc, secs: 30, keys, words: words || {} }; }

test('weak keys and weak words across history', () => {
    const h = [entry({ e: [20, 5], a: [20, 1], z: [3, 3] }, 30, 90, { the: 2 }), entry({ e: [20, 3], a: [20, 0] }, 32, 92, { the: 1, cat: 1 })];
    const w = T.weakKeys(h);
    assert.deepEqual(w.map((x) => x.key), ['e', 'a']);        // z has too few attempts; a has fewer errors
    assert.equal(w[0].err, 8); assert.equal(w[0].att, 40);
    assert.deepEqual(T.weakWords(h, 2), [{ word: 'the', errors: 3 }, { word: 'cat', errors: 1 }]);
});

test('compareKeys finds improved and worse keys; needs two tests', () => {
    assert.equal(T.compareKeys([entry({}, 1, 1)]), null);
    const h = [entry({ e: [20, 6], r: [20, 0] }, 30, 90), entry({ e: [20, 1], r: [20, 4] }, 33, 95)];
    const c = T.compareKeys(h);
    assert.equal(c.improved[0].key, 'e'); assert.equal(c.improved[0].from, 0.3); assert.equal(c.improved[0].to, 0.05);
    assert.equal(c.worse[0].key, 'r');
    const flat = T.compareKeys([entry({ e: [20, 2] }, 1, 1), entry({ e: [20, 2] }, 1, 1)]);
    assert.deepEqual([flat.improved.length, flat.worse.length], [0, 0]);
});

test('trend compares the latest tests with the ones before', () => {
    assert.equal(T.trend([entry({}, 30, 90)]), null);
    assert.deepEqual(T.trend([entry({}, 30, 90), entry({}, 36, 93)]), { wpm: 6, acc: 3 });
    const t = T.trend([entry({}, 20, 80), entry({}, 22, 82), entry({}, 30, 90), entry({}, 32, 92)]);
    assert.deepEqual(t, { wpm: 10, acc: 10 });
});

test('makeEntry compacts a finished test for storage', () => {
    const { s, t } = run(['the', 'cat'], ['t', 'h', 'a', ' ', 'c', 'a', 't']);
    s.finish(t + 100);
    const e = T.makeEntry(s.stats(), s.analyze(), 123);
    assert.equal(e.ts, 123); assert.deepEqual(e.keys.e, [1, 1]); assert.deepEqual(e.words, { the: 1 });
    assert.doesNotThrow(() => JSON.stringify(e));
});
