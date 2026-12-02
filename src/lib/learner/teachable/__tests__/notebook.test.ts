import { describe, expect, it } from "vitest";
import { applyAssessment, createNotebook, MAX_BELIEFS, OPEN_HOLD_TURNS, pipView, recordVoiced, sanitizeMove, studentView } from "../notebook";
import { probabilityPack as pack } from "../packs/probability";
import type { Assessment } from "../types";

const MISC = "independent-means-cannot-co-occur";

function assessment(overrides: Partial<Assessment> = {}): Assessment {
  return {
    claims: [],
    corrections: [],
    nowExplainedBeliefIds: [], revisedBeliefIds: [],
    offTask: false,
    move: "ask_why",
    moveTarget: null,
    readyToWrapUp: false,
    ...overrides,
  };
}

const student = (index: number) => ({ index, messageId: `msg_${index}` });

describe("createNotebook", () => {
  it("starts with only the topic's misconceptions", () => {
    const nb = createNotebook(pack);
    expect(nb.beliefs).toHaveLength(pack.misconceptions.length);
    expect(nb.beliefs.every((b) => b.status === "misconception" && b.source === "prior_misconception")).toBe(true);
    expect(nb.studentTurns).toBe(0);
  });
});

describe("applyAssessment", () => {
  it("records claims as heard or understood depending on whether they were explained", () => {
    const { notebook } = applyAssessment(
      createNotebook(pack),
      assessment({
        claims: [
          { pipStatement: "A", conceptId: "independence-definition", correctness: "correct", explained: false },
          { pipStatement: "B", conceptId: "not-a-real-concept", correctness: "incorrect", explained: true },
        ],
      }),
      pack,
      student(0),
    );
    const taught = notebook.beliefs.filter((b) => b.source === "taught");
    expect(taught.map((b) => [b.statement, b.status, b.conceptId, b.taughtCorrectly])).toEqual([
      ["A", "heard", "independence-definition", "correct"],
      ["B", "understood", null, "incorrect"],
    ]);
    expect(notebook.studentTurns).toBe(1);
    expect(notebook.lastProcessedMessageId).toBe("msg_0");
  });

  it("does not flip a misconception on a correction that isn't targeted and explained", () => {
    for (const c of [
      { targeted: false, explained: true },
      { targeted: true, explained: false },
      { targeted: false, explained: false },
    ]) {
      const { notebook } = applyAssessment(
        createNotebook(pack),
        assessment({ corrections: [{ misconceptionId: MISC, ...c }] }),
        pack,
        student(0),
      );
      expect(notebook.beliefs.find((b) => b.misconceptionId === MISC)!.status).toBe("misconception");
    }
  });

  it("flips a misconception on a targeted, explained correction", () => {
    const { notebook } = applyAssessment(
      createNotebook(pack),
      assessment({ corrections: [{ misconceptionId: MISC, targeted: true, explained: true }] }),
      pack,
      student(3),
    );
    const belief = notebook.beliefs.find((b) => b.misconceptionId === MISC)!;
    expect(belief.status).toBe("corrected");
    expect(belief.evidence).toEqual([3]);
  });

  it("accepts a misconception's belief id where its misconception id is expected", () => {
    const { notebook } = applyAssessment(
      createNotebook(pack),
      assessment({ corrections: [{ misconceptionId: "m:" + MISC, targeted: true, explained: true }] }),
      pack,
      student(0),
    );
    expect(notebook.beliefs.find((b) => b.misconceptionId === MISC)!.status).toBe("corrected");
  });

  it("upgrades a heard belief to understood when the assessor says it's now explained", () => {
    const first = applyAssessment(
      createNotebook(pack),
      assessment({ claims: [{ pipStatement: "A", conceptId: null, correctness: "correct", explained: false }] }),
      pack,
      student(0),
    ).notebook;
    const id = first.beliefs.find((b) => b.source === "taught")!.id;
    const { notebook } = applyAssessment(first, assessment({ nowExplainedBeliefIds: [id, "m:" + MISC] }), pack, student(1));
    expect(notebook.beliefs.find((b) => b.id === id)!.status).toBe("understood");
    // Prior misconceptions can't be "explained" into understood.
    expect(notebook.beliefs.find((b) => b.misconceptionId === MISC)!.status).toBe("misconception");
  });

  it("caps taught beliefs but always keeps prior misconceptions", () => {
    let nb = createNotebook(pack);
    for (let i = 0; i < 30; i++) {
      nb = applyAssessment(
        nb,
        assessment({
          claims: [0, 1].map((j) => ({ pipStatement: `${i}.${j}`, conceptId: null, correctness: "correct" as const, explained: false })),
        }),
        pack,
        student(i),
      ).notebook;
    }
    expect(nb.beliefs).toHaveLength(MAX_BELIEFS);
    expect(nb.beliefs.filter((b) => b.source === "prior_misconception")).toHaveLength(pack.misconceptions.length);
    expect(nb.beliefs.at(-1)!.statement).toBe("29.1");
    expect(new Set(nb.beliefs.map((b) => b.id)).size).toBe(MAX_BELIEFS);
  });
});

