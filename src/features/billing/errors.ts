const MESSAGES: Record<string, string> = {
  not_authenticated: "Your session has expired. Please sign in again.",
  forbidden: "You don't have permission to take payments.",
  order_not_found: "This order no longer exists.",
  order_settled: "This order has already been paid.",
  order_cancelled: "This order was cancelled and can't be billed.",
  order_finalized: "This order can no longer be billed.",
  unsent_items:
    "Some items haven't been sent to the kitchen yet. Send or remove them in the POS before billing.",
  empty_order: "There's nothing to bill on this order.",
  invalid_discount: "Enter a valid discount.",
  discount_exceeds_subtotal: "The discount can't be more than the subtotal.",
  discount_reason_required: "Add a short reason for the discount (3–120 characters).",
  payment_required: "Add a payment for the amount payable.",
  payment_mismatch: "Payments must add up exactly to the amount payable.",
  insufficient_cash: "Cash received is less than the cash amount.",
  invalid_payment: "The payment details are not valid.",
  invalid_payment_method: "Choose cash, UPI or card.",
  duplicate_payment_method: "Use each payment method only once.",
  invalid_payment_amount: "Enter a valid payment amount.",
  invalid_reference:
    "The reference is too long or looks like a card number. Use the last 4 digits or the approval code.",
  request_reused:
    "This checkout was already used for another order. Reload the page and try again.",
  missing_request_id: "Reload the page and try again.",
  counter_missing: "Invoice numbering isn't set up for this restaurant.",
};

export function billingErrorMessage(code: string): string {
  return (
    MESSAGES[code] ?? "The payment could not be recorded. Nothing was saved; please try again."
  );
}
