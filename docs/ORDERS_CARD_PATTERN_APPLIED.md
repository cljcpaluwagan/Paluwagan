# Approved Orders Card Pattern Applied

Applied the user's latest approved card pattern to the Orders list.

Each order card now keeps the same structure across all statuses:
1. Order code + status badge
2. Customer name
3. Mobile number (tap to call)
4. Schedule date and time
5. Ordered items and quantities
6. `View Details` action
7. Status-dependent second action label (`Accept Order`, `Update Status`, or `View Details`)

Removed from the compact list card: payment status, total amount, and schedule request/negotiation labels. These details remain accessible through the existing Order Details screen.

The food thumbnail remains as shown in the approved reference. Existing navigation, order/status/payment/scheduling logic and repository calls were not modified.
