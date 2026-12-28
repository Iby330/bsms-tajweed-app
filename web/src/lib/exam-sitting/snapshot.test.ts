import { describe, expect, it } from "vitest";
import type { LoadedPaper, PaperItemWithImages } from "@/lib/exam-builder/queries";
import type { Section } from "@/lib/exam-builder/types";
import { buildSnapshot, imagePaths, quranRefs, studentPaper } from "./snapshot";

const SECRET = "SECRET-MARK-SCHEME";
const BANK_ID = "bank-question-id";

const section = (id: string, position: number, over: Partial<Section> = {}): Section => ({
  id, paper_id: "paper", position, title: `Section ${id}`, kind: "questions", practical: null, ...over,
});
const item = (id: string, section_id: string, position: number, over: Partial<PaperItemWithImages> = {}): PaperItemWithImages => ({
  id, section_id, position, paper_id: "paper", bank_question_id: BANK_ID, kind: "short", prompt: `Prompt ${id}`,
  prompt_images: [], prompt_quran: null, options: null, select_many: false, answer: `${SECRET} ${id}`,
  marks: 1, answer_lines: 2, imageUrls: { "bank/original.png": "https://signed.example/original" }, ...over,
});

function loaded(): LoadedPaper {
  return {
    paper: {
      id: "paper", owner_id: "owner", name: "Teacher's own label", title: "End of Term 1", date_label: "10 January",
      duration_label: "1 hour", notes: ["Answer every question."], code: "EOT1", season: "26/27", status: "final",
      shared: false, created_at: "", updated_at: "", updated_by: null, finalised_at: null, published_at: null,
    },
    // out of order on purpose
    sections: [
      section("b", 2),
      section("a", 1),
      section("r", 3, { title: "Practical: Surah Al-Fatihah" }),
      section("p", 4, { kind: "practical", title: "Hifdh", practical: { rows: 3, marks: 9, columns: ["Verse"] } }),
    ],
    items: [
      item("b1", "b", 1, { marks: 2.5, prompt_images: ["bank/p1.png", "bank/p2.png"] }),
      item("a2", "a", 2, {
        kind: "mcq", select_many: true, answer_lines: 0, prompt_quran: { surah: 112, from_ayah: 1, to_ayah: 2 },
        options: [
          { text: "Ikhfāʾ", image: "bank/o1.png", correct: true },
          { text: "Iẓhār", image: null, correct: false, quran: { surah: 1, from_ayah: 1, to_ayah: 1, circle: { word: 1, x: 0.5, w: 0.1 } } },
          { text: "", image: "bank/p1.png", correct: false },
        ],
      }),
      item("a1", "a", 1),
      item("r1", "r", 1, { prompt: "Recite ayah one", prompt_quran: { surah: 1, from_ayah: 2, to_ayah: 2 }, marks: 4 }),
      item("p1", "p", 1, { prompt: "Hidden hifdh prompt" }),
      item("x1", "gone", 1, { prompt: "Orphan" }),
    ],
    bankUsedIn: { [BANK_ID]: ["EOT1 25/26"] },
  };
}

/** Every key at any depth. */
function keys(v: unknown): string[] {
  if (Array.isArray(v)) return v.flatMap(keys);
  if (typeof v !== "object" || v === null) return [];
  return Object.entries(v).flatMap(([k, x]) => [k, ...keys(x)]);
}

