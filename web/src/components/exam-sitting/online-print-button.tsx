"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Prints the review once its pictures are in: one still waiting to be scrolled to would print blank. */
export function OnlinePrintButton() {
  const [waiting, setWaiting] = useState(false);
  const print = async () => {
    setWaiting(true);
    const pictures = [...document.querySelectorAll<HTMLImageElement>(".online-review img")];
    for (const p of pictures) p.loading = "eager";
    // A picture that will not load, or takes too long, must not stop the rest printing.
    await Promise.race([
      Promise.allSettled([...pictures.map((p) => p.decode()), document.fonts.ready]),
      new Promise((done) => setTimeout(done, 8000)),
    ]);
    setWaiting(false);
    window.print();
  };
  return (
    <Button variant="outline" size="lg" className="print:hidden" disabled={waiting} onClick={print}>
      <Printer aria-hidden /> {waiting ? "Getting ready…" : "Print"}
    </Button>
  );
}
