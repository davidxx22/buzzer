# Working on Buzzer

Buzzer is a restaurant queue and order pickup demo. Use fictional orders. The Vercel demo keeps orders in the cashier’s browser and shares live ticket statuses through a temporary cache. It can send opt-in iPhone Web Push using the same cache. The Wi-Fi demo uses a local shared service. Production backend integration, staff authentication, and SMS belong to later phases.

## Folder conventions

- `src/app` contains the routes, layout, and shared theme. Keep route files thin.
- `src/components/ui` contains reusable interface primitives. Use the theme tokens in `src/app/globals.css` for colors, focus, and status styling.
- `src/features/menu` contains product management, size and price validation, and the browser-local catalog store. Keep catalog persistence behind the store module.
- `src/features/queue` contains the staff and pickup ticket screens, typed model, and order store client. Keep order validation and status transitions in the typed model so the browser store and shared service use the same rules.
- `scripts/shared-demo.mjs` serves the static export and persists fictional orders on one Wi-Fi demo host.
- `api/ticket-status.mjs` publishes and reads temporary ticket statuses for the hosted demo.
- `pickup-push.mjs` sends a single Apple Web Push notification per order. Store subscriptions temporarily and keep the private VAPID key server-side. The pickup worker handles notification display and opens the matching ticket.
- Keep the QR flow in the browser. Offer the optional Web Push controls only in an already installed iPhone Home Screen app.

## Queue behavior

- Staff create waiting orders with their own pickup numbers and QR tickets. Staff move waiting tickets to `ready`, then `collected`. Repeat or stale actions leave the current state intact.
- The Wi-Fi demo serves statuses from shared storage. The hosted demo publishes the status when staff show a QR and before saving each later status change.
- Preserve keyboard access to queue actions and accessible announcements. Customer tickets share a scalloped background and a numbered tear-off stub that announces live updates. Enable alert on a waiting QR ticket prepares sound or vibration. The enabled buzzer starts as soon as the visible ticket receives Ready and repeats three quick beeps until the customer selects I’m coming, the ticket receives Collected, or the ticket is hidden. I’m coming silences only the open ticket and leaves order status under staff control.
- Use a single Enable alert action for both sound and supported vibration. Prepare the iPhone media player during that tap and reuse it for the Ready beeps. Other browsers prepare Web Audio. The phone’s sound mode and browser settings govern whether vibration reaches the device.
- On iPhone browsers with Audio Session support, use media playback only during the enabled Ready alert. Restore the previous session type when the alert stops.
- Keep the menu and its photos in browser storage. Save a name, size, and price snapshot on each menu order line so later catalog edits leave existing tickets intact. Customer pickup tickets display item names, size abbreviations, and quantities.

## Verify and resume

- Run `npm run typecheck` and `npm run build`, then follow the pickup walkthrough in [README.md](README.md).
- Keep [CHECKLIST.md](CHECKLIST.md) current. Mark a verification step complete when there is a passing result.
- After verifying Buzzer changes, commit and push them to the GitHub repository unless the user asks to keep them local.
- On **PAUSE**, stop development immediately. Use the current files and checklist as the handoff. On **CONTINUE**, inspect the current files and checklist, then resume from the first unfinished step.