describe("revising what the student taught", () => {
  it("drops a taught belief the student takes back, and never applies it", () => {
    const first = applyAssessment(createNotebook(pack), assessment({ claims: [{ pipStatement: "x^5 becomes 5x.", conceptId: null, correctness: "incorrect", explained: false }] }), pack, { index: 0, messageId: "m0" });
    const old = first.notebook.beliefs.find((b) => b.source === "taught")!;
    const second = applyAssessment(
      first.notebook,
      assessment({
        claims: [{ pipStatement: "x^5 becomes 5x^4.", conceptId: null, correctness: "correct", explained: true }],
        revisedBeliefIds: [old.id, MISC],
        move: "try_to_apply",
        moveTarget: old.id,
      }),
      pack,
      { index: 1, messageId: "m1" },
    );
    expect(second.notebook.beliefs.find((b) => b.id === old.id)!.status).toBe("corrected");
    // A starting misconception can't be "revised" away; it needs a real correction.
    expect(second.notebook.beliefs.find((b) => b.misconceptionId === MISC)!.status).toBe("misconception");
    // Pip applies the new version, never the one taken back.
    const replacement = second.notebook.beliefs.find((b) => b.statement === "x^5 becomes 5x^4.")!;
    expect(second.assessment.moveTarget).toBe(replacement.id);
  });
});

describe("sanitizeMove", () => {
  it("replaces an unknown move", () => {
    const a = sanitizeMove(assessment({ move: "explain_answer" as never }), createNotebook(pack));
    expect(a.move).toBe("admit_confusion");
  });

  it("points voice_misconception at an unvoiced active misconception when the target is invalid", () => {
    // The voiced one is already corrected, so Pip may bring up the next.
    const voiced = recordVoiced(createNotebook(pack), pack.misconceptions[0].id);
    const nb = { ...voiced, beliefs: voiced.beliefs.map((b) => (b.misconceptionId === pack.misconceptions[0].id ? { ...b, status: "corrected" as const } : b)) };
    const a = sanitizeMove(assessment({ move: "voice_misconception", moveTarget: "nonsense" }), nb);
    expect(a.moveTarget).toBe(pack.misconceptions[1].id);
  });

  it("falls back to asking to be taught when no misconception is left and nothing was taught", () => {
    let nb = createNotebook(pack);
    nb = { ...nb, beliefs: nb.beliefs.map((b) => ({ ...b, status: "corrected" as const })) };
    const a = sanitizeMove(assessment({ move: "voice_misconception", moveTarget: MISC }), nb);
    expect([a.move, a.moveTarget]).toEqual(["ask_to_learn", null]);
  });

  it("says it doesn't know either whenever the assessor finds the student doesn't know and taught nothing", () => {
    const nb = { ...createNotebook(pack), moves: ["voice_misconception"] as Assessment["move"][] };
    const a = sanitizeMove(assessment({ move: "voice_misconception", moveTarget: MISC, studentDoesNotKnow: true }), nb);
    expect([a.move, a.moveTarget]).toEqual(["both_stuck", null]);
    // Not when they also taught something in the same message.
    const claim = { pipStatement: "I think it's 2x", conceptId: null, correctness: "unclear" as const, explained: false };
    expect(sanitizeMove(assessment({ move: "ask_why", studentDoesNotKnow: true, claims: [claim] }), nb).move).not.toBe("both_stuck");
  });

  it("doesn't summarize before anything was taught: voices one belief instead", () => {
    const a = sanitizeMove(assessment({ move: "summarize_back" }), createNotebook(pack));
    expect(a.move).toBe("voice_misconception");
  });

  it("lets the next misconception come up once the open one has gone uncorrected for OPEN_HOLD_TURNS moves", () => {
    const base = createNotebook(pack);
    const other = pack.misconceptions.find((m) => m.id !== MISC)!.id;
    const moves = (n: number) => ["voice_misconception", ...Array(n).fill("ask_to_learn")] as Assessment["move"][];
    const voiced = { ...base, voicedMisconceptionIds: [MISC] };
    // Still within the hold: Pip stays on the open one.
    expect(sanitizeMove(assessment({ move: "voice_misconception", moveTarget: other }), { ...voiced, moves: moves(OPEN_HOLD_TURNS - 1) }).move).toBe("ask_to_learn");
    // Hold expired: the next one may come up, so Pip doesn't restate the first forever.
    const after = sanitizeMove(assessment({ move: "voice_misconception", moveTarget: other }), { ...voiced, moves: moves(OPEN_HOLD_TURNS) });
    expect([after.move, after.moveTarget]).toEqual(["voice_misconception", other]);
  });

  it("keeps one open misconception at a time: no new one until the voiced one is corrected", () => {
    const base = createNotebook(pack);
    const other = pack.misconceptions.find((m) => m.id !== MISC)!.id;
    // Voiced turns ago, still held, other moves since: Pip stays on it.
    const nb = { ...base, voicedMisconceptionIds: [MISC], moves: ["voice_misconception", "ask_to_learn", "push_back"] as Assessment["move"][] };
    const a = sanitizeMove(assessment({ move: "voice_misconception", moveTarget: other }), nb);
    expect([a.move, a.moveTarget]).toEqual(["ask_to_learn", MISC]);
    // Once the student has corrected it, Pip may bring up the next one.
    const fixed = { ...nb, beliefs: nb.beliefs.map((b) => (b.misconceptionId === MISC ? { ...b, status: "corrected" as const } : b)) };
    const b = sanitizeMove(assessment({ move: "voice_misconception", moveTarget: other }), fixed);
    expect([b.move, b.moveTarget]).toEqual(["voice_misconception", other]);
  });

  it("doesn't ask why twice in a row: tries what was taught, or says it's lost", () => {
    const base = createNotebook(pack);
    const taught = { ...base.beliefs[0], id: "b-taught", source: "taught" as const, misconceptionId: null, status: "heard" as const };
    const nb = { ...base, beliefs: [...base.beliefs, taught], moves: ["ask_why"] as Assessment["move"][] };
    expect(sanitizeMove(assessment({ move: "ask_why" }), nb).move).toBe("try_to_apply");
    expect(sanitizeMove(assessment({ move: "ask_why" }), { ...nb, moves: ["ask_for_example"] }).move).toBe("ask_why");
    expect(sanitizeMove(assessment({ move: "redirect" }), { ...nb, moves: ["redirect", "redirect"] }).move).toBe("redirect");
  });

  it("never applies an empty notebook: voices a starting idea instead", () => {
    const nb = createNotebook(pack);
    const a = sanitizeMove(assessment({ move: "try_to_apply" }), nb);
    expect([a.move, a.moveTarget]).toEqual(["voice_misconception", pack.misconceptions[0].id]);
  });

  it("offers one of its own ideas after being lost twice", () => {
    const nb = { ...createNotebook(pack), moves: ["admit_confusion"] as Assessment["move"][] };
    expect(sanitizeMove(assessment({ move: "admit_confusion" }), nb).move).toBe("voice_misconception");
    expect(sanitizeMove(assessment({ move: "admit_confusion" }), { ...nb, moves: ["ask_why"] }).move).toBe("admit_confusion");
  });
});

