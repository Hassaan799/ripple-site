# Ripple website

Static site for Ripple, published with GitHub Pages at
https://hassaan799.github.io/ripple-site/. Plain HTML and CSS, no build step.

- `assets/style.css`: every page. `assets/home.css`: the home page on top of it.
- `assets/glass.js`: the live wallpaper under "Swap the cover for glass" (Blob, Glass bars, the three backgrounds).
- `assets/lyrics.js`: the eight lyric looks under "Choose how the words arrive", drawn over the sample song the visitor picked. Its fonts (Nunito, Tilt Neon, Barlow Condensed) are in `assets/fonts/`, all under the Open Font License.
  Show only features that are in the released app, and check the wording against it.
- `assets/home.js`: the home page scene. Scrolling moves into the photographed MacBook's
  screen, through five lines of lyrics, to the lock screen and back out. The timeline is
  described above `draw()`; the three made-up songs and their colours are in `SONGS`.
- `assets/fonts/inter.woff2`: Inter (SIL Open Font License), for visitors without San Francisco.

## Before every publish

```sh
python3 scripts/check.py
```

It must print `OK`. It fails on broken links, root-absolute paths (the site lives
under `/ripple-site/`, so links must be relative), anything loaded from another
server (no remote fonts, analytics or CDNs — this keeps the site cookie-free), images
without alt text, and unfilled owner details (`[[OWNER-…]]`). Use `--draft` while
details are still missing. `python3 -m unittest scripts/test_check.py` tests the checker.

Publish by committing and pushing `main`; GitHub Pages updates within a few minutes.

## Switching on Buy and Download

Before switching on checkout, confirm in Stripe that Managed Payments is on (the site
names Stripe as reseller and merchant of record), that prices are **tax-inclusive** (the site
says "Prices include VAT where applicable"), and that each Payment Link redirects to
`thanks.html?session_id={CHECKOUT_SESSION_ID}`. `thanks.html` asks the licence server at
`https://ripple-license.vercel.app/api/claim` for the key (see `server/README.md` in the app repo).

Until checkout and a notarized download exist, these are disabled
`<a class="button is-soon" aria-disabled="true">` elements in `index.html`
(hero download button and both prices). To switch one on: add
`href="<URL>"`, remove `is-soon` and `aria-disabled`, and change the text
("Download for Mac", "Start monthly", "Start yearly").

## Owner details

Name, address and email appear in `impressum.html`, `contact.html`,
`privacy.html`, `refund.html` and `terms.html`. Search for the email to change it everywhere.

## Images

`scripts/make_images.py` rebuilds the photos, covers and icons in `assets/img/`. The
MacBook photo (NHN) and the covers (Craig Melville, Alexander X., Rod Long) are free for
commercial use under the Unsplash License. `og.png`, the share image, is a 1200 x 630
screenshot of the top of the home page.

- Apple only allows a real photo of a Mac here, never a drawing or Apple's own pictures.
  Keep the trademark line in the footer.
- Never use real album art, real lyrics, or a screenshot that shows someone's desktop.
- If the photo changes, update its crop and screen corners in both `make_images.py` and `home.js`.
- The screens are simulated. When real captures of Ripple replace them, change the line in
  the home page footer.

## Changing styles or the script

Pages load `assets/style.css?v=N`; the home page also loads `assets/home.css?v=N`, `assets/glass.js?v=N`, `assets/lyrics.js?v=N` and `assets/home.js?v=N`. After editing one of them,
bump the number in every page (e.g. `sed -i '' 's/style.css?v=1/style.css?v=2/' *.html`)
so returning visitors don't keep a cached old copy.
