import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

/** Maps server-side Zod field errors onto React Hook Form fields; returns true if any were applied. */
export function applyServerFieldErrors<T extends FieldValues>(
  setError: UseFormSetError<T>,
  fieldErrors: Record<string, string[]> | undefined,
): boolean {
  if (!fieldErrors) return false;
  let applied = false;
  for (const [field, messages] of Object.entries(fieldErrors)) {
    const message = messages[0];
    if (!message || field === "form") continue;
    setError(field as Path<T>, { type: "server", message });
    applied = true;
  }
  return applied;
}
