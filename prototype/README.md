# Browser prototype (stopped)

The first playable version of the flower patch, in JavaScript with three.js. Development has moved to [`../rust`](../rust/README.md). This is kept for reference.

Needs Node 20 or later:

```
npm ci
npm start              # build and open the desktop window
npm run dev            # or play in a browser
npm run package:win    # writes release/ThroughTheirEyes-win32-x64.zip
```

Controls are in [HOW_TO_PLAY.txt](HOW_TO_PLAY.txt) and on the pause screen. All of them can be remapped.

## Test

```
npm test                                # rules, movement, settings, blur maths
npm run build && npm run test:render    # vision, system and full playthrough in a browser
OUT=captures node tools/captures.mjs    # matched human and animal pictures from play
```

Browser tests need Playwright with Chromium. It is not in `package.json`.
