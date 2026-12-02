/**
 * Pip's notebook: the only knowledge Pip's reply call is allowed to use.
 *
 * Nothing in this file reads language. The assessor model makes every
 * judgment; this code records its structured verdicts, enforces a few
 * invariants on those fields, and decides what Pip is allowed to see.
 */

import type { StudentBelief } from "../../types";
import type { Assessment, Belief, BeliefStatus, Move, Notebook, TopicPack } from "./types";
import { MOVES } from "./types";

/** Hard cap so a long session can't grow the prompt without bound. */
export const MAX_BELIEFS = 40;

const misconceptionBeliefId = (misconceptionId: string) => `m:${misconceptionId}`;

/** Models sometimes echo a misconception's belief id ("m:x") where its misconception id ("x") is wanted. */
export const toMisconceptionId = (id: string) => id.replace(/^m:/, "");

/** A fresh notebook: Pip starts out holding the topic's misconceptions and nothing else. */
export function createNotebook(pack: TopicPack): Notebook {
  return {
    version: 1,
    topicId: pack.topicId,
    beliefs: pack.misconceptions.map((m) => ({
      id: misconceptionBeliefId(m.id),
      statement: m.pipBelief,
      source: "prior_misconception",
      status: "misconception",
      conceptId: m.conceptId,
      misconceptionId: m.id,
      taughtCorrectly: null,
      evidence: [],
    })),
    voicedMisconceptionIds: [],
    moves: [],
    studentTurns: 0,
    lastProcessedMessageId: null,
  };
}

/** Misconceptions Pip still believes. */
export function activeMisconceptions(notebook: Notebook): Belief[] {
  return notebook.beliefs.filter((b) => b.status === "misconception");
}

/**
 * Records the verdict on one student message (the note-taker's notes as claims, with the
 * assessor's allowlisted grades; see buildAssessment in ./pipeline.ts).
 *
 * Invariants enforced here (on structured fields only):
 * - A misconception flips to `corrected` only when the assessor marked the
 *   correction both targeted and explained. Bare "that's wrong" never flips it.
 * - Concept and misconception ids must exist in the topic pack.
 * - The move must be a known move, and its target must exist.
 */
export function applyAssessment(
  notebook: Notebook,
  assessment: Assessment,
  pack: TopicPack,
  student: { index: number; messageId: string },
): { notebook: Notebook; assessment: Assessment } {
  const conceptIds = new Set(pack.concepts.map((c) => c.id));
  let beliefs = notebook.beliefs.map((b) => ({ ...b, evidence: [...b.evidence] }));

  for (const correction of assessment.corrections) {
    const belief = beliefs.find((b) => b.misconceptionId === toMisconceptionId(correction.misconceptionId));
    if (!belief || belief.status !== "misconception") continue;
    belief.evidence.push(student.index);
    if (correction.targeted && correction.explained) belief.status = "corrected";
  }

  for (const id of assessment.nowExplainedBeliefIds) {
    const belief = beliefs.find((b) => b.id === id);
    if (belief && belief.source === "taught" && belief.status === "heard") {
      belief.status = "understood";
      belief.evidence.push(student.index);
    }
  }

  // The student took back or replaced something they taught earlier: Pip drops the old version,
  // instead of holding both and picking the wrong one.
  for (const id of assessment.revisedBeliefIds) {
    const belief = beliefs.find((b) => b.id === id);
    if (belief && belief.source === "taught" && belief.status !== "corrected") {
      belief.status = "corrected";
      belief.evidence.push(student.index);
    }
  }

  let next = beliefs.filter((b) => b.source === "taught").length;
  for (const claim of assessment.claims) {
    next += 1;
    beliefs.push({
      id: `t${student.index}-${next}`,
      statement: claim.pipStatement,
      source: "taught",
      status: claim.explained ? "understood" : "heard",
      conceptId: claim.conceptId && conceptIds.has(claim.conceptId) ? claim.conceptId : null,
      misconceptionId: null,
      taughtCorrectly: claim.correctness,
      evidence: [student.index],
    });
  }

  // Keep prior misconceptions; drop the oldest taught beliefs past the cap.
  if (beliefs.length > MAX_BELIEFS) {
    const priors = beliefs.filter((b) => b.source === "prior_misconception");
    const taught = beliefs.filter((b) => b.source === "taught");
    beliefs = [...priors, ...taught.slice(taught.length - (MAX_BELIEFS - priors.length))];
  }

  const updated: Notebook = {
    ...notebook,
    beliefs,
    studentTurns: notebook.studentTurns + 1,
    lastProcessedMessageId: student.messageId,
  };
  return { notebook: updated, assessment: sanitizeMove(assessment, updated) };
}

