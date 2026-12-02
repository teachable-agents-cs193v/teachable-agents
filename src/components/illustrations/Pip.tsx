import type { LearnerMood } from "@/lib/types";
import { DEFAULT_LOOK, type Accessory, type HairStyle, type Outfit, type PipLook } from "@/lib/pipLook";

/**
 * Pip, drawn by hand: a student with a soft D-shaped bob (a dome on top and a
 * straight hem at the jaw), a round face and a sage collar. Approved in the
 * Nov 2026 character review after four rounds.
 *
 * Everything that shows Pip builds on `PipHead`, a 64×64 group centred on the
 * face at (32, 36), so the character looks the same at 32px in a chat row and
 * at 88px on the About page. Every stroke is the same 2-unit ink line (hair,
 * face, brows, mouth and the mood marks alike); only brows, eyes and mouth
 * change between moods, so Pip stays recognisably one character.
 *
 * "Your Pip" (src/lib/pipLook.ts, Dec 2026): a student may pick a hair style,
 * an outfit colour and an accessory. The face, the moods and the line weight
 * never change, so every variant is still Pip. The bob stays the default.
 */

export const INK = "#222222";
const PAPER = "#fffefb";
const SAGE = "#dde9df";
const LEAF = "#4d8b6a";
const BUTTER = "#eadf9b";

