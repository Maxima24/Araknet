# Pitch deck source

`deck.html` is the designed version of `../pitch-deck.md`: 14 slides at 1280×720, in the
app's colours (from `frontend/src/app/globals.css`), with screenshots of the app in `assets/`.

**Before the final build,** set the three constants at the bottom of `deck.html`:
- `DEMO`: the public link
- `TEAM`: the team line
- `DOORS_CONFIRMED`: `true` since Dec 15, when the ways into CKB were proven on the live link
  (`evidence/browser-wallet.md`, `evidence/outside-node.md`). With `false`, slide 10 calls them "Next".

**Build the PDF** (macOS, from the repo root):

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new \
  --no-pdf-header-footer --allow-file-access-from-files \
  --print-to-pdf="$PWD/submission/pitch-deck.pdf" "file://$PWD/submission/deck/deck.html"
```

Each slide becomes one 16:9 page (960×540 pt). The page size comes from the `@page` rule in
`deck.html`.

**Pictures of the slides** are in `../slides/`: `slide-01.png` to `slide-14.png` (2560×1440) and
`overview.png`, all 14 on one sheet. They were made from `deck.html` with headless Chrome on Dec 16;
re-make them after changing the deck.
