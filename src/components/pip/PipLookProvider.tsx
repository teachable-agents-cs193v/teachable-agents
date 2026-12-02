"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_LOOK, type PipLook } from "@/lib/pipLook";

const PipLookContext = createContext<PipLook>(DEFAULT_LOOK);

/**
 * The logged-in student's Pip, for every LearnerAvatar on the page. The root
 * layout reads it from the session on the server, so a chat row, a card and an
 * empty state all draw the same Pip without each page passing it down.
 */
export function PipLookProvider({ look, children }: { look: PipLook; children: ReactNode }) {
  return <PipLookContext.Provider value={look}>{children}</PipLookContext.Provider>;
}

export const usePipLook = () => useContext(PipLookContext);
