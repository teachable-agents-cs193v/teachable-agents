/**
 * Everything the app tells students about the AI provider, in one place (the "Where your words go"
 * card, the in-session line and the /ai-data page), plus the learner id that lets a session use
 * AI. Safe to import from the browser and the server.
 *
 * Facts about Anthropic come only from the pages in PROVIDER_SOURCES, as checked on SOURCES_CHECKED.
 * Re-check them before changing any wording here. If the deployment's LLM_MODEL_* stop being
 * Claude models (server.ts sends any other model name to the OpenAI-compatible LLM_* provider),
 * this copy is wrong and must change with it.
 */

/**
 * Set to true only after Anthropic has enabled Zero Data Retention for our organization (it's an
 * arrangement made through Anthropic's sales team, not a console switch). It changes what we say
 * Anthropic keeps.
 */
export const ZDR_ENABLED = false;

export const PROVIDER = "Anthropic";

/** The model Pip's AI calls use (LLM_MODEL_ASSESSOR / LLM_MODEL_PIP in the deployment). */
export const MODELS = ["Claude Haiku 5.5 (claude-haiku-5-5)"] as const;

export const SOURCES_CHECKED = "November 30, 2026";

export const PROVIDER_SOURCES = [
  {
    label: "Anthropic Privacy Center: How long do you store my organization's data? (July 1, 2026)",
    href: "https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data",
  },
  {
    label: "Anthropic Privacy Center: Is my data used for model training? (August 18, 2026)",
    href: "https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training",
  },
  { label: "Anthropic Commercial Terms of Service (effective June 17, 2025)", href: "https://www.anthropic.com/legal/commercial-terms" },
  { label: "Claude API docs: Data residency", href: "https://platform.claude.com/docs/en/manage-claude/data-residency" },
  { label: "Anthropic Privacy Policy", href: "https://www.anthropic.com/legal/privacy" },
] as const;

export const DETAILS_HREF = "/ai-data";

/* --------------------------- The learner ids --------------------------- */

/**
 * Stored in teaching_sessions.learner_id when the session is created. Every new session gets
 * AI_LEARNER_ID. Any other value (such as "pip-offline", left over from testing an earlier
 * version) means no AI for that session: see aiAllowed().
 */
export const AI_LEARNER_ID = "pip";

/** True only for sessions that may use the AI models. Unknown ids fail closed (no AI). */
export const aiAllowed = (learnerId: string) => learnerId === AI_LEARNER_ID;

/* ------------------------------- The copy ------------------------------- */

/** What Anthropic keeps of a message's content, depending on ZDR_ENABLED. */
export const RETENTION = ZDR_ENABLED
  ? `${PROVIDER} doesn't store your messages after answering, because we have a Zero Data Retention arrangement with it. It can still keep messages its safety systems flag, or when the law requires it.`
  : `${PROVIDER} deletes your messages and Pip's replies within 30 days. It keeps them longer only if its safety systems flag them as breaking its usage policy, or when the law requires it.`;

/** The short "Where your words go" card on the start screen. */
export const CARD = {
  title: "Where your words go",
  sent: `Your messages in this session, and Pip's notes about them, go to ${PROVIDER}, the company that makes and runs the AI model behind Pip (Claude).`,
  notSent: "Your name, email and account aren't sent, and neither are your other sessions.",
  provider: `${RETENTION} It isn't allowed to train AI models on them.`,
  stored: "We save the session on our server so you can come back to it. You can delete it from My sessions at any time.",
  summary: `Pip's replies are written by AI: your messages in this session go to ${PROVIDER}. Not your name or email.`,
  startButton: "Start teaching Pip",
} as const;

/** The always-visible line on the teach screen. */
export const SESSION_LINE = {
  ai: `AI Pip: your messages in this session go to ${PROVIDER} to write Pip's replies. Not your name or email.`,
  /**
   * No model is answering this session (the server has none configured, or the session's learner
   * id doesn't allow AI): a scripted Pip answers and nothing is sent.
   */
  aiUnavailable: "The AI isn't available right now, so a simpler scripted Pip is answering. Nothing you type leaves our server.",
} as const;

/** The /ai-data page: the full explanation. Each section is a heading and paragraphs or bullets. */
export const DETAILS: { heading: string; body: string[]; bullets?: string[] }[] = [
  {
    heading: `What we send to ${PROVIDER}`,
    body: [
      `Each time you send a message, our server asks ${PROVIDER} up to three questions: one to write down what you taught (in Pip's words), one to check it against the topic's answer key and pick Pip's next move, and one to write Pip's reply. Together these send:`,
    ],
    bullets: [
      "your newest message and the last few messages of this session (yours and Pip's);",
      "Pip's notes about what you've taught it so far in this session;",
      "the topic's learning goal, answer key and Pip's starting mistakes, which we wrote.",
    ],
  },
  {
    heading: "What we never send",
    body: [
      "Your name, your email address, your account id, your password, and your other sessions. The requests come from our server, so your IP address and browser details aren't sent either. If you type something personal into a message, though, it goes along with that message, so please don't.",
    ],
  },
  {
    heading: `What ${PROVIDER} does with it`,
    body: [
      ZDR_ENABLED
        ? `We have a Zero Data Retention arrangement with ${PROVIDER}, so it doesn't store what we send, or what its model answers, after the answer comes back. Even so, ${PROVIDER} says it may keep inputs and outputs that its automated safety systems flag as breaking its usage policy (for up to 2 years), or when the law requires it.`
        : `For its API, ${PROVIDER} says it automatically deletes what we send, and what its model answers, within 30 days. It may keep them longer when its automated safety systems flag them as breaking its usage policy (for up to 2 years), or when the law requires it.`,
      `${PROVIDER}'s commercial terms don't allow it to train models on what we send through its API. Its privacy pages say it would only do so if we chose to allow it, for example by sending it feedback, and we don't.`,
      `${PROVIDER}'s API docs say the model may run in any of its available regions unless a request asks for US-only processing. Pip's requests don't ask, so they may be processed outside the United States. What ${PROVIDER} stores from the API is stored in the United States.`,
      `The model is ${MODELS.join(" and ")}, which ${PROVIDER} makes and runs itself.`,
    ],
  },
  {
    heading: "What we keep",
    body: [
      "Our database keeps each session: what you wrote before starting, the conversation, Pip's notes and our checks of what you taught, and your reflection. In the app, only your account can see it.",
      ZDR_ENABLED
        ? "To delete a session, open My sessions and choose Delete on it. That removes it from our database straight away, and it can't be undone."
        : `To delete a session, open My sessions and choose Delete on it. That removes it from our database straight away, and it can't be undone. It can't reach the copy ${PROVIDER} has; ${PROVIDER} deletes that within 30 days, or keeps it longer only in the cases above.`,
    ],
  },
];
