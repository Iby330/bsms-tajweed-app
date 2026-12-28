import type { ReactNode } from "react";

/** The one card every screen but the exam itself is: whose exam it is, and what to know now. */
export function SitCard({ title, name, children }: { title: string; name: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-xl space-y-5 rounded-xl border border-border bg-card p-5 text-card-foreground sm:p-8">
      <header className="space-y-2">
        <h1 className="text-2xl leading-tight break-words">{title}</h1>
        <p className="text-muted-foreground">
          You are sitting this exam as <b className="text-foreground">{name}</b>
        </p>
      </header>
      {children}
    </div>
  );
}
