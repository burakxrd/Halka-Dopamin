# Halka web UI rules

These rules load whenever you work in `web/`. They come from the UI/UX audits in `docs/ui-ux/BULGULAR.md`: every rule below exists because the code broke it at least once. Product intent, tone and the word list are in `PRODUCT.md`; read it before you write any user-facing text.

## Before you change a screen

1. Open `docs/ui-ux/BULGULAR.md` and read the open findings for the files you touch. Fix the ones in your way only if the task allows; otherwise do not make them worse.
2. If your change fixes a finding, set its status to `Düzeltildi (YYYY-MM-DD, #PR)` in the same PR.
3. If you find a new problem you will not fix, add it to `BULGULAR.md` with the next free ID of its area instead of leaving it silent.

The current look is flat or glass, each in light and dark (four looks, `theme.css`). A notebook-paper look is under consideration (see `PRODUCT.md`); do not start it inside a feature PR.

## Rules

Each rule has an ID. Findings in `BULGULAR.md` point to these IDs.

**UI-01 Tokens only.** Colors, font sizes, spacing, radii and z-index come from `theme.css` tokens (`--fs-*` minimum 12px, `--sp-*`, color tokens). No hex/rgb literals and no px font sizes in JSX or feature CSS. If a value is missing, add a token with light and dark values; do not write a literal. Keep layout in CSS classes, not inline `style` objects. Define each CSS class once; edit the original rule instead of appending an override, and delete unused selectors in the same PR.

**UI-02 Contrast in all four looks.** Text 4.5:1 (3:1 only for ≥18.66px bold), icons, focus rings and status dots 3:1, measured against the surface they actually sit on (an inverted tab bar is its own surface). `--red` is for fills and icons only; red text uses `--red-text`; destructive buttons use `.btn-danger`. When the background is a user-chosen color, compute the foreground (dark on light colors) instead of always using white.

**UI-03 Never color alone.** A status (done, easy version, missed, mood, owner) also has a shape or text and an accessible name.

**UI-04 Hit area ≥44×44.** Every tappable element, including inline links, chips, segments, steppers and chart marks. Keep the look small if needed and grow the hit area with `::after` (see `.chip::after`). Never override a shared `min-height` with a smaller inline value. A settings row with a switch toggles when the whole row is tapped.

