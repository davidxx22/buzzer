# Buzzer

Buzzer is a demo for restaurant order pickup. Cashiers create orders and show a per-order QR code. Customers open their pickup ticket without signing in.

## Run locally

Use Node.js 20.9 or newer and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). To check the project and generate its static files, run the following commands. The build writes to `out/`.

```sh
npm run typecheck
npm run build
```

## Manage a demo menu

1. Open **Staff → Manage menu → Add product**. Enter a product name and at least one named size with a price in Philippine pesos. Add a JPEG, PNG, or WebP image up to 2 MB if you have one. Products without a photo show a placeholder.
2. Save the product. Use **Edit** to update sizes, prices, or the photo, and **Delete** to remove the product from the menu.
3. Open **New order**. Pick a product from the photo grid, tap a size to select its price, and enter the quantity. Use **Change** to reopen the grid for that line. Choose **Done** to collapse the item or **Add item** to start another. Select any compact row to edit it. The total and order actions stay visible as you scroll the items and notes. Choose **Custom item** to enter an item with no saved price. If the menu is empty, enter the item name directly. An order with custom items shows a menu subtotal for its priced lines.
4. Create the order and show its QR. **Details** shows the saved items and total. While waiting, you can change quantities or add menu items in **Edit order**. Existing items keep their saved prices unless you select a current menu product and size.

Menu products and images are saved in the browser’s IndexedDB and survive a refresh on the same device, browser profile, and site address. Localhost and the hosted site each have their own menu. Clearing site storage removes it. Staff on another device or browser use their own menu, including when the order queue is running in shared Wi-Fi mode.

### Backend handoff

- [Menu model](src/features/menu/model.ts) and [catalog store](src/features/menu/menu-store.ts) define the product ID, revision, display name, sized variants, and optional image blob. Each variant has its own ID, display name, and integer price in centavos.
- [Order model](src/features/queue/model.ts) stores the selected name, size, quantity, and a snapshot of the product ID, size ID, and unit price. Staff see saved prices in **Details**. Customer pickup tickets show item names, abbreviated sizes, and quantities.
- A future backend can replace the catalog store and validate product IDs and prices when accepting new orders. Shared menu storage, authentication, POS integration, and payments are outside this demo.

## Test on the hosted demo

