"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { TextAreaField, TextField } from "@/components/shared/form-field";
import { SelectField } from "@/components/shared/select-field";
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
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { applyServerFieldErrors } from "@/lib/forms";
import { minorToInput } from "@/lib/money";

import { createMenuItem, updateMenuItem } from "../actions";
import type { MenuCategory, MenuItem } from "../queries";
import { type MenuItemFormValues, menuItemInputSchema } from "../schemas";
import { ImageUpload } from "./image-upload";
import { VegMark } from "./veg-mark";

function defaults(item: MenuItem | null, categoryId: string | undefined): MenuItemFormValues {
  return {
    name: item?.name ?? "",
    description: item?.description ?? "",
    categoryId: item?.categoryId ?? categoryId ?? "",
    price: item ? minorToInput(item.price) : "",
    diet: item ? (item.isVeg ? "veg" : "non_veg") : "veg",
    isAvailable: item?.isAvailable ?? true,
    sku: item?.sku ?? "",
    imageUrl: item?.imageUrl ?? "",
  };
}

export function ItemFormDialog({
  open,
  onOpenChange,
  item,
  categories,
  defaultCategoryId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: MenuItem | null;
  categories: MenuCategory[];
  defaultCategoryId?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        {open ? (
          <ItemForm
            key={item?.id ?? "new"}
            item={item}
            categories={categories}
            defaultCategoryId={defaultCategoryId}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ItemForm({
  item,
  categories,
  defaultCategoryId,
  onDone,
}: {
  item: MenuItem | null;
  categories: MenuCategory[];
  defaultCategoryId?: string;
  onDone: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const activeCategories = categories.filter((c) => c.isActive || c.id === item?.categoryId);
  const fallbackCategory = defaultCategoryId ?? activeCategories.find((c) => c.isActive)?.id;
  const form = useForm<MenuItemFormValues, unknown, unknown>({
    resolver: zodResolver(menuItemInputSchema),
    defaultValues: defaults(item, fallbackCategory),
  });
  const { errors } = form.formState;
  const name = useWatch({ control: form.control, name: "name" });

  const onSubmit = form.handleSubmit(() => {
    setFormError(null);
    const raw = form.getValues();
    startTransition(async () => {
      const result = item
        ? await updateMenuItem({ ...raw, id: item.id })
        : await createMenuItem(raw);
      if (!result.ok) {
        if (!applyServerFieldErrors(form.setError, result.fieldErrors)) setFormError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(item ? `${raw.name} updated` : `${raw.name} added to the menu`);
      onDone();
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <DialogHeader>
        <DialogTitle>{item ? "Edit menu item" : "New menu item"}</DialogTitle>
        <DialogDescription>
          {item
            ? "Price changes apply to new orders only; past bills keep the price they were sold at."
            : "Add a dish or drink to the menu."}
        </DialogDescription>
      </DialogHeader>

      {formError ? (
        <Alert variant="destructive">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}

      <TextField
        label="Item name"
        autoFocus
        error={errors.name?.message}
        {...form.register("name")}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          control={form.control}
          name="categoryId"
          label="Category"
          options={activeCategories.map((c) => ({ value: c.id, label: c.name }))}
        />
        <TextField
          label="Price (₹)"
          inputMode="decimal"
          placeholder="249"
          error={errors.price?.message}
          {...form.register("price")}
        />
      </div>

      <Controller
        control={form.control}
        name="diet"
        render={({ field }) => (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Food type</legend>
            <RadioGroup value={field.value} onValueChange={field.onChange} className="flex gap-6">
              <Label className="flex items-center gap-2 font-normal">
                <RadioGroupItem value="veg" />
                <VegMark isVeg />
                Vegetarian
              </Label>
              <Label className="flex items-center gap-2 font-normal">
                <RadioGroupItem value="non_veg" />
                <VegMark isVeg={false} />
                Non-vegetarian
              </Label>
            </RadioGroup>
          </fieldset>
        )}
      />

      <TextAreaField
        label="Description"
        rows={2}
        placeholder="Short description shown to staff and on bills"
        error={errors.description?.message}
        {...form.register("description")}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="SKU (optional)"
          className="uppercase"
          error={errors.sku?.message}
          {...form.register("sku")}
        />
        <Controller
          control={form.control}
          name="isAvailable"
          render={({ field }) => (
            <div className="space-y-2">
              <span className="text-sm font-medium">Availability</span>
              <label className="flex h-9 items-center gap-3 text-sm">
                <Switch
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  aria-label="Available for ordering"
                />
                {field.value ? "Available for ordering" : "Sold out"}
              </label>
            </div>
          )}
        />
      </div>

      <Controller
        control={form.control}
        name="imageUrl"
        render={({ field }) => (
          <ImageUpload
            value={field.value}
            alt={name}
            onChange={(url) => field.onChange(url)}
            error={errors.imageUrl?.message}
          />
        )}
      />

      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {item ? "Save changes" : "Add item"}
        </Button>
      </DialogFooter>
    </form>
  );
}
