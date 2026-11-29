import { describe, expect, it } from "vitest";
import { shortOptionRow } from "./option-layout";

const opts = (...texts: string[]) => texts.map((text) => ({ text, image: null, quran: undefined }));

describe("shortOptionRow", () => {
  it("is a row for letters, numbers and short labels", () => {
    expect(shortOptionRow(opts("ن", "ي", "ب", "ت", "ء"))).toBe(true);
    expect(shortOptionRow(opts("1", "2", "3", "4", "5"))).toBe(true);
    expect(shortOptionRow(opts("Ayah 1", "Ayah 3", "Ayah 4"))).toBe(true);
    expect(shortOptionRow(opts("6 Harakat", "3 harakat", "1 harakat"))).toBe(true);
  });

  it("keeps a line each when any option is a phrase", () => {
    expect(shortOptionRow(opts("Ayah 1", "Ayah 3", "No idhaar halqi present"))).toBe(false);
    expect(shortOptionRow(opts("Making a light letter too heavy", "Missing the qalqala on a letter"))).toBe(false);
  });

  it("leaves pictures, typeset words and blank options to their own layout", () => {
    expect(shortOptionRow([{ text: "", image: "a.png", quran: undefined }, { text: "", image: "b.png", quran: undefined }])).toBe(false);
    expect(shortOptionRow([{ text: "1", image: null, quran: { surah: 1, from_ayah: 1, to_ayah: 1 } }, ...opts("2")])).toBe(false);
    expect(shortOptionRow(opts("1", " "))).toBe(false);
    expect(shortOptionRow(opts("1"))).toBe(false);
  });
});
