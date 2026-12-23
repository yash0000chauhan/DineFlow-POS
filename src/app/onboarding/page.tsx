import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { signOut } from "@/features/auth/actions";
import { OnboardingForm } from "@/features/restaurant/components/onboarding-form";
import { getMemberships, requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Set up your restaurant" };

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const user = await requireUser();
  const memberships = await getMemberships(user.id);
  const { new: addAnother } = await searchParams;
  if (memberships.length > 0 && addAnother !== "1") redirect("/dashboard");

  const firstName = user.fullName?.split(" ")[0];

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-card flex h-16 items-center justify-between border-b px-4 sm:px-6">
        <Logo />
        {memberships.length > 0 ? (
          <Button asChild variant="ghost">
            <Link href="/dashboard">Back to dashboard</Link>
          </Button>
        ) : (
          <form action={signOut}>
            <Button type="submit" variant="ghost">
              <LogOut className="size-4" aria-hidden />
              Sign out
            </Button>
          </form>
        )}
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center">
        <Card className="w-full max-w-xl">
          <CardHeader>
            <CardTitle>
              <h1 className="text-xl font-semibold tracking-tight">
                {memberships.length > 0
                  ? "Add another restaurant"
                  : `Welcome${firstName ? `, ${firstName}` : ""}! Let's set up your restaurant`}
              </h1>
            </CardTitle>
            <CardDescription>
              You will be the owner. You can change these details later in settings.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <OnboardingForm />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
