import type { z } from "zod";

import { type ActionResult, fail } from "@/lib/action-result";

/** Parses untrusted input; on failure returns an ActionResult with per-field messages. */
export function parseInput<T extends z.ZodType>(
  schema: T,
  input: unknown,
): { ok: true; data: z.infer<T> } | { ok: false; result: ActionResult<never> } {
  const parsed = schema.safeParse(input);
  if (parsed.success) return { ok: true, data: parsed.data };

  const fieldErrors: Record<string, string[]> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.join(".") || "form";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return { ok: false, result: fail("Please correct the highlighted fields.", fieldErrors) };
}
