"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { TextAreaField, TextField } from "@/components/shared/form-field";
import { SelectField } from "@/components/shared/select-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useHydrated } from "@/hooks/use-hydrated";
import { applyServerFieldErrors } from "@/lib/forms";

import { updateRestaurantSettings } from "../actions";
import { CURRENCY_OPTIONS, TIMEZONE_OPTIONS } from "../options";
import type { RestaurantSettings } from "../queries";
import {
  bpsToPercentString,
  type SettingsFormValues,
  type SettingsValues,
  settingsSchema,
} from "../schemas";

function toFormValues(r: RestaurantSettings): SettingsFormValues {
  return {
    name: r.name,
    legalName: r.legal_name ?? "",
    gstin: r.gstin ?? "",
    phone: r.phone ?? "",
    email: r.email ?? "",
    address: r.address ?? "",
    currency: r.currency as SettingsFormValues["currency"],
    timezone: r.timezone as SettingsFormValues["timezone"],
    taxRatePercent: bpsToPercentString(r.tax_rate_bps),
    serviceChargePercent: bpsToPercentString(r.service_charge_bps),
    invoicePrefix: r.invoice_prefix,
    receiptFooter: r.receipt_footer ?? "",
  };
}

export function SettingsForm({ restaurant }: { restaurant: RestaurantSettings }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const hydrated = useHydrated();
  const defaults = toFormValues(restaurant);
  const form = useForm<SettingsFormValues, unknown, SettingsValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: defaults,
  });
  const { errors, isDirty } = form.formState;
  // register() alone leaves inputs empty in the server-rendered HTML until hydration.
  const field = (name: Exclude<keyof SettingsFormValues, "currency" | "timezone">) => ({
    ...form.register(name),
    defaultValue: String(defaults[name] ?? ""),
  });

  const onSubmit = form.handleSubmit(() => {
    setFormError(null);
    const raw = form.getValues();
    startTransition(async () => {
      const result = await updateRestaurantSettings(raw);
      if (!result.ok) {
        if (!applyServerFieldErrors(form.setError, result.fieldErrors)) setFormError(result.error);
        toast.error(result.error);
        return;
      }
      form.reset(raw);
      toast.success("Settings saved");
      router.refresh();
    });
  });

  return (
    // Text typed into prefilled fields before hydration gets merged with the server value, so
    // the form stays disabled until React has taken over the inputs.
    <form onSubmit={onSubmit} noValidate data-hydrated={hydrated}>
      <fieldset disabled={!hydrated} className="m-0 min-w-0 space-y-6 border-0 p-0">
        {formError ? (
          <Alert variant="destructive">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>Restaurant profile</CardTitle>
            <CardDescription>Shown on invoices and receipts.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            <TextField label="Display name" error={errors.name?.message} {...field("name")} />
            <TextField
              label="Legal name"
              placeholder="Registered business name"
              error={errors.legalName?.message}
              {...field("legalName")}
            />
            <TextField
              label="GSTIN"
              className="uppercase"
              placeholder="29ABCDE1234F1Z5"
              error={errors.gstin?.message}
              {...field("gstin")}
            />
            <TextField label="Phone" type="tel" error={errors.phone?.message} {...field("phone")} />
            <TextField
              label="Contact email"
              type="email"
              error={errors.email?.message}
              {...field("email")}
            />
            <div className="sm:col-span-2">
              <TextAreaField
                label="Address"
                rows={2}
                error={errors.address?.message}
                {...field("address")}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Billing</CardTitle>
            <CardDescription>
              Applied to new bills. Existing invoices keep the rates they were issued with.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="GST rate (%)"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              max="100"
              error={errors.taxRatePercent?.message}
              {...field("taxRatePercent")}
            />
            <TextField
              label="Service charge (%)"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              max="100"
              description="Set to 0 to disable."
              error={errors.serviceChargePercent?.message}
              {...field("serviceChargePercent")}
            />
            <SelectField
              control={form.control}
              name="currency"
              label="Currency"
              options={CURRENCY_OPTIONS}
            />
            <SelectField
              control={form.control}
              name="timezone"
              label="Time zone"
              options={TIMEZONE_OPTIONS}
            />
            <TextField
              label="Invoice prefix"
              className="uppercase"
              description="Invoices are numbered like PREFIX-000123."
              error={errors.invoicePrefix?.message}
              {...field("invoicePrefix")}
            />
            <div className="sm:col-span-2">
              <TextAreaField
                label="Receipt footer"
                rows={2}
                placeholder="Thank you for dining with us!"
                error={errors.receiptFooter?.message}
                {...field("receiptFooter")}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-10"
            disabled={!isDirty || pending}
            onClick={() => form.reset()}
          >
            Discard changes
          </Button>
          <Button type="submit" size="lg" className="h-10" disabled={!isDirty || pending}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {pending ? "Saving…" : "Save settings"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
