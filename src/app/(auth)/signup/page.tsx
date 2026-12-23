import type { Metadata } from "next";
import Link from "next/link";

import { BackendNotConfigured } from "@/components/shared/backend-not-configured";
import { SignupForm } from "@/features/auth/components/signup-form";
import { readPublicEnv } from "@/lib/env";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
        <p className="text-muted-foreground text-sm">
          Set up DineFlow for your restaurant in a couple of minutes.
        </p>
      </div>
      {readPublicEnv().ok ? <SignupForm /> : <BackendNotConfigured />}
      <p className="text-muted-foreground text-center text-sm">
        Already have an account?{" "}
        <Link href="/login" className="text-primary font-medium hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
