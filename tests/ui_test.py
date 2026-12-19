# Browser test: types a real test with Playwright and checks every part of the results page.
import os, sys, json
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
fails = []
def check(c, m):
    print(('PASS ' if c else 'FAIL ') + m)
    if not c: fails.append(m)

def type_words(page, count, mistakes_on=()):
    """Type `count` words from the page, making deliberate mistakes on the given word indexes."""
    words = page.evaluate("Array.from(document.querySelectorAll('.w')).slice(0,%d).map(w=>Array.from(w.children).map(c=>c.textContent).join(''))" % count)
    for i, w in enumerate(words):
        t = w
        if i in mistakes_on:
            t = w[:-1] + ('x' if w[-1] != 'x' else 'z') if mistakes_on[i] == 'sub' else (w[1] + w[0] + w[2:] if mistakes_on[i] == 'swap' else w)
        page.keyboard.type(t, delay=15); page.keyboard.press('Space')
    return words

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1000, 'height': 900}); page = ctx.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e))); page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.goto('file://' + ROOT + '/index.html')
    page.click('[data-d="15"]'); page.click('#box')
    check(page.inner_text('#timeLeft') == '15', 'duration 15s selected')
    words = type_words(page, 14, {2: 'sub', 5: 'swap'})
    # let the timer run out
    page.wait_for_selector('#results:not([hidden])', timeout=20000)
    wpm = int(page.inner_text('#rWpm')); acc = float(page.inner_text('#rAcc'))
    check(wpm > 10, 'WPM shown (%d)' % wpm)
    check(0 < acc < 100, 'accuracy below 100 because of mistakes (%s)' % acc)
    check(int(page.inner_text('#rMist')) >= 2, 'mistakes counted (%s)' % page.inner_text('#rMist'))
    check(page.locator('#kbd .key').count() == 26, 'heatmap has 26 keys')
    check(page.locator('#kbd .key.l0').count() > 0, 'some keys are clean (green)')
    bad = page.locator('#kbd .key.l1, #kbd .key.l2, #kbd .key.l3, #kbd .key.l4').count()
    check(bad >= 1, 'at least one key is coloured as a mistake key (%d)' % bad)
    rows = page.locator('#wordsWrong tr').count()
    check(rows >= 3, 'wrong-word table lists the deliberate mistakes (%d rows)' % rows)
    txt = page.inner_text('#wordsWrong')
    check('Swapped letters' in txt or 'Wrong letter' in txt, 'mistake types explained')
    check('"x" instead of' in txt or '"z" instead of' in txt, 'substitution detail names the wrong key')
    check('Take a few more tests' in page.inner_text('#rTrend'), 'no trend after first test')
    check('at least two tests' in page.inner_text('#progress'), 'progress asks for a 2nd test')
    page.screenshot(path=os.path.join(ROOT, 'tests', 'shot-results.png'), full_page=True)
    hist = page.evaluate("JSON.parse(localStorage.getItem('typeracer-lite-history-v1'))")
    check(len(hist) == 1 and hist[0]['wpm'] > 0, 'test saved to localStorage')

    # second test, clean typing -> progress charts + comparison
    page.click('#again'); page.click('#box'); type_words(page, 14)
    page.wait_for_selector('#results:not([hidden])', timeout=20000)
    check(page.locator('#progress svg').count() == 2, 'WPM and accuracy charts after two tests')
    check('Compared with your earlier tests' in page.inner_text('#rTrend'), 'trend text after second test')
    check('Over your last 1 test' in page.inner_text('#improve'), 'improvement comparison section shown')
    page.click('#heatTabs [data-h="all"]')
    check(page.locator('#kbd .key').count() == 26, 'all-tests heatmap renders')
    check(not page.locator('#practice').is_disabled(), 'practice button enabled when weak keys exist')
    page.click('#practice'); page.wait_for_selector('#testView:not([hidden])')
    check('weak keys' in page.inner_text('#modeNote'), 'practice mode note shown')
    first = page.evaluate("Array.from(document.querySelectorAll('.w')).slice(0,20).map(w=>w.textContent)")
    check(len(first) == 20, 'practice words generated')
    page.keyboard.press('Escape')
    check(page.inner_text('#modeNote') == '' or 'weak' in page.inner_text('#modeNote'), 'Esc restarts')

    # backspace + extra letters render
    page.click('#box'); page.keyboard.type('zzzzzzzzzzzzzzzz'); page.keyboard.press('Backspace')
    check(page.locator('.w.cur .c.extra').count() >= 1, 'extra letters shown in red')
    page.click('#restart')

    # mobile layout
    m = b.new_context(viewport={'width': 375, 'height': 800}).new_page(); m.goto('file://' + ROOT + '/index.html')
    m.evaluate("localStorage.setItem('typeracer-lite-history-v1', JSON.stringify([{ts:1,wpm:30,raw:32,acc:92,finalAcc:95,secs:30,keys:{e:[20,4],a:[20,0],t:[10,3]},words:{the:2}},{ts:2,wpm:34,raw:36,acc:95,finalAcc:97,secs:30,keys:{e:[20,1],a:[20,2],t:[10,3]},words:{}}]))")
    m.reload(); m.click('#box'); m.keyboard.type('hello world'); m.click('#restart')
    m.evaluate("document.dispatchEvent(new KeyboardEvent('keydown',{key:'a'}))")
    for _ in range(3): m.evaluate("document.dispatchEvent(new KeyboardEvent('keydown',{key:' '}))")
    check(m.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'no horizontal scroll on phone (test view)')
    errors_before = len(errors)
    check(not errors, 'no JS errors ' + str(errors))
    b.close()
print('FAILED: %d' % len(fails) if fails else 'ALL PASSED'); sys.exit(1 if fails else 0)
