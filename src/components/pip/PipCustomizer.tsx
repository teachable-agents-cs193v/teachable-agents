"use client";

import { useId } from "react";
import { LearnerAvatar } from "@/components/LearnerAvatar";
import {
  ACCESSORIES,
  ACCESSORY_LABELS,
  HAIR_LABELS,
  HAIR_STYLES,
  OUTFIT_LABELS,
  OUTFITS,
  type PipLook,
} from "@/lib/pipLook";
import type { LearnerMood } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PipCustomizerProps {
  value: PipLook;
  onChange: (look: PipLook) => void;
  /** The big preview's mood. */
  mood?: LearnerMood;
  className?: string;
}

/**
 * "Your Pip": three rows of choices (hair, outfit, accessory), each option a
 * small drawing of Pip with that one thing changed, and one big live preview.
 * Controlled; saving is the parent's job (the intro and the profile both use it).
 */
export function PipCustomizer({ value, onChange, mood = "happy", className }: PipCustomizerProps) {
  return (
    <div className={cn("grid gap-8 lg:grid-cols-[auto_1fr] lg:items-start", className)}>
      <div className="flex flex-col items-center gap-3 justify-self-center lg:sticky lg:top-24">
        <div className="grid size-48 place-items-center rounded-full bg-mint shadow-soft" data-testid="pip-preview">
          <LearnerAvatar look={value} mood={mood} size={160} animated label="Your Pip" />
        </div>
        <p className="font-mono text-xs uppercase tracking-[0.12em] text-muted">Your Pip</p>
      </div>
      <div className="flex flex-col gap-6">
        <OptionRow
          legend="Hair"
          options={HAIR_STYLES.map((hair) => ({ id: hair, label: HAIR_LABELS[hair], look: { ...value, hair } }))}
          selected={value.hair}
          onSelect={(hair) => onChange({ ...value, hair })}
        />
        <OptionRow
          legend="Outfit"
          options={OUTFITS.map((outfit) => ({ id: outfit, label: OUTFIT_LABELS[outfit], look: { ...value, outfit } }))}
          selected={value.outfit}
          onSelect={(outfit) => onChange({ ...value, outfit })}
        />
        <OptionRow
          legend="Accessory"
          options={ACCESSORIES.map((accessory) => ({ id: accessory, label: ACCESSORY_LABELS[accessory], look: { ...value, accessory } }))}
          selected={value.accessory}
          onSelect={(accessory) => onChange({ ...value, accessory })}
        />
      </div>
    </div>
  );
}

interface Option<T extends string> {
  id: T;
  label: string;
  look: PipLook;
}

function OptionRow<T extends string>({
  legend,
  options,
  selected,
  onSelect,
}: {
  legend: string;
  options: Option<T>[];
  selected: T;
  onSelect: (id: T) => void;
}) {
  const groupId = useId();
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="type-label text-muted">{legend}</legend>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {options.map((option) => {
          const checked = option.id === selected;
          const inputId = `${groupId}-${option.id}`;
          return (
            <div key={option.id}>
              <input
                id={inputId}
                type="radio"
                name={`${groupId}-${legend}`}
                value={option.id}
                checked={checked}
                onChange={() => onSelect(option.id)}
                className="peer sr-only"
              />
              <label
                htmlFor={inputId}
                className={cn(
                  "flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border-[1.5px] p-2 text-center transition-colors",
                  "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-leaf",
                  checked ? "border-forest bg-sage" : "border-transparent bg-paper hover:bg-mint",
                )}
              >
                <span aria-hidden="true">
                  <LearnerAvatar look={option.look} size={52} />
                </span>
                <span className="text-xs font-medium text-charcoal">{option.label}</span>
              </label>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
