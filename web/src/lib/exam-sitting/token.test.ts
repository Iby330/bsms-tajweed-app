import { describe, expect, it } from "vitest";
import { isToken, newToken } from "./token";

describe("newToken", () => {
  it("is 32 bytes of base64url, different every time", () => {
    const tokens = Array.from({ length: 200 }, newToken);
    expect(new Set(tokens).size).toBe(200);
    for (const t of tokens) {
      expect(isToken(t)).toBe(true);
      expect(Buffer.from(t, "base64url")).toHaveLength(32);
    }
  });
});

describe("isToken", () => {
  it("refuses anything else", () => {
    const t = "A".repeat(43);
    expect(isToken(t)).toBe(true);
    for (const bad of ["", t.slice(1), `${t}A`, `${t}\n`, `${t.slice(1)}=`, `${t.slice(1)}+`, `${t.slice(1)}/`, `${t.slice(1)}é`]) {
      expect(isToken(bad)).toBe(false);
    }
    for (const bad of [null, undefined, 43, [t], { length: 43 }]) expect(isToken(bad)).toBe(false);
  });
});
