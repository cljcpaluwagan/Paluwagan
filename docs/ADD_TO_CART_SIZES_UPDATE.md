# Add-to-Cart popup + size cart list update

- `src/client/Home.tsx`: new `AddSheet` popup (size chips with prices, quantity, "Add More Items" multi-select of other sizes, total, Add to Cart). Add button on dish cards now opens it.
- `src/client/Checkout.tsx`: cart list shows size tag, price each, line total; stepper min 1; trash removes the line; subtotal shows item count.
- `src/admin/MenuSets.tsx`: new size set defaults now include Extra Large.

No database, order, payment or scheduling logic changed. Prices per size are set in Admin > Menu > dish with sizes.

- `src/admin/MenuPage.tsx` + `MenuSets.tsx`: single dishes now have an "Add sizes (Small / Medium / Large…)" button in Edit dish. It opens the size sheet pre-filled with the dish; the dish becomes the first size (same id, so its recipe/costing is kept) and the other sizes are added.

- `src/admin/MenuPage.tsx`: Admin Menu list shows ONE card per dish with sizes (a list of Small/Medium/Large… with price and pax). Pencil opens the size sheet; trash deletes all sizes (with confirm); ON/SOLD OUT toggles all sizes. Single dishes and packages keep their own cards.

## Play Protect "Harmful app blocked" fix (Client + Admin share this code)
- `scripts/patch-android-native.mjs`: no longer adds `REQUEST_INSTALL_PACKAGES` (and strips it if present).
- `src/lib/updater.ts`: `IN_APP_INSTALL = false` → "Update now" opens the APK link in the browser; the user taps Install.
- Still required on your side: set the permanent signing key (`bash scripts/make-debug-keystore.sh` → GitHub secret `DEBUG_KEYSTORE_BASE64`), bump `version`, push a new tag, and uninstall the old APKs once.

- `src/client/Home.tsx` (AddSheet): size chips no longer pile up items (the default 1 moves to the tapped size until you change a quantity); every size row has its own counter and shows the full size name; footer has Add to Cart (cart icon) and Buy Now (adds, then opens the cart/checkout).
- AddSheet: size-chip selection restored to the original behaviour (tap = select/add 1). Add to Cart and Buy Now buttons show a badge with the number of items to buy.

## Phone BACK button (Client + Admin)
- New `src/lib/backStack.ts` (`useBackClose`): every popup/sub-screen is a layer; BACK closes the topmost layer only (history API, no plugin).
- Wired into: all `Sheet` popups, the Add-to-Cart popup, Checkout steps (Payment → Schedule → Cart → closes), Client tabs/order detail/login screens, Admin tabs/More pages/order screen. With nothing open, BACK exits the app as before.

- `src/admin/MenuPage.tsx`: the New dish form has a "Sizes / Options" box (quick chips Small / Medium / Large / Extra Large / Box / Other, each with its own price and "good for"). If any option is added, Save creates a dish with sizes (one grouped card); the single price is not used.

- Options now include PCS: quick chips 1 pc / 3 pcs / 6 pcs / 12 pcs / 24 pcs / Box (plus "Other" for any name) in the New dish form and in the size sheet. Client popup label is "Select Size / Pcs".

- Size sheet: new rows left without a price are ignored on save (unused default Small/Medium/Large/Extra Large no longer block "Save sizes"). Existing sizes still must have a price.

- AddSheet: removed the top Quantity row for dishes with several sizes; each size chip now shows a red count badge (same number as its counter in the list). Dishes without sizes / single-size / packages keep a Quantity row so they still have a counter.

## Phone BACK button — native fix (supersedes the history-only approach inside the APK)
- `scripts/patch-android-native.mjs`: MainActivity now handles BACK natively and asks the web app `window.__eatmateBack()`; if a popup/screen was closed it stays in the app, otherwise the app exits.
- `src/lib/backStack.ts`: exposes `window.__eatmateBack`; in the APK it doesn't use browser history (browsers still do).
- Needs a NEW APK build (the patch runs during the GitHub build).

- Checkout cart step: the same dish in several sizes/pcs is ONE card (header with total, then a row per size with counter, line total and its own trash). Single dishes keep one card.
