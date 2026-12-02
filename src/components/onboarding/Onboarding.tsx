"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LearnerAvatar } from "@/components/LearnerAvatar";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/Eyebrow";
import { DoodleBookOpen, DoodleLightbulb, DoodleQuestionBubble } from "@/components/illustrations/Doodles";
import { ArrowRightIcon } from "@/components/illustrations/Icons";
import { PipCustomizer } from "@/components/pip/PipCustomizer";
import { usePipLookSave } from "@/components/pip/usePipLookSave";
import { CARD, DETAILS_HREF } from "@/lib/aiData";
import { firstName } from "@/lib/auth/displayName";
import { parsePipLook } from "@/lib/pipLook";
import { cn } from "@/lib/utils";
import { PRACTICE_TURNS, PracticeChat } from "./PracticeChat";

const STEPS = ["Meet Pip", "Try it", "Your Pip", "Ready"] as const;
type Step = 0 | 1 | 2 | 3;

/** Two tips that hold for every lesson; each lesson adds its own on the Meet Pip screen. */
const TIPS = [
  "Lead with a concrete example before you state any definition. Pip follows examples better than rules.",
  "When Pip says something wrong, name the exact confusion instead of just saying “not quite”, then explain it another way.",
];

interface OnboardingProps {
  name: string;
  email: string;
  /** The account's current `image` (a saved look, or null for a brand-new account). */
  image: string | null;
  /** Where to go at the end (already checked with safeNextPath), or Home. */
  next?: string;
}

/**
 * The full-screen intro a student gets right after signing up (and can replay
 * from the profile): who Pip is, a three-turn practice lesson, customising
 * their Pip, and where their words go. Saving the look also marks the intro as
 * done on the account (src/lib/pipLook.ts), so a new device never repeats it.
 * Every step can be skipped.
 */
