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
import { applyServerFieldErrors } from "@/lib/forms";

import { createRestaurant } from "../actions";
import { CURRENCY_OPTIONS } from "../options";
import { type OnboardingFormValues, type OnboardingValues, onboardingSchema } from "../schemas";

export function OnboardingForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<OnboardingFormValues, unknown, OnboardingValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      name: "",
      phone: "",
      address: "",
      gstin: "",
      taxRatePercent: "5",
      currency: "INR",
    },
  });
  const { errors } = form.formState;

  // The server re-parses the raw form input with the same schema, so send input values, not the
  // transformed output (which would convert percentages to basis points twice).
  const onSubmit = form.handleSubmit(() => {
    setFormError(null);
    const raw = form.getValues();
    startTransition(async () => {
      const result = await createRestaurant(raw);
      if (!result.ok) {
        if (!applyServerFieldErrors(form.setError, result.fieldErrors)) setFormError(result.error);
        return;
      }
      toast.success("Restaurant created");
      router.replace(result.data.redirectTo);
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError ? (
        <Alert variant="destructive">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}
      <TextField
        label="Restaurant name"
        placeholder="Spice Route Bistro"
        error={errors.name?.message}
        {...form.register("name")}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Phone"
          type="tel"
          autoComplete="tel"
          placeholder="+91 80 4000 1234"
          error={errors.phone?.message}
          {...form.register("phone")}
        />
        <TextField
          label="GSTIN (optional)"
          placeholder="29ABCDE1234F1Z5"
          className="uppercase"
          error={errors.gstin?.message}
          {...form.register("gstin")}
        />
      </div>
      <TextAreaField
        label="Address"
        rows={2}
        placeholder="Street, area, city, PIN"
        error={errors.address?.message}
        {...form.register("address")}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="GST rate (%)"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          max="100"
          description="5% is standard for most restaurants."
          error={errors.taxRatePercent?.message}
          defaultValue="5"
          {...form.register("taxRatePercent")}
        />
        <SelectField
          control={form.control}
          name="currency"
          label="Currency"
          options={CURRENCY_OPTIONS}
        />
      </div>
      <Button type="submit" size="lg" className="h-10 w-full" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {pending ? "Creating restaurant…" : "Create restaurant"}
      </Button>
    </form>
  );
}
