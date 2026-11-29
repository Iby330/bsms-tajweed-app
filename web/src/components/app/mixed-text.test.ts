import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MixedText, isHonorific, splitRuns } from "./mixed-text";

describe("splitRuns", () => {
  it("pure Latin → single LTR run", () => {
    expect(splitRuns("What is Mad ul Asli otherwise known as?")).toEqual([
      { ar: false, text: "What is Mad ul Asli otherwise known as?" },
    ]);
  });

  it("pure Arabic → single RTL run", () => {
    expect(splitRuns("مد طبيعي")).toEqual([{ ar: true, text: "مد طبيعي" }]);
  });

  it("verse embedded in a Latin question (real HW 3 prompt shape)", () => {
    const runs = splitRuns("How many times does Idhaar occur in this verse? ٱلَّذِىٓ");
    expect(runs).toHaveLength(2);
    expect(runs[0]).toEqual({
      ar: false,
      text: "How many times does Idhaar occur in this verse? ",
    });
    expect(runs[1].ar).toBe(true);
    expect(runs[1].text).toBe("ٱلَّذِىٓ");
  });

  it("multi-word verse stays ONE Arabic run (spaces don't split it)", () => {
    const runs = splitRuns("حَبًّا وَنَبَاتًا");
    expect(runs).toHaveLength(1);
    expect(runs[0]).toEqual({ ar: true, text: "حَبًّا وَنَبَاتًا" });
  });

  it("mixed answer style: 'mad طبيعي/ original/natural' (real student answer)", () => {
    const runs = splitRuns("mad طبيعي/ original/natural");
    // mad → [ar]طبيعي → /original/natural ; slash after Arabic is Latin-run
    expect(runs.map((r) => r.ar)).toEqual([false, true, false]);
    expect(runs[1].text).toBe("طبيعي");
    expect(runs[2].text).toBe("/ original/natural");
  });

  it("alternating segments round-trip losslessly", () => {
    const s = "Rule: الإدغام means merging — القلقلة is echoing.";
    expect(splitRuns(s).map((r) => r.text).join("")).toBe(s);
  });

  it("harakat and shadda stay inside the Arabic run", () => {
    const runs = splitRuns("say بِسْمِ ٱللَّهِ loudly");
    expect(runs.map((r) => r.ar)).toEqual([false, true, false]);
    // rule: boundary whitespace attaches to the PRECEDING run (space is
    // bidi-neutral, renders identically either side of the isolate)
    expect(runs[1].text).toBe("بِسْمِ ٱللَّهِ ");
    expect(runs[2].text).toBe("loudly");
  });

  it("keeps ﷺ in the English it honours, not cut out as an Arabic quotation", () => {
    expect(splitRuns("Why should we reflect on the life of the Prophet ﷺ?")).toEqual([
      { ar: false, text: "Why should we reflect on the life of the Prophet ﷺ?" },
    ]);
    expect(splitRuns("the Messenger ﷺ and بِسْمِ")).toEqual([
      { ar: false, text: "the Messenger ﷺ and " },
      { ar: true, text: "بِسْمِ" },
    ]);
  });

  it("keeps ﷺ in an Arabic run it follows", () => {
    expect(splitRuns("قال النبي ﷺ")).toEqual([{ ar: true, text: "قال النبي ﷺ" }]);
  });

  it("empty and whitespace-only input", () => {
    expect(splitRuns("")).toEqual([]);
    expect(splitRuns("   ")).toEqual([{ ar: false, text: "   " }]);
  });
});

describe("isHonorific", () => {
  it("is the honorific said after a name, as a whole run", () => {
    for (const t of ["رضي الله عنه", "رضي الله عنها", " رضي الله عنها ", "رضي الله عنهما", "رضي الله عنهم", "عليه السلام", "عليها السلام", "عليه الصلاة والسلام"]) {
      expect(isHonorific(t)).toBe(true);
    }
  });

  it("is not a verse, a term, or a phrase that only contains one", () => {
    for (const t of ["ٱلرَّحْمَٰنِ", "مد طبيعي", "قال رضي الله عنه", "رضي الله عنه قال", "السلام عليكم"]) {
      expect(isHonorific(t)).toBe(false);
    }
  });

  it("splits out of an English sentence as its own Arabic run", () => {
    const runs = splitRuns("What did the year in which Khadija رضي الله عنها passed away become known as?");
    expect(runs.filter((r) => r.ar).map((r) => isHonorific(r.text))).toEqual([true]);
  });
});

describe("MixedText spacing", () => {
  const html = (text: string) => renderToStaticMarkup(createElement(MixedText, { text, variant: "auto" }));

  it("keeps the space after an Arabic phrase outside its right-to-left span", () => {
    const out = html("Ja'far رضي الله عنه answered");
    expect(out).toContain('class="ar-honorific ar-inline">رضي الله عنه</span> <span dir="ltr">answered</span>');
  });

  it("leaves the spaces inside a phrase alone", () => {
    expect(html("رضي الله عنها")).toContain(">رضي الله عنها</span>");
  });
});

describe("MixedText punctuation", () => {
  it("lets a comma sit against the Arabic phrase before it", () => {
    const out = renderToStaticMarkup(createElement(MixedText, { text: "'Isa son of Maryam عليه السلام, so the king", variant: "auto" }));
    expect(out).toContain('class="ar-honorific ar-inline ar-before-punct">عليه السلام</span><span dir="ltr">, so the king</span>');
  });
});
