import type { Metadata } from "next";
import { Onboarding } from "@/components/onboarding/Onboarding";
import { safeNextPath } from "@/lib/auth/nextPath";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = { title: "Welcome" };

/**
 * The intro: the first screen after signing up (useAuthSubmit sends new
 * accounts here), and replayable from the profile. Full screen, like the
 * teaching workspace: no site nav, so nothing competes with the steps.
 */
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const user = await requireUser("/welcome");
  const { next } = await searchParams;
  return <Onboarding name={user.name} email={user.email} image={user.image} next={safeNextPath(typeof next === "string" ? next : undefined)} />;
}
