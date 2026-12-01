# Orders card detail update

Applied the approved generated Orders card reference to `src/admin/Orders.tsx` and its styling in `src/index.css`.

The list cards now show:
- Menu photo (from the first ordered menu item; category placeholder when no photo is available)
- Order code and customer name
- Customer mobile number (tap to call)
- Delivery date and time
- Ordered item names and quantities
- Payment status and total
- View Details and status-specific navigation action
- Schedule negotiation/request badges when applicable

This update is UI-only. Existing order/status/payment/schedule logic and repository functions were not changed. The second action opens the existing Order Details screen, where the existing status actions remain.