**UI-05 Shared components first.** Before writing a component inside a feature, look in `web/src/ui/`. If two features need it, it moves to `ui/` and the copies are deleted. The only ways to do these things:
- Bottom sheet: `Sheet`. Pass `action` explicitly. "Vazgeç" when the sheet holds input it does not save on close, "Kapat" for read-only sheets, "Bitti" only when that button saves. Do not show a grabber unless drag-to-close works.
- Destructive confirmation: `ConfirmSheet` from `ui/components.jsx` (busy label, error stays in the sheet, `disabled` while a required field is empty), danger button `.btn-danger`.
- Text input: `Field` / `PasswordField` with a visible label. Placeholders hold examples only. No bare `.input-plain`.
- Errors: `Alert` (or one shared `ErrorText`) with `role="alert"` and `--red-text`. No local `ErrorText` copies.
- Choice groups: one shared `Segmented` / chip group: `role="radiogroup"`, labelled by its visible caption, `aria-checked` on options, a visible disabled state.
- Icons: `<Sf name>` only. No Unicode glyphs or emoji as icons (✕, ×, ♞, ⚡). Add a missing symbol to `sf.jsx`.
- Date and time: `DateTimeField` (one field, Turkish text, the device's own picker; `timeOnly` for a time). `DateSelect` / `TimeSelect` remain only where a field must be clearable or limited to 5-minute steps, until they move to `DateTimeField`. Never show a raw `datetime-local`, `date` or `time` input. Numbers typed by users: `parseNumber` from `core/number.js`.
- Copy-to-clipboard, share, confirm: one shared component each.

**UI-06 Every data view has four states.** Loading (skeleton), empty, error with a retry button in place, and loaded. Never render unknown data as zero, "Yok" or "off". On a retry or a later page load, keep content already shown and ignore stale responses. Do not render an editable form before its data has loaded.

**UI-07 Honest feedback.** Every async button shows a busy label and blocks repeat taps. Show success only after the server or the platform confirmed it (a file actually saved, a share actually done). Toggles change at once and roll back with a message on failure; never revert UI silently. Errors stay on screen next to the control that caused them; they never go only into an auto-dismissing toast. A toast with "Geri Al" stays at least 8 s, pauses while focused or touched, and never covers an open sheet or action bar. Live regions are mounted (empty) before they announce.

**UI-08 Never lose what the user typed.** Closing a sheet or page with unsaved input asks first or keeps a draft. Going back inside a multi-step flow keeps the fields filled. A link that leaves a form (legal text, help) opens on top of it or keeps a draft. Shortcuts (idea chips, templates) never overwrite non-empty input without asking or offering undo. Tapping the already-selected option changes nothing.

**UI-09 Destructive actions.** Confirm with a sheet that names everything that will be lost (data, payments, licence codes, groups the user manages) and offers the backup action inline. Prefer undo over confirm for reversible actions. In wellbeing features a setback is a restart that keeps past effort, not a delete.

**UI-10 Navigation.** Back and close return to where the user came from (history or `location.state.from`); a hardcoded parent is only the fallback for deep links, and detail pages compute that parent from their own data (for example a game's `circleId`). Every step of a multi-step flow (2FA code, onboarding) is in the URL or handled by the Android back button. Use `replace` for in-page state (selected day, filters) and for sibling links that would loop. Decide the destination before rendering; never render a screen and redirect away when data arrives. Never navigate from an async callback unless the starting screen is still mounted and untouched. After create/save, go to an explicit destination and show the confirmation there. Clear every timer on unmount. Open external files and links in a separate browser context, never in the app window.

**UI-11 Lists under the finger.** Never move a tapped row immediately (delay the reflow about 1 s or guard the next tap, like `NEXT_GUARD_MS`). Every drag-only action has a menu alternative ("Yukarı taşı / Aşağı taşı") and announces the new position.

**UI-12 Forms match the server.** Inputs allow exactly what the server accepts (integer vs decimal, range, length) so server validation errors are unreachable in normal use. Show limits and duplicates before the user builds a selection, not after submit. Derive a stepper's min, max and step from one source; never clamp a typed value silently. A submit button is disabled only with a visible reason next to it. Use `noValidate` with inline Turkish errors and focus the first invalid field. Enter in a non-final field moves to the next field (`enterKeyHint="next"`). One-time codes auto-submit at full length. Password fields set `autoCapitalize="none"`, `autoCorrect="off"`, `spellCheck={false}`. When asking the user to verify a value they typed (an email), show it unmasked.

**UI-13 Modules can be hidden, features are never lost.** Every feature that stores data or sends notifications has a permanent entry point that does not depend on a removable Today block (Profil › Uygulama, for example). A module that is off hides all its entry points, bells and copy; turning it off never deletes data and says so. Every module flag has a visible switch in one settings screen; feature screens may link there but never host a global toggle without saying "tüm gruplarda". Links into a feature check the same flag that renders it. Nothing on the Today dashboard is impossible to hide.

**UI-14 iOS first: native paths for device features.** The phone app is a Capacitor WKWebView, where many web APIs do not exist. Every device capability has an explicit native path under `Capacitor.isNativePlatform()`:
- Push: native push (APNs/FCM), not only Web Push. Never tell app users to "Ana Ekrana Ekle".
- Haptics: one `haptic(kind)` helper over Capacitor Haptics; never call `navigator.vibrate` directly.
- File export: Filesystem + Share; never rely on `<a download>` with a blob URL.
- Timers that must fire while backgrounded: local notifications.
- Camera, photos, notifications, Screen Time: the `Info.plist` usage string, in Turkish, ships in the same PR.
- Text size: font sizes in `rem` tied to the OS text size; text containers use `min-height`, not `height`. Test with large text at 375px.
- Safe areas: full-screen layers pad all four insets.
- CSS features newer than the iOS deployment target (`color-mix`, `:has`) get a plain fallback declaration first.
- User progress is stored on the account (or native storage), never only in WebView `localStorage`; if it must stay on the device, say so where it is entered.
Do not promise in copy what the platform cannot do ("telefonun titrer").
New native plugins are new dependencies: say why in the plan (root `CLAUDE.md`).

**UI-15 App-level timers and pending writes.** A timer that must fire at a deadline (focus session) lives in an app-level provider, not in a page, and its running state is visible outside that page. A write that failed or was interrupted is kept and retried on the next launch; it is never discarded without a confirmation that names what will be lost.

**UI-16 Screen reader and keyboard.** One `h1` per route; on navigation, move focus to it and update `document.title` ("Ekran · Halka"). Never put `aria-label` on an element whose visible text is the content. Repeated row controls have row-specific names ("Caner'in paylaşımı: seçenekler"). Never nest interactive elements or put a button inside `role="button"`. Status icons have state-specific names. Every animation and decorative delay respects reduced motion and can be skipped; every spinner has a text fallback. Never `outline: none` without an equal `:focus-visible` style. Tab bars show text labels for every tab.

**UI-17 Copy.** Turkish, written as full sentences to "sen"; the app speaks as "biz". Use the word list in `PRODUCT.md` (one word per concept: halka, seri, alışkanlık, kolay hali, grup, hatırlatıcı…). Titles and buttons in sentence case ("Tekrar dene", "Grup ekle"); uppercase section labels come from CSS, never from the string. One verb per action across a flow. Copy describes only behaviour that exists in code; anything not built is marked "yakında" and written in the future tense. Text that says "bugün" or "bu ay" follows the day or month being viewed. Derive repeated names (games, group-type words via `wordsFor()`) from one source. Write `›` for paths, `’` for suffix apostrophes, "e-posta" not "mail".

**UI-18 Wellbeing tone.** Never frame a missed day as failure or ask "neden yapamadın". No second-level countdowns, red urgency or streak counters unless the user opted in. New notification types default to off. Personal progress screens never rank or score other people; social data shows group totals and the user's own share. Nudges describe patterns without blame, and "Şimdi değil" brings the item back later. Bad news appears as a calm, dismissible card, not a full-screen interruption.

**UI-19 Permissions.** Ask for an OS permission only after an in-app explanation of what the user gets, with an "İzin ver" button. Describe each state in its own words: not asked, denied, unsupported on this device, failed to set up.

**UI-20 Interruptions and layers.** Screens that measure or protect attention (focus session, focus test, onboarding, photo crop) are in one no-interrupt list that every popup checks. Stacking uses one `--z-*` scale. A blocking modal can always be dismissed locally, even offline; the server write follows in the background.

**UI-21 Session and launch.** "Session unknown" (network error, 5xx) is not "session invalid" (401): never send a user with a stored token to the login screen because a request failed. Every splash or blocking launch state has a timeout that turns into a message with "Tekrar dene". Every automatic sign-out says why on the screen the user lands on.

**UI-22 Access and purchases.** Every locked feature says how to get access. On iOS, unlocking paid features follows App Store purchase rules.

## Before you finish a `web/` change

- 375×667 with a 60-character single-word name and large text.
- All four looks: flat and glass, light and dark.
- Loading, empty, error and offline for every view you touched.
- VoiceOver basics: names of new controls, focus after navigation and after closing a sheet.
- Tap targets of new controls ≥44px.
- `BULGULAR.md` updated if you fixed or found something.