export function Onboarding({ name, email, image, next }: OnboardingProps) {
  const router = useRouter();
  const first = firstName(name, email);
  const [step, setStep] = useState<Step>(0);
  const [turns, setTurns] = useState(0);
  const [look, setLook] = useState(parsePipLook(image));
  const { save, saving, error } = usePipLookSave();
  const home = next ?? "/dashboard";

  const finish = () => router.push(home);
  const saveAndContinue = async () => {
    if (await save(look)) setStep(3);
  };

  return (
    <div className="flex min-h-screen flex-col bg-ivory">
      <header className="border-b border-line/70 bg-ivory/90">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Logo compact />
          <ol className="flex items-center gap-2" aria-label="Intro steps">
            {STEPS.map((label, i) => (
              <li key={label} className="flex items-center gap-2">
                <span
                  aria-current={i === step ? "step" : undefined}
                  className={cn(
                    "grid size-7 place-items-center rounded-full font-mono text-xs font-medium",
                    i < step && "bg-sage text-forest",
                    i === step && "bg-forest text-ivory",
                    i > step && "border border-line text-muted",
                  )}
                >
                  {i + 1}
                </span>
                <span className={cn("hidden text-sm sm:inline", i === step ? "font-medium text-forest" : "text-muted")}>{label}</span>
              </li>
            ))}
          </ol>
          <Button variant="ghost" size="sm" onClick={finish}>
            Skip intro
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-10 sm:px-6 lg:py-14">
        {step === 0 && (
          <section className="grid items-center gap-10 lg:grid-cols-[auto_1fr]" aria-labelledby="meet-title">
            <div className="grid size-56 place-items-center justify-self-center rounded-full bg-mint shadow-soft">
              <LearnerAvatar look={look} mood="happy" size={190} animated />
            </div>
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-3">
                <Eyebrow tone="band">Welcome, {first}</Eyebrow>
                <h1 id="meet-title" className="type-h1 text-forest">
                  Hi, I&rsquo;m Pip. You&rsquo;re going to teach me.
                </h1>
                <p className="type-lead max-w-2xl text-charcoal/85">
                  I&rsquo;m a student who starts every lesson with a few plausible wrong ideas, asks a lot of questions, and
                  only ends up believing what you manage to explain. I never grade you. The idea is that explaining
                  something to me shows you what you really understand.
                </p>
              </div>
              <ol className="grid gap-3 sm:grid-cols-3">
                {[
                  [DoodleBookOpen, "Pick a lesson", "A concept you half-know works best."],
                  [DoodleQuestionBubble, "Teach me", "Explain it in your own words; I'll push back."],
                  [DoodleLightbulb, "Reflect", "Say what was hard to explain. No grades, just a mirror."],
                ].map(([Doodle, title, text], i) => (
                  <li key={title as string} className="flex flex-col gap-1.5 rounded-2xl border border-line bg-paper p-4">
                    <div className="flex items-center justify-between">
                      <span className="band w-fit font-mono text-xs font-medium text-forest">0{i + 1}</span>
                      <Doodle className="size-9 text-charcoal" />
                    </div>
                    <span className="font-display text-lg font-semibold text-forest">{title as string}</span>
                    <span className="text-sm text-muted">{text as string}</span>
                  </li>
                ))}
              </ol>
              <div>
                <Button size="lg" onClick={() => setStep(1)}>
                  Try it with Pip
                  <ArrowRightIcon className="size-5" />
                </Button>
              </div>
            </div>
          </section>
        )}

        {step === 1 && (
          <section className="grid gap-8 lg:grid-cols-[1.4fr_1fr]" aria-labelledby="practice-title">
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <Eyebrow tone="band">A practice lesson</Eyebrow>
                <h1 id="practice-title" className="type-h2 text-forest">
                  Teach Pip something small.
                </h1>
                <p className="max-w-2xl text-charcoal/85">
                  Three short turns. Pip will get it wrong first; that&rsquo;s the point. Answer however you like.
                </p>
              </div>
              <PracticeChat onProgress={setTurns} />
            </div>
            <aside className="flex flex-col gap-4 lg:pt-16">
              <div className="rounded-2xl bg-butter/60 p-5">
                <h2 className="flex items-center gap-2 font-semibold text-charcoal">
                  <DoodleLightbulb className="size-7" /> Two tips for teaching Pip
                </h2>
                <ol className="mt-3 flex flex-col gap-2.5 text-sm leading-relaxed text-charcoal/90">
                  {TIPS.map((tip, i) => (
                    <li key={tip} className="flex gap-3">
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-paper text-xs font-bold text-leaf">{i + 1}</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <p className="text-sm text-muted">
                {turns < PRACTICE_TURNS
                  ? `${turns} of ${PRACTICE_TURNS} turns done. You can also move on whenever you like.`
                  : "That's the whole loop: ask, get it wrong, say it back, get it."}
              </p>
              <div className="flex flex-wrap gap-3">
                <Button size="lg" onClick={() => setStep(2)} variant={turns >= PRACTICE_TURNS ? "primary" : "outline"}>
                  Next: customize your Pip
                  <ArrowRightIcon className="size-5" />
                </Button>
              </div>
            </aside>
          </section>
        )}

        {step === 2 && (
          <section className="flex flex-col gap-8" aria-labelledby="customize-title">
            <div className="flex flex-col gap-2">
              <Eyebrow tone="band">Your Pip</Eyebrow>
              <h1 id="customize-title" className="type-h2 text-forest">
                Make Pip yours.
              </h1>
              <p className="max-w-2xl text-charcoal/85">
                Pick a hair style, an outfit and an accessory. This is how Pip will look in all your lessons, on any
                device. You can change it any time from your profile.
              </p>
            </div>
            <PipCustomizer value={look} onChange={setLook} />
            {error && (
              <p role="alert" className="text-sm font-medium text-danger">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <Button size="lg" onClick={saveAndContinue} loading={saving}>
                {saving ? "Saving…" : "Save and continue"}
                {!saving && <ArrowRightIcon className="size-5" />}
              </Button>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="grid items-start gap-10 lg:grid-cols-[1fr_auto]" aria-labelledby="ready-title">
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-3">
                <Eyebrow tone="band">You&rsquo;re set</Eyebrow>
                <h1 id="ready-title" className="type-h1 text-forest">
                  Ready to go, {first}.
                </h1>
                <p className="type-lead max-w-2xl text-charcoal/85">
                  Home shows the lessons on offer and anything you have started. Each lesson takes ten to fifteen minutes.
                </p>
              </div>
              <div className="flex flex-col gap-2 rounded-2xl border border-line bg-paper p-5">
                <h2 className="font-display text-lg font-semibold text-forest">Where your words go</h2>
                <p className="text-sm leading-relaxed text-charcoal/85">
                  Your lessons are saved to your account, visible only to you, and you can delete any of them from My
                  sessions. While you teach, your messages are sent to an AI service to write Pip&rsquo;s replies.{" "}
                  {CARD.notSent} Nothing you write is used to train AI models.{" "}
                  <Link href={DETAILS_HREF} className="focus-ring rounded font-medium text-forest underline underline-offset-2">
                    The full details
                  </Link>{" "}
                  are always under &ldquo;Your data and AI&rdquo; in the menu.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button size="lg" href={home}>
                  Go to Home
                  <ArrowRightIcon className="size-5" />
                </Button>
                <Button size="lg" variant="outline" href="/topics">
                  Pick a lesson now
                </Button>
              </div>
            </div>
            <div className="relative justify-self-center">
              <div className="grid size-48 place-items-center rounded-full bg-mint shadow-soft">
                <LearnerAvatar look={look} mood="happy" size={160} animated />
              </div>
              <div className="absolute -bottom-4 -right-6 rotate-3 rounded-2xl bg-butter px-4 py-3 shadow-soft">
                <p className="font-display text-base font-semibold text-charcoal">See you in class!</p>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
