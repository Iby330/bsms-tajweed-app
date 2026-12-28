// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getClaims = vi.fn();
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getClaims } }) }));

import { config, proxy } from "./proxy";
import { SURFACE_HEADER } from "./lib/theme/surface";

const TOKEN = "a".repeat(43);
const go = (path: string) => proxy(new NextRequest(`https://x.test${path}`));

beforeEach(() => getClaims.mockResolvedValue({ data: null }));

describe("proxy, signed out", () => {
  it.each([`/sit/${TOKEN}`, `/sit/${TOKEN}/sync`, "/apply", "/login"])("lets %s through", async (path) => {
    expect((await go(path)).headers.get("location")).toBeNull();
  });

  it.each(["/sit", "/sitting", "/teacher/sit/x", "/home", "/apply/x"])("sends %s to the login screen", async (path) => {
    expect((await go(path)).headers.get("location")).toContain("/login");
  });

  it("draws an exam in the viewer's own scheme", async () => {
    expect((await go(`/sit/${TOKEN}`)).headers.get(`x-middleware-request-${SURFACE_HEADER}`)).toBe("app");
  });
});

it("lets a signed-in teacher open a candidate's link", async () => {
  getClaims.mockResolvedValue({ data: { claims: { sub: "t" } } });
  expect((await go(`/sit/${TOKEN}`)).headers.get("location")).toBeNull();
});

it("runs on the exam's paths", () => {
  expect(new RegExp(`^${config.matcher[0]}$`).test(`/sit/${TOKEN}/sync`)).toBe(true);
});