const stroke = { stroke: INK, strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const line = { fill: "none", ...stroke } as const;

/** The bowl fringe, from the right side of the face to the left, dipping a little in the middle. Ends 26 to the left. */
const FRINGE = "c-4.3 1.8-8.6 2.6-13 2.6s-8.7-.8-13-2.6";
/** The same span in four curls, for curly hair. */
const CURLY_FRINGE = "a3.6 3.6 0 0 1-6.5 1a3.6 3.6 0 0 1-6.5 0a3.6 3.6 0 0 1-6.5 0a3.6 3.6 0 0 1-6.5-1";

interface Hair {
  /** From the bottom-left corner, up one side, over the top and down the other, open at the bottom. */
  dome: string;
  /** Closes the dome along the bottom, back to its start. Relative to the dome's end. */
  hem: string;
  fringe: string;
  /** Where the dome starts and ends: the sides at hem height. */
  left: [number, number];
  right: [number, number];
}

const BOB: Hair = {
  dome: "M14.6 48.6V34.4c0-12 7.8-20.6 17.4-20.6s17.4 8.6 17.4 20.6v14.2",
  hem: "c0 1.3-.9 2.3-2.2 2.4-10.1.6-20.3.6-30.4 0-1.3-.1-2.2-1.1-2.2-2.4z",
  fringe: FRINGE,
  left: [14.6, 48.6],
  right: [49.4, 48.6],
};

const HAIR: Record<HairStyle, Hair> = {
  bob: BOB,
  // The bob grown out past the shoulders, same dome, hem at the collar.
  long: {
    ...BOB,
    dome: "M14.6 59.4V34.4c0-12 7.8-20.6 17.4-20.6s17.4 8.6 17.4 20.6v25",
    left: [14.6, 59.4],
    right: [49.4, 59.4],
  },
  // A crop: the same dome, cut at the ear so the jaw shows.
  short: {
    dome: "M16.6 40V34.4c0-11.4 6.8-19.6 15.4-19.6s15.4 8.2 15.4 19.6V40",
    hem: "c0 1.3-.9 2.3-2.2 2.4-8.8.5-17.6.5-26.4 0-1.3-.1-2.2-1.1-2.2-2.4z",
    fringe: FRINGE,
    left: [16.6, 40],
    right: [47.4, 40],
  },
  // The bob's silhouette in twelve curls, with a curly fringe and a scalloped hem.
  curly: {
    dome:
      "M14.6 48.6a3.6 3.6 0 0 1-1-6a4 4 0 0 1 1-7a3.8 3.8 0 0 1 2.4-6.4a3.9 3.9 0 0 1 4-5.6a3.6 3.6 0 0 1 5-4a3.5 3.5 0 0 1 6-1.6" +
      "a3.5 3.5 0 0 1 6 1.6a3.6 3.6 0 0 1 5 4a3.9 3.9 0 0 1 4 5.6a3.8 3.8 0 0 1 2.4 6.4a4 4 0 0 1 1 7a3.6 3.6 0 0 1-1 6",
    hem: "a3.3 3.3 0 0 1-5.8 2a3.3 3.3 0 0 1-5.8 0a3.3 3.3 0 0 1-5.8 0a3.3 3.3 0 0 1-5.8 0a3.3 3.3 0 0 1-5.8 0a3.3 3.3 0 0 1-5.8-2z",
    fringe: CURLY_FRINGE,
    left: [14.6, 48.6],
    right: [49.4, 48.6],
  },
};

/** The face and hair, as a `<g>` for composing into other drawings. */
export function PipHead({ mood = "curious", look = DEFAULT_LOOK }: { mood?: LearnerMood; look?: PipLook }) {
  const hair = HAIR[look.hair];
  const [lx, ly] = hair.left;
  const [rx] = hair.right;
  return (
    <g>
      {/* Hair, behind the face: one dome closed by its hem */}
      <path d={`${hair.dome}${hair.hem}`} fill={SAGE} {...stroke} />
      {/* Face */}
      <path d="M18 36.4c0-9.8 6.2-16.8 14-16.8s14 7 14 16.8c0 9.4-6.2 15.8-14 15.8S18 45.8 18 36.4z" fill={PAPER} {...stroke} />
      {/* Fringe over the forehead; its fill shares the dome's outline, and the
          outline is stroked again on top so the fill never thins it */}
      <path d={`${hair.dome}L${rx} 31L45 28.8${hair.fringe}L${lx} 31L${lx} ${ly}z`} fill={SAGE} />
      <path d={`M45 28.8${hair.fringe}`} {...line} />
      <path d={hair.dome} {...line} />
      {look.accessory === "headband" && <Headband />}
      {look.accessory === "beanie" && <Beanie />}
      {look.accessory === "clip" && <HairClip />}
      <Face mood={mood} />
      {look.accessory === "glasses" && <Glasses />}
    </g>
  );
}

/* ------------------------------ Accessories ------------------------------ */

/** A leaf-green band over the hair, above the fringe. */
function Headband() {
  return <path d="M15.2 31.4c2.6-8.2 9.2-12.8 16.8-12.8s14.2 4.6 16.8 12.8l-3.2.8c-2.3-6.9-7.7-10.6-13.6-10.6s-11.3 3.7-13.6 10.6z" fill={LEAF} {...stroke} strokeWidth={1.6} />;
}

/** A butter beanie pulled down to the fringe, with a pompom. */
function Beanie() {
  return (
    <g>
      <path d="M13.6 29.2c.8-13 8.6-20.8 18.4-20.8s17.6 7.8 18.4 20.8c-5.8-1.8-12-2.7-18.4-2.7s-12.6.9-18.4 2.7z" fill={BUTTER} {...stroke} />
      {/* the folded rim */}
      <path d="M13.6 29.2c5.8-1.8 12-2.7 18.4-2.7s12.6.9 18.4 2.7c-.2 1.6-.6 2.4-1.8 2.2-5.4-1.4-10.9-2.1-16.6-2.1s-11.2.7-16.6 2.1c-1.2.2-1.6-.6-1.8-2.2z" fill={BUTTER} {...stroke} strokeWidth={1.6} />
      <circle cx="32" cy="8.2" r="3.2" fill={PAPER} {...stroke} />
    </g>
  );
}

/** A small butter clip pinned on the right of the fringe. */
function HairClip() {
  return (
    <g transform="rotate(-24 43.5 25)">
      <rect x="39.5" y="23.2" width="8" height="3.6" rx="1.6" fill={BUTTER} {...stroke} strokeWidth={1.6} />
      <circle cx="41.6" cy="25" r=".9" fill={INK} />
    </g>
  );
}

/** Round glasses over the eyes, drawn after the face so the lenses sit on top. */
function Glasses() {
  return (
    <g {...line} strokeWidth={1.8}>
      <circle cx="25.8" cy="39.6" r="4.8" />
      <circle cx="38.2" cy="39.6" r="4.8" />
      <path d="M30.6 39.2h2.8M21 38.8l-3-.8M43 38.8l3-.8" />
    </g>
  );
}

/* --------------------------------- Face --------------------------------- */

function Face({ mood }: { mood: LearnerMood }) {
  switch (mood) {
    case "thinking":
      return (
        <g>
          {/* eyes glance up and to the side; one brow lifts */}
          <path d="M23 34.6c1.8-1.2 3.8-1.2 5.6-.4M35.8 32.6c1.8-1.4 3.8-1.4 5.6-.2" {...line} />
          <circle cx="26.6" cy="38.6" r="2.2" fill={INK} />
          <circle cx="39" cy="38.2" r="2.2" fill={INK} />
          {/* pursed, slightly to the side */}
          <path d="M30.6 45.8c1.6.4 3.2.3 4.6-.4" {...line} />
          {/* thought dots drifting up */}
          <circle cx="51" cy="25" r="1.3" fill={LEAF} />
          <circle cx="54.6" cy="20" r="1.8" fill={LEAF} />
          <circle cx="59.2" cy="13.6" r="2.4" fill={LEAF} />
        </g>
      );
    case "confused":
      return (
        <g>
          {/* one brow flat, one up */}
          <path d="M22.8 35.4c1.8-.6 3.8-.6 5.6-.2M35.6 32.8c1.8-1.8 3.8-1.9 5.6-.6" {...line} />
          <circle cx="25.8" cy="39.8" r="2.2" fill={INK} />
          <circle cx="38.2" cy="39.6" r="2.2" fill={INK} />
          {/* a wobbly mouth */}
          <path d="M29 45.8c1.2-1.2 2.2-1.2 3.2 0s2 1.2 3.2 0" {...line} />
          {/* a small question mark by the temple */}
          <path d="M51.6 21.6c-.2-3.4 5-4 5.4-.6.3 2.4-2.4 2.6-2.4 5" {...line} stroke={LEAF} />
          <circle cx="54.4" cy="29.8" r="1.2" fill={LEAF} />
        </g>
      );
    case "happy":
      return (
        <g>
          <path d="M22.8 33.8c1.8-1.4 3.8-1.6 5.6-.6M35.6 33.2c1.8-1 3.8-.8 5.6.6" {...line} />
          {/* closed, delighted eyes */}
          <path d="M23.2 40c1.4-2.6 3.8-2.7 5.4-.2M35.4 39.8c1.4-2.6 3.8-2.7 5.4-.2" {...line} />
          {/* an open smile */}
          <path d="M28 44.8c2 3.6 6 3.6 8 0-2.6.5-5.4.5-8 0z" fill={INK} {...stroke} />
          {/* excited ticks */}
          <path d="M51.4 15.4l3.2-3.6M54 22.6l4.6-1M47.8 10.6l1.2-4.4" {...line} stroke={LEAF} />
        </g>
      );
    case "curious":
    default:
      return (
        <g>
          {/* brows lifted: listening */}
          <path d="M22.8 34.4c1.8-1.4 3.8-1.6 5.6-.6M35.6 33.8c1.8-1 3.8-.8 5.6.6" {...line} />
          <circle cx="25.8" cy="39.6" r="2.3" fill={INK} />
          <circle cx="38.2" cy="39.6" r="2.3" fill={INK} />
          <path d="M29.4 45.4c1.6 1.6 3.6 1.6 5.2 0" {...line} />
        </g>
      );
  }
}

/* ------------------------------- Shoulders ------------------------------- */

const OUTFIT_FILL: Record<Outfit, string> = { sage: SAGE, butter: BUTTER, leaf: LEAF, paper: PAPER, charcoal: INK };

/** Shoulders in a collar, for the 64×64 avatar. Drawn after the head, so long hair tucks behind the collar. */
export function PipShoulders({ outfit = DEFAULT_LOOK.outfit }: { outfit?: Outfit }) {
  return <path d="M12 66c1.6-8.4 8.6-13.4 20.4-13.4 11.4 0 18.2 5 19.8 13.4" fill={OUTFIT_FILL[outfit]} {...stroke} />;
}

export type { Accessory, HairStyle, Outfit };
