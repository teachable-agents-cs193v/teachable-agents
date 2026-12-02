/**
 * "Your Pip": how a student has customised Pip's drawing. Pip stays the same
 * character (the approved face, one line weight, the moods); the student picks
 * a hair style, an outfit colour and an accessory. The choice is saved on the
 * account in Better Auth's `users.image` column as the token
 * `pip:hair=bob;outfit=sage;accessory=none` (not a URL, so it can never be
 * mistaken for one), and it is read back leniently: anything unknown falls
 * back to the default, so an old or hand-edited value never breaks a page.
 *
 * It is a profile setting, separate from Pip's learner memory, which lives
 * with each teaching session. Safe to import from the browser and the server.
 * The drawings are in src/components/illustrations/Pip.tsx.
 */

export const HAIR_STYLES = ["bob", "curly", "short", "long"] as const;
export const OUTFITS = ["sage", "butter", "leaf", "paper", "charcoal"] as const;
export const ACCESSORIES = ["none", "glasses", "headband", "clip", "beanie"] as const;

export type HairStyle = (typeof HAIR_STYLES)[number];
export type Outfit = (typeof OUTFITS)[number];
export type Accessory = (typeof ACCESSORIES)[number];

export interface PipLook {
  hair: HairStyle;
  outfit: Outfit;
  accessory: Accessory;
}

/** Pip as approved in the Nov 2026 character review. */
export const DEFAULT_LOOK: PipLook = { hair: "bob", outfit: "sage", accessory: "none" };

export const HAIR_LABELS: Record<HairStyle, string> = { bob: "Bob", curly: "Curly", short: "Short", long: "Long" };
export const OUTFIT_LABELS: Record<Outfit, string> = {
  sage: "Sage",
  butter: "Butter",
  leaf: "Leaf green",
  paper: "White",
  charcoal: "Charcoal",
};
export const ACCESSORY_LABELS: Record<Accessory, string> = {
  none: "None",
  glasses: "Round glasses",
  headband: "Headband",
  clip: "Hair clip",
  beanie: "Beanie",
};

export const LOOK_PREFIX = "pip:";

const oneOf = <T extends string>(options: readonly T[], value: string | undefined, fallback: T): T =>
  value !== undefined && (options as readonly string[]).includes(value) ? (value as T) : fallback;

/** The look an account's `image` value describes; the default for null or anything unrecognised. */
export function parsePipLook(image: string | null | undefined): PipLook {
  if (!image || !image.startsWith(LOOK_PREFIX)) return DEFAULT_LOOK;
  const fields = new Map<string, string>();
  for (const pair of image.slice(LOOK_PREFIX.length).split(";")) {
    const i = pair.indexOf("=");
    if (i > 0) fields.set(pair.slice(0, i), pair.slice(i + 1));
  }
  return {
    hair: oneOf(HAIR_STYLES, fields.get("hair"), DEFAULT_LOOK.hair),
    outfit: oneOf(OUTFITS, fields.get("outfit"), DEFAULT_LOOK.outfit),
    accessory: oneOf(ACCESSORIES, fields.get("accessory"), DEFAULT_LOOK.accessory),
  };
}

/** The `image` value to store for a look. */
export const serializePipLook = (look: PipLook): string =>
  `${LOOK_PREFIX}hair=${look.hair};outfit=${look.outfit};accessory=${look.accessory}`;

/** Whether the account has ever saved a look (which the intro does, so it also marks the intro as done). */
export const hasSavedLook = (image: string | null | undefined): boolean => !!image && image.startsWith(LOOK_PREFIX);

export const sameLook = (a: PipLook, b: PipLook): boolean => a.hair === b.hair && a.outfit === b.outfit && a.accessory === b.accessory;
