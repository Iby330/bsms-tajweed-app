import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/lib/exam-sitting/actions", () => ({ createSitting: vi.fn() }));

import type { Paper } from "@/lib/exam-builder/types";
import { createSitting } from "@/lib/exam-sitting/actions";
import { ExportMenu } from "./export-menu";

afterEach(cleanup);

it("puts a copy of the paper online and goes to it, or stays and says why not", async () => {
  vi.mocked(createSitting).mockResolvedValueOnce({ ok: false, error: "No questions yet." }).mockResolvedValueOnce({ ok: true, id: "s1" });
  render(<ExportMenu paper={{ id: "p1", status: "draft", code: "EOT1", season: "26/27", shared: false } as Paper} bankCount={0} onSetFinal={async () => {}} />);
  fireEvent.click(screen.getByRole("button", { name: /Print/ }));
  fireEvent.click(await screen.findByRole("menuitem", { name: /Put online/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Put online" }));
  expect((await screen.findByRole("alert")).textContent).toBe("No questions yet.");
  expect(push).not.toHaveBeenCalled();
  await waitFor(() => fireEvent.click(screen.getByRole("button", { name: "Put online" })));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/teacher/exam-builder/online/s1"));
  expect(createSitting).toHaveBeenCalledWith("p1");
});
