"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, MailCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { TextField } from "@/components/shared/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { applyServerFieldErrors } from "@/lib/forms";

import { signUp } from "../actions";
import { type SignupInput, signupSchema } from "../schemas";
import { PasswordField } from "./password-input";

export function SignupForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: { fullName: "", email: "", password: "", confirmPassword: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      const result = await signUp(values);
      if (!result.ok) {
        if (!applyServerFieldErrors(form.setError, result.fieldErrors)) setFormError(result.error);
        return;
      }
      if (result.data.status === "signed_in") {
        toast.success("Account created");
        router.replace(result.data.redirectTo);
        return;
      }
      setSentTo(values.email);
    });
  });

  if (sentTo) {
    return (
      <div className="bg-card space-y-4 rounded-xl border p-6 text-center" role="status">
        <span className="bg-accent text-accent-foreground mx-auto flex size-11 items-center justify-center rounded-full">
          <MailCheck className="size-5" aria-hidden />
        </span>
        <h2 className="text-lg font-semibold">Check your email</h2>
        <p className="text-muted-foreground text-sm">
          If <strong className="text-foreground">{sentTo}</strong> can be registered, we&apos;ve
          sent a confirmation link to it. Open the link to activate your account and set up your
          restaurant.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError ? (
        <Alert variant="destructive">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}
      <TextField
        label="Full name"
        autoComplete="name"
        placeholder="Aarav Mehta"
        error={errors.fullName?.message}
        {...form.register("fullName")}
      />
      <TextField
        label="Work email"
        type="email"
        autoComplete="email"
        placeholder="you@restaurant.com"
        error={errors.email?.message}
        {...form.register("email")}
      />
      <PasswordField
        label="Password"
        autoComplete="new-password"
        description="At least 8 characters, including a letter and a number."
        error={errors.password?.message}
        {...form.register("password")}
      />
      <PasswordField
        label="Confirm password"
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
        {...form.register("confirmPassword")}
      />
      <Button type="submit" size="lg" className="h-10 w-full" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