/**
 * Keeps the assessor's chosen move consistent with the notebook's state.
 * This never reinterprets what was said; it only fixes ids and states that
 * don't line up (e.g. "voice a misconception" that's already been corrected).
 */
/** How many of Pip's moves an uncorrected voiced misconception holds off the next one. */
export const OPEN_HOLD_TURNS = 4;

export function sanitizeMove(assessment: Assessment, notebook: Notebook): Assessment {
  let move: Move = (MOVES as readonly string[]).includes(assessment.move) ? assessment.move : "admit_confusion";
  let moveTarget = assessment.moveTarget;
  const target = notebook.beliefs.find((b) => b.id === moveTarget || b.misconceptionId === moveTarget);
  if (!target) moveTarget = null;

  if (move === "voice_misconception") {
    const valid = target && target.status === "misconception";
    if (!valid) {
      const fallback = activeMisconceptions(notebook).find(
        (b) => !notebook.voicedMisconceptionIds.includes(b.misconceptionId!),
      );
      if (fallback) {
        moveTarget = fallback.misconceptionId;
      } else {
        move = "ask_for_example";
        moveTarget = null;
      }
    } else {
      moveTarget = target.misconceptionId;
    }
  }
  if (move === "open") move = "admit_confusion";
  // Asking "why?" or "for example?" needs something the student claimed. With no target, no new
  // note this turn and nothing ever taught (a greeting, a bare "yes"), Pip asks to be taught instead.
  if ((move === "ask_why" || move === "ask_for_example") && !moveTarget && assessment.claims.length === 0 && !notebook.beliefs.some((b) => b.source === "taught")) move = "ask_to_learn";

  // Never apply (or ask about) a belief the student has replaced.
  if (target && target.source === "taught" && target.status === "corrected" && move !== "connect_ideas") moveTarget = null;

  // "Apply what you just learned" with no target: point the reply at the first belief added this
  // turn (the last claims.length taught beliefs), so Pip applies the new idea, not an old one.
  if (move === "try_to_apply" && !moveTarget && assessment.claims.length > 0) {
    const added = notebook.beliefs.filter((b) => b.source === "taught").slice(-assessment.claims.length);
    moveTarget = added[0]?.id ?? null;
  }
  // These read only structured state (the stored moves and beliefs), never what was said.
  const taught = notebook.beliefs.some((b) => b.source === "taught");
  const unvoiced = activeMisconceptions(notebook).find((b) => !notebook.voicedMisconceptionIds.includes(b.misconceptionId!));
  const last = notebook.moves.at(-1);
  // Asking "why?" twice in a row stalls the conversation, so the second time Pip tries what was taught.
  if ((move === "ask_why" || move === "ask_for_example") && last === move) {
    move = taught ? "try_to_apply" : "admit_confusion";
    moveTarget = null;
  }
  // Nothing taught means nothing to apply: trying anyway is how Pip leaked untaught rules.
  if (move === "try_to_apply" && !taught) {
    move = unvoiced ? "voice_misconception" : "admit_confusion";
    moveTarget = unvoiced?.misconceptionId ?? null;
  }
  // Nothing taught means nothing to summarize: Pip shares one of its own ideas instead of listing them all.
  if (move === "summarize_back" && !taught) {
    move = unvoiced ? "voice_misconception" : "ask_to_learn";
    moveTarget = unvoiced?.misconceptionId ?? null;
  }
  // When Pip is lost, offering one of its own (wrong) ideas gives the student something to correct.
  if (move === "admit_confusion" && unvoiced && last === "admit_confusion") {
    move = "voice_misconception";
    moveTarget = unvoiced.misconceptionId;
  }
  // One open misconception at a time: once Pip has said one out loud, it doesn't bring up another
  // until the student has corrected it. Until then Pip stays on that one (state only: which
  // misconceptions were voiced and whether they are still held).
  // The hold expires after OPEN_HOLD_TURNS of Pip's moves since it last voiced one, so an uncorrected
  // misconception can't keep the others from ever coming up.
  const open = notebook.voicedMisconceptionIds.filter((id) => notebook.beliefs.some((b) => b.misconceptionId === id && b.status === "misconception"));
  const sinceVoiced = notebook.moves.length - 1 - notebook.moves.lastIndexOf("voice_misconception");
  if (move === "voice_misconception" && open.length > 0 && sinceVoiced < OPEN_HOLD_TURNS) {
    move = "ask_to_learn";
    moveTarget = open.at(-1)!;
  }
  // The student doesn't know (the assessor's judgment) and taught nothing: Pip says it doesn't
  // either and asks them to come back and teach it. Nothing else overrides this.
  if (assessment.studentDoesNotKnow && assessment.claims.length === 0 && !assessment.corrections.some((c) => c.targeted)) {
    move = "both_stuck";
    moveTarget = null;
  }
  return { ...assessment, move, moveTarget };
}

