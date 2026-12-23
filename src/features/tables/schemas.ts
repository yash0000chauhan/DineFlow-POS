import { z } from "zod";

export const tableInputSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Table name is required")
    .max(20, "Table name must be 20 characters or fewer"),
  area: z.string().trim().min(1, "Area is required").max(40, "Area must be 40 characters or fewer"),
  capacity: z.coerce
    .number({ error: "Seats must be a number" })
    .int("Seats must be a whole number")
    .min(1, "At least 1 seat")
    .max(50, "At most 50 seats"),
  sortOrder: z.coerce
    .number({ error: "Display order must be a number" })
    .int("Display order must be a whole number")
    .min(0, "Display order cannot be negative")
    .max(999, "Display order must be 999 or less"),
});

export const updateTableSchema = tableInputSchema.extend({ id: z.uuid() });
export const setTableActiveSchema = z.object({ id: z.uuid(), active: z.boolean() });

export type TableFormValues = z.input<typeof tableInputSchema>;

export const TABLE_STATUS_FILTERS = ["all", "available", "occupied", "inactive"] as const;
export const tablesFilterSchema = z.object({
  q: z.string().trim().max(40).catch(""),
  area: z.string().trim().max(40).catch(""),
  status: z.enum(TABLE_STATUS_FILTERS).catch("all"),
});
export type TablesFilter = z.infer<typeof tablesFilterSchema>;
