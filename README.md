# NOCTIS® — Wear the Night

A single-file, scroll-driven clothing storefront with a passcode-protected **Studio** for editing the shop. Everything (HTML, CSS, JavaScript and the Syne / Instrument Serif / Manrope web fonts) lives inside **`index.html`** — double-click it to open in any modern browser. No build step, no server, no frameworks.

> **Internet note:** the demo product photos are hot-linked from Unsplash, so the default imagery needs a connection. Layout, fonts and every interaction work offline, and any photo you upload in the Studio is stored locally inside the browser.

---

## Studio (owner mode)

The storefront includes a built-in admin panel for non-technical edits.

**Open it three ways**

- Click **Studio login** in the footer.
- Add `#studio` to the address (e.g. `index.html#studio`).
- Press **Ctrl + Shift + A** anywhere on the page.

**Default passcode: `noctis-studio`** — change it immediately under **Data & access → Studio passcode** if you plan to use this seriously.

The unlock lasts for the current tab (`sessionStorage`) and is cleared by **Lock** or closing the tab.

### Products tab

- Add, duplicate, reorder (↑ / ↓), hide and delete pieces. Delete and reset use a two-step confirm.
- Edit name, price, compare-at price (shows a strike-through + “Save X%”), category/fabric, badge, sizes, colourway, description, alt text and image.
- **Preview image:** paste any direct image URL, or upload a file. Uploads are centre-cropped to 4:5, compressed to WebP (700 × 875) plus a small JPEG thumbnail, and saved locally.
- Mark one piece as **Featured** to sync it with the hero “Featured piece” card.
- New pieces start as **hidden drafts**; tick **Show on storefront** and save to publish.
- Changes go live immediately and are remembered in this browser.

### Storefront tab

- Announcement bar / footer status line (max 80 characters).
- Free-shipping threshold (`0` = always free).
- Featured hero piece.
- Promo code and discount percentage (`0%` disables the offer; codes are case-insensitive).
- Drop countdown — leave blank to hide it, or pick a local date/time; the hero switches to a closed message when it ends.

### Data & access tab

- **Export JSON** — downloads the full catalogue (products, images and settings) as a backup.
- **Import JSON** — restores an exported backup on this or another browser.
- **Change passcode** — stored as a SHA-256 hash (with an FNV-1a fallback), never as plain text.
- **Reset to defaults** — removes local edits and restores the original demo drop.

### Security caveat

This is a **static, front-end demo**. The passcode gate, hashes and session live entirely in the visitor's browser, so it keeps casual users out but is **not** real access control. Anyone with the file can read its source or clear local storage. For real staff accounts, server-side authentication and a database are required. Do not reuse an important password as the studio code.

---

## Storefront features

| Section | Effect |
| --- | --- |
| Preloader | Short 00 → 100 counter and lime progress bar, then a curtain reveal |
| Hero | Staggered entrance, parallax headline and portrait, cursor tilt, rotating badge, live drop countdown |
| Manifesto | Word-by-word highlight on scroll, parallax collage, count-up stats |
| The Drop | Pinned rail — vertical scroll drives the product track horizontally, with progress bar and live count |
| Quote / Lookbook | Parallax backdrop and asymmetric editorial grid |
| Big marquee | Oversized outline type that drifts with scroll |
| Reviews | Auto-scrolling testimonial marquee, pauses on hover |
| Newsletter | Inline validation and success state (front-end demo) |
| Footer | Giant outline wordmark, live status line, studio login, back-to-top |

Also included: sale pricing, quick view with size selection and quantity, slide-in cart with quantity controls and free-shipping progress, promo codes (`NIGHT10` = 10% off by default), toast notifications, keyboard focus trapping, mobile menu, `localStorage` persistence, cross-tab sync, and a full `prefers-reduced-motion` fallback.

### Performance

Scroll work runs through a single `requestAnimationFrame` loop with cached layout metrics (no per-frame `getBoundingClientRect`), offscreen sections pause their animations, and resize work is debounced. This keeps the pinned rail and parallax smooth without layout thrash.

---

## Customising

- **No code:** use the Studio for products, prices, images, promo, countdown and copy.
- **Defaults:** the catalogue and settings seed lives in the `<script type="application/json" id="catalog-data">` block inside `index.html`. Local Studio edits override it.
- **Colours & type:** the `:root` block in the main `<style id="app-css">` (`--accent: #d8ff3e`, `--bg: #0b0b0c`, …).
- **Copy:** headings, reviews, footer links and legal text are plain HTML.
- **Source copies:** `source/page.html`, `source/style.css` and `source/app.js` are readable copies of the three layers. `index.html` is the bundled single-file build; if you edit the source files you will need to re-inline them (or edit `index.html` directly).
- **Checkout / newsletter:** search for `checkoutBtn` and `newsForm` in the script to connect a real store or email provider.

### Storage keys

| Key | Where | Purpose |
| --- | --- | --- |
| `noctis-catalog-v1` | localStorage | Products + storefront settings override |
| `noctis-studio-auth-v1` | localStorage | Custom passcode hash (`{hash, fallback}`) |
| `noctis-studio-session` | sessionStorage | Unlocked studio session for this tab |
| `noctis-cart-v1` | localStorage | Bag contents |
| `noctis-promo-v1` | localStorage | Applied promo code |

Clearing site data restores the demo defaults (and the default passcode).

---

## Credits

- Photography: [Unsplash](https://unsplash.com) (hot-linked; replace with your own product shots in production).
- Typefaces: Syne, Instrument Serif, Manrope (Google Fonts, SIL Open Font License), embedded as base64 WOFF2.
- Brand, copy and reviews are fictional placeholder content for demo purposes.