describe("buildSnapshot", () => {
  it("orders sections and items by position", () => {
    const s = buildSnapshot(loaded());
    expect(s.sections.map((x) => x.id)).toEqual(["a", "b", "r", "p"]);
    expect(s.items.map((x) => x.id)).toEqual(["a1", "a2", "b1", "r1", "p1"]);
  });

  it("keeps the header and the answers, and drops what the sitting does not need", () => {
    const s = buildSnapshot(loaded());
    expect(s.paper).toEqual({
      title: "End of Term 1", date_label: "10 January", duration_label: "1 hour",
      notes: ["Answer every question."], code: "EOT1", season: "26/27",
    });
    expect(s.items[0].answer).toBe(`${SECRET} a1`);
    expect(s.items[1].options?.[0].correct).toBe(true);
    expect(JSON.stringify(s)).not.toContain("signed.example");
  });

  it("is a deep copy", () => {
    const src = loaded();
    const s = buildSnapshot(src);
    const before = JSON.stringify(s);
    src.paper.notes.push("changed");
    src.items[1].options![0].text = "changed";
    src.items[0].prompt_images.push("changed");
    src.sections[3].practical!.columns.push("changed");
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe("studentPaper", () => {
  // through JSON, as it comes back from the jsonb column
  const paper = () => studentPaper(JSON.parse(JSON.stringify(buildSnapshot(loaded()))));

  it("never carries an answer, a correct flag or a bank id", () => {
    const json = JSON.stringify(paper());
    expect(json).not.toContain(SECRET);
    expect(json).not.toContain(BANK_ID);
    expect(json).not.toContain('"answer"');
    expect(json).not.toContain('"correct"');
    const all = new Set(keys(paper()));
    for (const k of ["answer", "correct", "bank_question_id", "position", "paper_id", "imageUrls"]) expect(all.has(k)).toBe(false);
  });

  it("does not pass on fields it does not know, at any depth", () => {
    const s = JSON.parse(JSON.stringify(buildSnapshot(loaded())));
    s.answerKey = SECRET;
    s.paper.hint = SECRET;
    s.sections[0].hint = SECRET;
    s.items[1].hint = SECRET;
    s.items[1].options[0].hint = SECRET;
    s.items[1].options[1].quran.hint = SECRET;
    s.items[1].options[1].quran.circle.hint = SECRET;
    s.items[1].prompt_quran.hint = SECRET;
    expect(JSON.stringify(studentPaper(s))).not.toContain(SECRET);
  });

  it("does not show the options left on a question that became a written one", () => {
    const src = loaded();
    src.items[2].options = [{ text: "Left over", image: "bank/left.png", correct: true }];
    src.items[2].select_many = true;
    const p = studentPaper(buildSnapshot(src));
    expect(p.items[0]).toMatchObject({ id: "a1", options: [], selectMany: false });
    expect(JSON.stringify(p)).not.toContain("Left over");
  });

  it("turns practical and recitation sections into offline ones with no items", () => {
    const p = paper();
    expect(p.sections).toEqual([
      { id: "a", title: "Section a", kind: "questions", marksTotal: 2 },
      { id: "b", title: "Section b", kind: "questions", marksTotal: 2.5 },
      { id: "r", title: "Practical: Surah Al-Fatihah", kind: "offline", marksTotal: 4 },
      { id: "p", title: "Hifdh", kind: "offline", marksTotal: 9 },
    ]);
    expect(p.items.map((i) => i.id)).toEqual(["a1", "a2", "b1"]);
    expect(JSON.stringify(p)).not.toMatch(/Recite ayah|Hidden hifdh|Orphan/);
  });

  it("numbers as on the printed paper and carries what the page needs", () => {
    const p = paper();
    expect(p.items.map((i) => i.number)).toEqual([1, 2, 1]);
    expect(p.title).toBe("End of Term 1");
    expect(p.items[1]).toEqual({
      id: "a2", sectionId: "a", number: 2, kind: "mcq", prompt: "Prompt a2", promptImages: [],
      promptQuran: { surah: 112, from_ayah: 1, to_ayah: 2 }, selectMany: true, marks: 1, answerLines: 0,
      options: [
        { text: "Ikhfāʾ", image: "bank/o1.png", quran: null },
        { text: "Iẓhār", image: null, quran: { surah: 1, from_ayah: 1, to_ayah: 1, circle: { word: 1, x: 0.5, w: 0.1 } } },
        { text: "", image: "bank/p1.png", quran: null },
      ],
    });
  });

  it("takes an empty paper", () => {
    const src = loaded();
    src.sections = [];
    src.items = [];
    const p = studentPaper(buildSnapshot(src));
    expect(p).toMatchObject({ sections: [], items: [] });
    expect(imagePaths(p)).toEqual([]);
    expect(quranRefs(p)).toEqual([]);
  });
});

describe("imagePaths and quranRefs", () => {
  it("collect from prompts and options, shown questions only", () => {
    const p = studentPaper(buildSnapshot(loaded()));
    expect(imagePaths(p).sort()).toEqual(["bank/o1.png", "bank/p1.png", "bank/p2.png"]);
    expect(quranRefs(p).map((r) => r.surah)).toEqual([112, 1]);
  });
});
