import { describe, expect, it } from "vitest";
import {
  ACCESSORIES,
  DEFAULT_LOOK,
  HAIR_STYLES,
  OUTFITS,
  hasSavedLook,
  parsePipLook,
  sameLook,
  serializePipLook,
  type PipLook,
} from "../pipLook";

describe("Pip's look", () => {
  it("round-trips every combination through the stored image value", () => {
    for (const hair of HAIR_STYLES)
      for (const outfit of OUTFITS)
        for (const accessory of ACCESSORIES) {
          const look: PipLook = { hair, outfit, accessory };
          expect(parsePipLook(serializePipLook(look))).toEqual(look);
        }
  });

  it("stores a token, not a URL", () => {
    expect(serializePipLook({ hair: "curly", outfit: "butter", accessory: "beanie" })).toBe("pip:hair=curly;outfit=butter;accessory=beanie");
  });

  it("is the default for nothing, a URL, or an unrecognised token", () => {
    for (const value of [null, undefined, "", "https://example.com/me.png", "avatar:star", "pip", "PIP:hair=bob"]) {
      expect(parsePipLook(value)).toEqual(DEFAULT_LOOK);
      expect(hasSavedLook(value)).toBe(false);
    }
  });

  it("falls back field by field, so an unknown value never breaks the rest", () => {
    expect(parsePipLook("pip:hair=mohawk;outfit=butter;accessory=monocle;extra=1")).toEqual({ hair: "bob", outfit: "butter", accessory: "none" });
    expect(parsePipLook("pip:outfit=leaf")).toEqual({ ...DEFAULT_LOOK, outfit: "leaf" });
    expect(parsePipLook("pip:")).toEqual(DEFAULT_LOOK);
    expect(hasSavedLook("pip:")).toBe(true);
  });

  it("compares looks by value", () => {
    expect(sameLook(DEFAULT_LOOK, { ...DEFAULT_LOOK })).toBe(true);
    expect(sameLook(DEFAULT_LOOK, { ...DEFAULT_LOOK, accessory: "clip" })).toBe(false);
  });
});
