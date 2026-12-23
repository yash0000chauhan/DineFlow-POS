"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { TextField } from "@/components/shared/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { applyServerFieldErrors } from "@/lib/forms";

import { createTable, updateTable } from "../actions";
import type { FloorTable } from "../queries";
import { type TableFormValues, tableInputSchema } from "../schemas";

export function TableFormDialog({
  open,
  onOpenChange,
  table,
  areas,
  nextSortOrder,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  table: FloorTable | null;
  areas: string[];
  nextSortOrder: number;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open ? (
          <TableForm
            key={table?.id ?? "new"}
            table={table}
            areas={areas}
            nextSortOrder={nextSortOrder}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function TableForm({
  table,
  areas,
  nextSortOrder,
  onDone,
}: {
  table: FloorTable | null;
  areas: string[];
  nextSortOrder: number;
  onDone: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<TableFormValues, unknown, unknown>({
    resolver: zodResolver(tableInputSchema),
    defaultValues: {
      label: table?.label ?? "",
      area: table?.area ?? areas[0] ?? "Main",
      capacity: String(table?.capacity ?? 4),
      sortOrder: String(table?.sortOrder ?? nextSortOrder),
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(() => {
    setFormError(null);
    const raw = form.getValues();
    startTransition(async () => {
      const result = table ? await updateTable({ ...raw, id: table.id }) : await createTable(raw);
      if (!result.ok) {
        if (!applyServerFieldErrors(form.setError, result.fieldErrors)) setFormError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(table ? `Table ${raw.label} updated` : `Table ${raw.label} added`);
      onDone();
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <DialogHeader>
        <DialogTitle>{table ? "Edit table" : "New table"}</DialogTitle>
        <DialogDescription>Table names must be unique within the restaurant.</DialogDescription>
      </DialogHeader>
      {formError ? (
        <Alert variant="destructive">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Table name"
          placeholder="T12"
          autoFocus
          error={errors.label?.message}
          {...form.register("label")}
        />
        <TextField
          label="Area"
          list="table-areas"
          placeholder="Main Dining"
          error={errors.area?.message}
          {...form.register("area")}
        />
        <datalist id="table-areas">
          {areas.map((a) => (
            <option key={a} value={a} />
          ))}
        </datalist>
        <TextField
          label="Seats"
          type="number"
          inputMode="numeric"
          min={1}
          max={50}
          error={errors.capacity?.message}
          {...form.register("capacity")}
        />
        <TextField
          label="Display order"
          type="number"
          inputMode="numeric"
          min={0}
          max={999}
          error={errors.sortOrder?.message}
          {...form.register("sortOrder")}
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {table ? "Save changes" : "Add table"}
        </Button>
      </DialogFooter>
    </form>
  );
}
