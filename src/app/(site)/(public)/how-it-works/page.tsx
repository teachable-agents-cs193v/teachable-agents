import type { Metadata } from "next";
import { ExampleConversation } from "@/components/landing/ExampleConversation";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { START_TEACHING_HREF } from "@/components/landing/startTeachingHref";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/Eyebrow";
import { ArrowRightIcon } from "@/components/illustrations/Icons";
import { getCurrentUser } from "@/lib/auth/server";

export const metadata: Metadata = { title: "How it works" };

/**
 * The landing page's "How it works" and example conversation as a page of their
 * own. Public, like the landing page; it exists so logged-in students (who are
 * sent from the landing page to Home) can still reach them from the navigation.
 * The closing buttons fit whoever is reading: a student picks a lesson, a
 * visitor signs up.
 */
export default async function HowItWorksPage() {
  const user = await getCurrentUser();
  return (
    <>
      <section className="border-b border-sage bg-mint">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-14 sm:px-6">
          <Eyebrow tone="band">How it works</Eyebrow>
          <h1 className="type-h1 text-forest">What a session with Pip looks like.</h1>
          <p className="type-lead max-w-2xl text-muted">
            You pick a concept, explain it in your own words, and Pip asks the questions. Ten to fifteen minutes, no
            grades.
          </p>
        </div>
      </section>
      <HowItWorks />
      <ExampleConversation />
      <div className="mx-auto flex w-full max-w-6xl flex-wrap gap-3 px-4 pb-20 sm:px-6">
        {user ? (
          <>
            <Button href="/topics" size="lg">
              Pick a lesson
              <ArrowRightIcon className="size-5" />
            </Button>
            <Button href="/ai-data" variant="outline" size="lg">
              Your data and AI
            </Button>
          </>
        ) : (
          <>
            <Button href={START_TEACHING_HREF} size="lg">
              Start teaching
              <ArrowRightIcon className="size-5" />
            </Button>
            <Button href="/about" variant="outline" size="lg">
              About the project
            </Button>
          </>
        )}
      </div>
    </>
  );
}
