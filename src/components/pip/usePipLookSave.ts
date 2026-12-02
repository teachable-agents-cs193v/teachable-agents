"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";
import { serializePipLook, type PipLook } from "@/lib/pipLook";

/**
 * Saves a look on the account through Better Auth's own update-user endpoint
 * (`users.image`, see src/lib/pipLook.ts). That refreshes the Navbar's session,
 * and router.refresh() re-renders the server components, so every Pip on the
 * page changes at once. Returns whether it worked; the caller shows the result.
 */
export function usePipLookSave() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (look: PipLook): Promise<boolean> => {
    setSaving(true);
    setError(null);
    // The client returns `{ error }` rather than throwing, but the network can still throw.
    const failed = await authClient.updateUser({ image: serializePipLook(look) }).then(
      ({ error }) => !!error,
      () => true,
    );
    setSaving(false);
    if (failed) {
      setError("Couldn't save your Pip. Please try again.");
      return false;
    }
    router.refresh();
    return true;
  };

  return { save, saving, error };
}
