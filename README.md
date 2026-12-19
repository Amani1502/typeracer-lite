# TypeRacer Lite

A typing-speed test that tells you **exactly what to fix**: your WPM, true accuracy, a keyboard heatmap of the keys you miss most, the words you misspell (and *how*), and a progress graph across tests.
Plain HTML, CSS and JavaScript. No install, no internet needed, no backend.

## Run it
Double-click `index.html`. (Or host the folder on GitHub Pages.) Use a real keyboard.

## How the numbers are calculated
| Metric | Definition |
|---|---|
| **WPM** | correctly typed characters (words typed exactly right + their spaces) / 5 / minutes |
| **Raw WPM** | every character typed / 5 / minutes (mistakes included) |
| **Accuracy** | correct key presses / all key presses. A mistake you fix with Backspace still counts, because you did press the wrong key |
| **Final text accuracy** | how many letters of the finished text are right after your corrections |

Skipping letters (pressing Space early) counts as a mistake on each skipped key.

## What it tells you
- **Keyboard heatmap**: per-key mistake rate (green = clean, red = trouble), for this test or your last 30 tests. Keys need 3+ presses to be coloured.
- **Mistake types**: swapped letters (`teh`), wrong letter, missing letter, extra letter, word cut short - with the exact keys involved ("you typed `x` instead of `y`").
- **Corrected mistakes** are listed too ("hit `x` instead of `h` but fixed it").
- **Keys, mix-ups and slow words**: your worst keys with the finger that types them, the most common key mix-up, slowest keys (ms between presses) and slowest correctly-typed words.
- **Improvement tracking**: compares your last 3 tests with the 3 before, key by key ("E: 30% -> 5% improving", "R: getting worse"), plus WPM/accuracy trend and graphs.
- **Practice my weak keys**: generates words that contain your weakest keys.
- History is stored in your browser only (`localStorage`); "Clear history" deletes it.

## Tests
```
node --test tests/          # 18 tests for the engine (WPM, accuracy, classification, history)
python3 tests/ui_test.py    # 24 browser checks, types a real test with Playwright
```

## Limits
Lowercase words only (no capitals/punctuation yet); desktop keyboards only.
