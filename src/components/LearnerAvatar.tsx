"use client";

import type { LearnerMood } from "@/lib/types";
import type { PipLook } from "@/lib/pipLook";
import { cn } from "@/lib/utils";
import { PipHead, PipShoulders } from "./illustrations/Pip";
import { usePipLook } from "./pip/PipLookProvider";

interface LearnerAvatarProps {
  mood?: LearnerMood;
  size?: number;
  className?: string;
  /** Adds a gentle idle animation. */
  animated?: boolean;
  label?: string;
  /** A specific look (previews in the customiser). Otherwise the student's own Pip, from PipLookProvider. */
  look?: PipLook;
}

/**
 * Pip at avatar size: head and shoulders, with the eyes, brows and mouth
 * changing by mood so the learner reads as curious, confused, thinking, or
 * happy. The drawing itself lives in illustrations/Pip.tsx; the hair, outfit
 * and accessory come from the student's saved look (src/lib/pipLook.ts).
 */
export function LearnerAvatar({ mood = "curious", size = 56, className, animated = false, label = "Pip, your learner", look }: LearnerAvatarProps) {
  const own = usePipLook();
  const shown = look ?? own;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={`${label} (${mood})`}
      data-hair={shown.hair}
      data-outfit={shown.outfit}
      data-accessory={shown.accessory}
      className={cn("shrink-0", animated && "animate-wiggle origin-bottom", className)}
    >
      {/* Shoulders after the head: long hair falls behind the collar, and the
          collar's top meets the chin exactly, so the other styles look the same. */}
      <PipHead mood={mood} look={shown} />
      <PipShoulders outfit={shown.outfit} />
    </svg>
  );
}