describe("pipView", () => {
  it("hides correctness verdicts, concept ids and the answer key", () => {
    const { notebook } = applyAssessment(
      createNotebook(pack),
      assessment({ claims: [{ pipStatement: "A", conceptId: "independence-definition", correctness: "incorrect", explained: true }] }),
      pack,
      student(0),
    );
    const text = JSON.stringify(pipView(notebook));
    expect(text).not.toMatch(/incorrect|independence-definition|conceptId|taughtCorrectly/);
    for (const c of pack.concepts) expect(text).not.toContain(c.keyIdea);
    for (const m of pack.misconceptions) expect(text).not.toContain(m.whyWrong);
  });
});

describe("studentView", () => {
  it("never includes hidden verdicts, concept or misconception ids", () => {
    const { notebook } = applyAssessment(
      recordVoiced(createNotebook(pack), MISC),
      assessment({ claims: [{ pipStatement: "So independent means no effect.", conceptId: "independence-definition", correctness: "incorrect", explained: false }] }),
      pack,
      student(0),
    );
    const view = studentView(notebook);
    expect(JSON.stringify(view)).not.toMatch(/taughtCorrectly|incorrect|conceptId|misconceptionId|independence-definition|whyWrong|keyIdea/);
    for (const belief of view) expect(Object.keys(belief).sort()).toEqual(["changedThisTurn", "evidence", "id", "startedWith", "statement", "status"]);
  });

  it("shows a starting misconception only once Pip has said it, or the student changed Pip's mind", () => {
    const fresh = createNotebook(pack);
    expect(studentView(fresh)).toEqual([]);

    const voiced = recordVoiced(fresh, MISC);
    expect(studentView(voiced).map((b) => [b.status, b.startedWith])).toEqual([["believes", true]]);

    const other = pack.misconceptions[1].id;
    const { notebook } = applyAssessment(fresh, assessment({ corrections: [{ misconceptionId: other, targeted: true, explained: true }] }), pack, student(0));
    expect(studentView(notebook).map((b) => b.status)).toEqual(["changed_mind"]);
  });

  it("marks what the latest message added or changed", () => {
    const before = recordVoiced(createNotebook(pack), MISC);
    const { notebook } = applyAssessment(
      before,
      assessment({
        corrections: [{ misconceptionId: MISC, targeted: true, explained: true }],
        claims: [{ pipStatement: "A coin and a die can both happen.", conceptId: null, correctness: "correct", explained: true }],
      }),
      pack,
      student(0),
    );
    const view = studentView(notebook, before);
    expect(view.map((b) => [b.status, b.changedThisTurn, b.evidence])).toEqual([
      ["changed_mind", true, [0]],
      ["understood", true, [0]],
    ]);
    expect(studentView(notebook, notebook).every((b) => !b.changedThisTurn)).toBe(true);
    expect(studentView(notebook).every((b) => !b.changedThisTurn)).toBe(true);
  });
});
