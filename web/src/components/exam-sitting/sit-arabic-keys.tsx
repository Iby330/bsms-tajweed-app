"use client";

import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { LETTER_ROWS, MARKS, TATWEEL } from "./sit-arabic-layout";

/**
 * An Arabic keyboard to press, for a student whose device has none: going to
 * find one would mean leaving the exam. Closed until asked for. It holds no
 * text itself; the answer box does, and `onInsert` and `onDelete` change it.
 */
export function SitArabicKeys({ disabled, onInsert, onDelete }: {
  disabled: boolean;
  onInsert: (text: string) => void;
  onDelete: () => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const shown = open && !disabled;

  return (
    <div className="font-sans font-normal">
      <Button
        variant="ghost" size="lg" className="-ml-2.5 text-muted-foreground"
        aria-expanded={shown} aria-controls={id} disabled={disabled} onClick={() => setOpen(!open)}
      >
        Arabic keyboard
        <svg viewBox="0 0 16 16" aria-hidden="true" className={cn("size-3.5", shown && "rotate-180")}>
          <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Button>
      <div id={id} hidden={!shown}>
        {shown ? (
          <div dir="rtl" role="group" aria-label="Arabic keyboard" className="sit-keys mt-1 space-y-1 border-y border-border bg-secondary py-2 sm:rounded-lg sm:border-x">
            {LETTER_ROWS.map((row, i) => (
              <Row key={i} columns={row.length}>
                {row.map(({ insert }) => (
                  <Key key={insert} label={insert} press={() => onInsert(insert)}>
                    <span lang="ar" className="ar-ui">{insert}</span>
                  </Key>
                ))}
              </Row>
            ))}
            <Row columns={MARKS.length}>
              {MARKS.map(({ insert, label }) => (
                <Key key={insert} label={label ?? insert} press={() => onInsert(insert)}>
                  {/* Larger than a letter: a mark is a small part of its line. */}
                  <span className="-translate-y-1.5 text-3xl leading-none"><span lang="ar" className="ar-ui">{TATWEEL + insert}</span></span>
                </Key>
              ))}
            </Row>
            <Row columns={12}>
              <Key label="Alif waṣlah" span={2} press={() => onInsert("ٱ")}><span lang="ar" className="ar-ui">ٱ</span></Key>
              <Key label="Arabic comma" span={2} press={() => onInsert("،")}><span lang="ar" className="ar-ui">،</span></Key>
              <Key label="Arabic question mark" span={2} press={() => onInsert("؟")}><span lang="ar" className="ar-ui">؟</span></Key>
              <Key label="Space" span={4} press={() => onInsert(" ")}><span className="text-sm">Space</span></Key>
              <Key label="Delete" span={2} press={onDelete}><span className="text-sm">Delete</span></Key>
            </Row>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Row({ columns, children }: { columns: number; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:gap-1" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {children}
    </div>
  );
}

function Key({ label, span = 1, press, children }: { label: string; span?: number; press: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      style={{ gridColumn: `span ${span}` }}
      // Keeps the box focused if it is. Not on pointerdown as well: cancelling
      // that stops the browser sending the mousedown, which is what moves focus.
      onMouseDown={(e) => e.preventDefault()}
      onClick={press}
      className="flex h-11 min-w-0 cursor-pointer touch-manipulation items-center justify-center rounded-md border border-ink-3 bg-card text-base leading-none sm:text-xl text-foreground outline-none select-none hover:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/60 active:bg-primary/25"
    >
      {children}
    </button>
  );
}
