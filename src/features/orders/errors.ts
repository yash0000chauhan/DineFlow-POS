/** User-facing text for the machine-readable errors raised by the order database functions. */
const ORDER_ERRORS: Record<string, string> = {
  not_authenticated: "Your session has expired. Please sign in again.",
  forbidden: "You do not have permission to change orders.",
  order_not_found: "This order no longer exists.",
  order_finalized: "This order is already billed, paid or cancelled and can no longer be changed.",
  table_occupied: "That table already has an active order. Open it from Tables instead.",
  table_unavailable: "That table is not available.",
  table_required: "Choose a table for dine-in orders.",
  table_not_allowed: "Only dine-in orders can use a table.",
  type_required: "Choose an order type.",
  customer_required: "Delivery orders need a customer name, phone number and address.",
  invalid_phone: "Enter a valid phone number.",
  invalid_guests: "Guests must be between 1 and 100.",
  invalid_quantity: "Quantities must be whole numbers from 1 to 99.",
  invalid_notes: "Item notes must be 200 characters or fewer.",
  invalid_lines: "The order contains invalid items. Refresh and try again.",
  invalid_action: "Unsupported order action.",
  missing_request_id: "The request could not be identified. Please try again.",
  item_unavailable: "One or more items are no longer available. The menu has been refreshed.",
  empty_order: "Add at least one item to the order.",
  manager_required: "Only an owner or manager can cancel food already sent to the kitchen.",
  reason_required: "Enter a reason of at least 3 characters.",
  last_item: "This is the only item left. Cancel the whole order instead.",
  item_already_cancelled: "This item is already cancelled.",
  item_not_found: "This item no longer exists.",
};

export function orderErrorMessage(
  message: string | undefined,
  fallback = "Could not update the order. Please try again.",
): string {
  return (message && ORDER_ERRORS[message]) || fallback;
}

export function isKnownOrderError(message: string | undefined): boolean {
  return Boolean(message && message in ORDER_ERRORS);
}
