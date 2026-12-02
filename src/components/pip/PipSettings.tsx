"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { parsePipLook, sameLook } from "@/lib/pipLook";
import { PipCustomizer } from "./PipCustomizer";
import { usePipLookSave } from "./usePipLookSave";

/** "Your Pip" on the profile: the customiser with a Save button. */
export function PipSettings({ image }: { image: string | null }) {
  const saved = parsePipLook(image);
  const [look, setLook] = useState(saved);
  const [confirmed, setConfirmed] = useState(false);
  const { save, saving, error } = usePipLookSave();
  const dirty = !sameLook(look, saved);

  const onSave = async () => {
    setConfirmed(false);
    if (await save(look)) setConfirmed(true);
  };

  return (
    <div className="flex flex-col gap-6">
      <PipCustomizer value={look} onChange={(next) => { setLook(next); setConfirmed(false); }} />
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={onSave} disabled={!dirty} loading={saving}>
          {saving ? "Saving…" : "Save your Pip"}
        </Button>
        {confirmed && !dirty && (
          <span role="status" className="text-sm font-medium text-leaf-deep">
            Saved. This is how Pip looks everywhere now.
          </span>
        )}
      </div>
    </div>
  );
}