/** Marks a misconception as said out loud, after Pip's reply used it. */
export function recordVoiced(notebook: Notebook, misconceptionId: string | null): Notebook {
  if (!misconceptionId || notebook.voicedMisconceptionIds.includes(misconceptionId)) return notebook;
  return { ...notebook, voicedMisconceptionIds: [...notebook.voicedMisconceptionIds, misconceptionId] };
}

/** Records the move Pip just made. */
export function recordMove(notebook: Notebook, move: Move): Notebook {
  return { ...notebook, moves: [...notebook.moves, move] };
}

/* ---------------------------- What Pip sees ----------------------------- */

const PIP_STATUS: Record<BeliefStatus, string> = {
  heard: "my teacher told me this, but I don't really get why yet",
  understood: "I understand this and why it's true",
  misconception: "I believe this (nobody has told me otherwise)",
  corrected: "I USED TO think this, but my teacher showed me it's wrong",
};

export interface PipBelief {
  id: string;
  statement: string;
  howSure: string;
}

/**
 * The notebook as Pip may see it: statements and how sure Pip is.
 * Correctness verdicts, concept ids and the answer key are stripped out.
 */
export function pipView(notebook: Notebook): PipBelief[] {
  // A taught idea the student took back is gone from Pip's mind, not kept as "used to think".
  return notebook.beliefs
    .filter((b) => !(b.source === "taught" && b.status === "corrected"))
    .map((b) => ({ id: b.id, statement: b.statement, howSure: PIP_STATUS[b.status] }));
}

/* -------------------------- What the student sees ------------------------ */

const STUDENT_STATUS: Record<BeliefStatus, StudentBelief["status"]> = {
  heard: "heard",
  understood: "understood",
  misconception: "believes",
  corrected: "changed_mind",
};

/** A belief's status in the student's terms. */
export const toStudentStatus = (status: BeliefStatus): StudentBelief["status"] => STUDENT_STATUS[status];

/**
 * Whether the student may see a belief during the session: everything taught,
 * and starting misconceptions only once Pip has said them or been talked out of them.
 */
export function visibleToStudent(belief: Belief, notebook: Notebook): boolean {
  return (
    belief.source === "taught" ||
    belief.status !== "misconception" ||
    (belief.misconceptionId !== null && notebook.voicedMisconceptionIds.includes(belief.misconceptionId))
  );
}

/**
 * Pip's notebook as the student may see it during a session.
 *
 * - Never includes the hidden verdicts (`taughtCorrectly`), concept or misconception ids.
 * - Starting misconceptions appear only once Pip has said them, or the student
 *   has changed Pip's mind about them, so the panel can't spoil what's coming.
 * - `before` is the notebook before the latest student message; beliefs that are
 *   new or changed since then are marked `changedThisTurn`.
 */
export function studentView(notebook: Notebook, before?: Notebook | null): StudentBelief[] {
  const previous = new Map((before?.beliefs ?? []).map((b) => [b.id, b.status]));
  return notebook.beliefs
    .filter((b) => visibleToStudent(b, notebook))
    .map((b) => ({
      id: b.id,
      statement: b.statement,
      status: toStudentStatus(b.status),
      startedWith: b.source === "prior_misconception",
      changedThisTurn: !!before && previous.get(b.id) !== b.status,
      evidence: [...b.evidence],
    }));
}

