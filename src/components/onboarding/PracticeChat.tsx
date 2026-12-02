"use client";

import { useEffect, useRef, useState } from "react";
import { ChatComposer } from "@/components/ChatComposer";
import { ChatMessage } from "@/components/ChatMessage";
import { ThinkingIndicator } from "@/components/ThinkingIndicator";
import { DoodleStar } from "@/components/illustrations/Doodles";
import type { ChatMessage as ChatMessageType, LearnerMood } from "@/lib/types";

/**
 * A three-turn practice lesson for the intro. Pip's lines are fixed and react
 * to the turn, not to the words, so whatever the student writes the loop plays
 * out: Pip asks, gets it wrong, says it back, gets it. Nothing here is saved or
 * sent anywhere; the real lessons go through the server and (when it's on) the AI.
 */
const OPENER = "Let's practise on something small. Why do things fall when you let go of them? Say it the way you'd say it to a friend.";

const REPLIES: { text: string; mood: LearnerMood }[] = [
  { text: "Hmm. So heavier things get pulled harder, which means they fall faster, right? That's what it feels like, anyway.", mood: "confused" },
  {
    text: "Let me say it back. Everything gets pulled the same way, so without air to slow things down, a feather and a rock would land together?",
    mood: "thinking",
  },
  { text: "Oh! I had that wrong before. Got it. In a real lesson I'd keep asking until I could explain it back without any help.", mood: "happy" },
];

/** How many student turns the practice has. */
export const PRACTICE_TURNS = REPLIES.length;

const THINK_MS = 700;

export function PracticeChat({ onProgress }: { onProgress?: (turns: number) => void }) {
  const [messages, setMessages] = useState<ChatMessageType[]>([{ id: "pip-0", role: "learner", text: OPENER, createdAt: new Date().toISOString(), mood: "curious" }]);
  const [turn, setTurn] = useState(0);
  const [thinking, setThinking] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const done = turn >= PRACTICE_TURNS;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [messages, thinking]);

  const send = async (text: string) => {
    if (done || thinking) return;
    const next = turn + 1;
    setMessages((m) => [...m, { id: `you-${next}`, role: "student", text, createdAt: new Date().toISOString() }]);
    setThinking(true);
    await new Promise((r) => setTimeout(r, THINK_MS));
    const reply = REPLIES[turn];
    setMessages((m) => [...m, { id: `pip-${next}`, role: "learner", text: reply.text, createdAt: new Date().toISOString(), mood: reply.mood }]);
    setThinking(false);
    setTurn(next);
    onProgress?.(next);
  };

  return (
    <div className="flex flex-col gap-4">
      <div role="log" aria-label="Practice conversation with Pip" className="flex max-h-[26rem] flex-col gap-4 overflow-y-auto rounded-2xl border border-line bg-ivory p-4 sm:p-5">
        {messages.map((m) => (
          <ChatMessage key={m.id} message={m} />
        ))}
        {thinking && <ThinkingIndicator />}
        {done && (
          <div className="relative mx-auto mt-2 w-fit rotate-2 rounded-2xl bg-butter px-5 py-3 shadow-soft animate-pop" data-testid="practice-done">
            <DoodleStar className="absolute -left-4 -top-4 size-8 text-charcoal" />
            <p className="font-display text-base font-semibold text-charcoal">Pip learned something new!</p>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <ChatComposer
        onSend={send}
        disabled={done || thinking}
        placeholder={done ? "That's the whole loop. Carry on below." : "Explain it to Pip in your own words…"}
        hint="Practice only: nothing you write here is saved or sent anywhere."
        autoFocus
      />
    </div>
  );
}
