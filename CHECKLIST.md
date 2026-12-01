# Buzzer project checklist

## Frontend demo

- [x] Set up Next.js App Router, TypeScript, Tailwind CSS, and npm with a lockfile.
- [x] Add shared button, card, badge, navigation, and theme styles.
- [x] Build the staff queue with ready and collected actions, counts, and a collected view.
- [x] Share demo state between tabs in the same browser and keep it across refreshes.
- [x] Document local setup, the demo walkthrough, and project conventions.
- [x] Add itemized orders, per-order QR codes, and mobile pickup tickets.
- [x] Add a shared Wi-Fi demo mode and simulated pickup alerts.
- [x] Add browser-local menu management with named sizes, prices, and optional product images.
- [x] Add saved product selection and live totals to order creation and editing.

## Verification

- [x] Type checking passes.
- [x] The production build exports the home, staff, and pickup ticket routes.
- [x] The Matcha and Iced latte tickets update independently across browser sessions in the shared demo.
- [x] The green ready screen appears automatically when the correct order is ready.
- [x] Verify the hosted ticket relay from Waiting to Ready to Collected in two separate browsers.
- [ ] Run the pickup check with a physical phone on the same Wi-Fi.
- [x] Verify desktop and 375px mobile layouts, keyboard focus, and collected orders.
- [x] Verify the ticket-themed landing page and staff queue, plus the green Ready and neutral Collected pickup ticket states.
- [x] Verify ready orders move above the waiting section and keep keyboard focus in Active orders.
- [x] Verify the heading, counts, and order lists fit inside one staff queue card on desktop and mobile.
- [x] Verify the staff queue’s waiting number stubs use #A4161A with readable light text, while customer waiting tickets stay pink.
- [x] Verify collected pickup tickets and staff number stubs both use #A8A29E with dark text.
- [x] Verify staff ticket stubs show “No.” above the padded order number in every order state.
- [x] Verify the homepage and staff page use the #F5F5F4 backdrop.
- [x] Verify the staff queue cards and dialog use #FAFAF9. Verify primary buttons use #008000 with #FAFAF9 text.
- [x] Verify the homepage, staff queue, and pickup ticket render without a navbar, and the homepage’s Open staff view link still opens the queue.
- [x] Verify the supplied coffee shop mark is the only logo above the homepage and staff queue and renders about 48px wide.
- [x] Verify the staff queue is centered directly on the light gray page, with a 1040px desktop width cap and responsive side gutters. The standalone logo, metric grid, divider, and ticket rows align to the same column.
- [x] Verify waiting, ready, and collected staff tickets use the larger number and taller row styling, with perforations and active timers intact.
- [x] Verify the shared demo serves the SVG favicon with its correct media type.
- [x] Verify that opening the customer QR link replaces the QR with an in-dialog confirmation before closing. Staff previews and QR links from an earlier dialog leave the current dialog open.
- [x] Verify the off-white dashed perforation sits 2px inside the colored number stub.
- [x] Verify staff tickets of different heights and customer pickup tickets use whole, fixed-size scallops at normal zoom.
- [x] Verify the 4px staff seam notches have a smooth outline and the off-white dashes stop short of both cutouts.
- [x] Verify staff timers persist after refresh in both demo modes and disappear on collection.
- [x] Verify elapsed waiting time updates every second and a new timer starts when staff mark the order ready.
- [x] Verify the Ready for pickup and Waiting orders headings appear without horizontal lines.
- [x] Verify waiting and ready rows show timers and omit notes on desktop and mobile. Notes remain available in Order details and Pickup QR. Item summaries appear in Details, the QR dialog, and the customer ticket.
- [x] Verify the smaller notepad uses a 128px image box on narrow phones and 144px on larger screens. Verify New order opens the form and the empty state returns after the last active order is collected.
- [x] Verify collected rows show the ticket number, QR icon, and Details, with items, notes, and status available in the Details dialog.
- [x] Verify the sort icon fits beside both tabs on narrow portrait screens and the text dropdown appears on landscape phones and tablets. Verify the menu fits, both choices work, and the selected sort survives rotation.
- [x] Verify Notify shows the large ready message. Verify Collected updates the customer stub and moves the staff ticket to Collected orders.
- [x] Verify the QR icon opens the pickup dialog and Notify and Collected have matching dimensions.
- [x] Verify the Details button sits between the QR icon and Notify or Collected, opens Order details, and offers editing only for waiting orders.
- [x] Verify both New order buttons and Add item are text-only, and staff can add items when creating an order or editing it from Details.
- [x] Verify the New order, Order details, and Pickup QR dialogs fit narrow phone screens, the QR stays square, and order creation, editing, and pickup status updates still work in the local demo.
- [x] Verify edits preserve the order number and timer, reject stale saves, and show updated items on the original live pickup link in the shared demo and a local hosted-mode test.
- [x] Verify menu creation, editing, deletion, and optional image persistence after a refresh in a 375px browser viewport.
- [x] Verify a multi-item menu order with notes, a live total, and saved prices after editing the catalog.
- [x] Verify uploaded photos and the no-photo placeholder in the order picker, visible size prices, keyboard size selection, and switching products. Check the dialogs on desktop and at 375px.
- [x] Verify that an eight-item order shows one editor at a time, pins the total and actions, and supports editing and removing compact rows on desktop and in portrait and landscape mobile layouts.
- [x] Decode the menu order QR and verify the confirmation, Notify alert, and Collected in a separate browser session on the local demo.
- [x] Verify the mobile pickup receipt fills the viewport and shows the perforated status stub. Verify older links and unpriced items still display.
- [x] Verify the pink waiting ticket shows a smaller cafe logo, bolder ticket number, and compact rows with size abbreviations in the middle and quantities on the right.
- [x] Verify the logo blends into the pickup ticket, the main and stub numbers are larger, and the item rows sit lower with less space between them.
- [x] Verify the taller pickup number has an 8px downward offset beneath the semibold, condensed Your number label. The item list sits slightly lower and the tear-off stub shows just the digits.
- [x] Verify Caramel Machiatto fits on one line at 320px.
- [x] Verify the Ready headline fits on two centered lines at 320px and 375px. The order details sit above the numbered stub and its pickup instructions.
- [x] Verify the Collected headline and subheadline match Ready typography at 320px and 375px. The subheadline reads Thank you! Enjoy your order. The numbered stub shows Pickup complete and See you next time!
- [x] Verify the same tear-off motion plays once for each live transition from Waiting to Ready and Ready to Collected. Verify reduced-motion settings and direct links show the ticket immediately.
- [x] Verify Enable alert spans the waiting QR ticket above the tear-off line at 320px, 375px, and 414px. Verify a touchscreen tap prepares audio and replaces the button with plain Alert enabled text.
- [x] Verify in Chrome that the matching Notify starts a repeating three-beep pattern with a short pause between groups and refreshes vibration requests on an enabled ticket. Verify the alert pauses while hidden, resumes if still Ready, and stops at Collected. Verify the staff preview stays quiet and the Ready and Collected screens work with the alert off or unsupported.
- [x] Verify I’m coming sits above the Ready ticket tear-off line at 320px, 375px, and 414px. Tapping it replaces the button with plain On my way text, silences that ticket even after returning to it, and keeps the order Ready for staff. Verify Collected still silences another open ticket for the same order.
- [x] Verify Alert enabled and On my way match the pickup-counter instruction’s font size, weight, and line height.
- [x] Verify a single Enable alert button arms sound and supported vibration. Verify Notify starts both, and I’m coming and Collected stop both.
- [x] Verify in Chrome that the enable tap starts a silent audio source and the beeps work with prefixed Web Audio and no vibration API.
- [x] Verify the simulated iPhone ticket can enable audio when Web Audio is unavailable. A stalled media start returns to Enable alert, and a second tap prepares a fresh player that starts the beeps on Notify and stops on I’m coming.
- [x] Verify with a simulated iPhone audio session that audio switches to media playback only during the Ready beeps and restores the previous session type on I’m coming or Collected.
- [ ] Verify the audible QR pickup flow in Safari on a physical iPhone with the Silent switch on, including returning to the ticket after switching apps.
- [x] Verify the hosted Web Push demo flow with simulated Apple delivery, from Home Screen ticket entry and notification opt-in through Notify, Collected, and notification click routing.
- [x] Verify a regular iPhone browser QR ticket skips the Home Screen prompt and automatically shows Ready and Collected.
- [x] Configure VAPID keys on Vercel and verify the production endpoint exposes the public key.
- [ ] Verify Web Push and Silent-mode vibration in the Home Screen app on a physical iPhone.
- [ ] Verify the repeating beeps and supported vibration on physical phones.

## Later phases

- [ ] Define the backend API contract with the backend developer before integration.
- [ ] Define the shared catalog, authoritative pricing, and future POS integration with the backend developer.
- [ ] Connect a hosted shared database and add staff authentication.
