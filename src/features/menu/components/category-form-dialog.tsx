"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { TextAreaField, TextField } from "@/components/shared/form-field";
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

import { createCategory, updateCategory } from "../actions";
import type { MenuCategory } from "../queries";
import { type CategoryFormValues, categoryInputSchema } from "../schemas";

export function CategoryFormDialog({
  open,
  onOpenChange,
  category,
  nextSortOrder,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: MenuCategory | null;
  nextSortOrder: number;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open ? (
          <CategoryForm
            key={category?.id ?? "new"}
            category={category}
            nextSortOrder={nextSortOrder}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CategoryForm({
  category,
  nextSortOrder,
  onDone,
}: {
  category: MenuCategory | null;
  nextSortOrder: number;
  onDone: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CategoryFormValues, unknown, unknown>({
    resolver: zodResolver(categoryInputSchema),
    defaultValues: {
      name: category?.name ?? "",
      description: category?.description ?? "",
      sortOrder: String(category?.sortOrder ?? nextSortOrder),
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(() => {
    setFormError(null);
    const raw = form.getValues();
    startTransition(async () => {
      const result = category
        ? await updateCategory({ ...raw, id: category.id })
        : await createCategory(raw);
      if (!result.ok) {
        if (!applyServerFieldErrors(form.setError, result.fieldErrors)) setFormError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(category ? "Category updated" : `Category "${raw.name}" created`);
      onDone();
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <DialogHeader>
        <DialogTitle>{category ? "Edit category" : "New category"}</DialogTitle>
        <DialogDescription>Categories group items on the menu and at the POS.</DialogDescription>
      </DialogHeader>
      {formError ? (
        <Alert variant="destructive">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}
      <TextField
        label="Category name"
        autoFocus
        error={errors.name?.message}
        {...form.register("name")}
      />
      <TextAreaField
        label="Description"
        rows={2}
        error={errors.description?.message}
        {...form.register("description")}
      />
      <TextField
        label="Display order"
        type="number"
        inputMode="numeric"
        min={0}
        max={999}
        description="Lower numbers appear first."
        error={errors.sortOrder?.message}
        {...form.register("sortOrder")}
      />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {category ? "Save changes" : "Create category"}
        </Button>
      </DialogFooter>
    </form>
  );
}