Open Buzzer Staff, create an order, scan its QR with a phone, and open the link. The staff dialog replaces the QR with a confirmation for three seconds, then closes. Select **Enable alert** above the tear-off line on the waiting ticket. Once it reads **Alert enabled**, keep the ticket visible. When staff select **Notify** for that order, the ticket turns green and starts a repeating three-beep alert and vibration where supported. The hosted demo checks for updates every 2.5 seconds while visible. Tap **I’m coming** on the Ready ticket to silence the alert and replace the button with **On my way**. The ticket stays Ready until staff select **Collected**. [Buzzer Staff](https://buzzerrr.vercel.app/staff/)

The in-page alert pauses when the ticket is hidden and can resume when the ticket is visible, the order is still Ready, and the customer has yet to tap **I’m coming**. The acknowledgement applies only to that open ticket.

**Enable alert** turns on both sound and vibration where supported. Chrome on Android blocks webpage vibration in full **Silent** mode. To get vibration with the beeps muted, use **Vibrate** mode and turn down the phone’s media volume.

On iPhone, scan the QR and keep the browser ticket visible for the automatic Ready message. Tap **Enable alert** for the beeps. In browsers that support audio sessions, the Ready beeps use media volume and can play with the Silent switch on. Other iPhone browsers may need Silent mode off. Direct webpage vibration and lock-screen notifications are unavailable in the regular iPhone browser tab.

### Optional Web Push for an installed iPhone web app

Apple Web Push has no per-notification fee or paid Apple Developer Program requirement. The personal, non-commercial demo can run within the Vercel Hobby limits. The demo uses Vercel’s temporary cache for one opted-in iPhone per order. A subscription expires after 12 hours or is removed when the order notification is attempted or the order is collected.

1. In a local terminal, run `npx web-push generate-vapid-keys` once. In the Vercel project’s environment variables, save the resulting public and private keys as `BUZZER_PUSH_PUBLIC_KEY` and `BUZZER_PUSH_PRIVATE_KEY`. Set `BUZZER_PUSH_CONTACT` to a valid `mailto:` address for the operator. Keep the private key out of Git and redeploy for the settings to take effect.
2. For a Home Screen app test, create a new waiting order and open its QR on iPhone. Copy the pickup link from the address bar. On iOS 16.4 or later, the web app can be installed from Safari using **Share → Add to Home Screen**.
3. Open Buzzer from the Home Screen and paste the copied pickup link if prompted. Tap **Enable pickup notifications** on the waiting ticket and allow the system prompt. The separate **Enable alert** button prepares the in-page buzzer.
4. Lock the phone and select **Notify** in the staff queue. Check for one **Your order is ready** notification. Tapping it opens the corresponding ticket. iOS controls whether it vibrates, including in Silent mode. Check **Settings → Sounds & Haptics → Haptics → Play in Silent Mode** and the current Focus settings.

The Web Push alert does not repeat. **Collected** stops the in-page buzzer and clears any unsent subscription. An already delivered notification may stay in Notification Center. The local Wi-Fi demo uses the in-page alert.

The staff **Open ticket** button previews the ticket silently and leaves the dialog open. Each new QR display checks for a ticket opening for five minutes. The pickup link remains usable after that check ends.

When an open ticket advances from Waiting to Ready or Ready to Collected, the outgoing paper lifts away and the next ticket rises into view. Reduced-motion settings show the next ticket immediately.

The cashier’s browser keeps the order. Vercel’s temporary cache shares its status and items with the phone, so this demo needs no database. Reopen the QR from the ticket’s QR icon to publish the current order if a live link has expired.

Select **Details** beside the QR icon to see the items, quantities, and notes. While an order is waiting, **Edit order** lets staff add items, change quantities, or update notes. Saving keeps the same order number and waiting timer. Open live pickup tickets show the updated items. Once staff select **Notify**, the order is read-only.

Staff tickets show elapsed minutes and seconds while waiting. **Notify** starts a new timer for the time since the order became ready. Timers survive a refresh in both demo modes. Orders saved before timers were added get a timer the next time staff mark them ready.

## Test on a local Wi-Fi network

Use Node.js 24 for the shared demo. Run these commands from the project root.

```sh
npm run build
npm run demo:shared
```

Use a private Wi-Fi network and fictional orders. Connect both devices to that network. Open the printed Wi-Fi address on the cashier device so the QR contains an address the phone can reach.

1. In **Staff**, select **New order**. Create **#01** with one **Matcha coffee**, then **#02** with one **Iced latte**. Use **Add item** when an order includes more than one item.
2. Select the QR icon for **#01**, scan it with the phone camera, and open the link. Check that the staff dialog shows the confirmation in place of the QR and then closes. The phone should show ticket **01** and **Matcha coffee** with **1** on the right. Select **Enable alert**, check that the button becomes plain **Alert enabled** text, and keep the ticket visible.
3. Select **Notify** for **#02** first. The matcha ticket stays pink and keeps its waiting message.
4. Select **Notify** for **#01**. Check that the repeating three-beep alert and supported vibration start as soon as the ticket turns green. The ticket shows **Your order is ready.** and **Please pick it up at the counter**. The tear-off stub shows **01** and asks the customer to show this ticket at the pickup counter.
5. Tap **I’m coming** on the customer ticket. The alert stops and plain **On my way** text appears in place of the button. Check that staff can still see the order under **Ready for pickup**.
6. Select **Collected** in the staff queue after pickup. The ticket moves to **Collected orders**, and any alert that is still running stops. The customer sees **Order collected** and **Thank you! Enjoy your order**, with **Pickup complete** and **See you next time!** in the tear-off stub.

The shared demo saves orders in `.buzzer/orders.json` between restarts. Pickup numbers start at **#01** for a fresh queue.

Old Customer and Owner links open the Staff queue.

See [CHECKLIST.md](CHECKLIST.md) for progress and [AGENT.md](AGENT.md) for development conventions.
