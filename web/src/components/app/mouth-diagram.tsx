"use client";

import { GROUPS, groupOf, isGroupDiagram, REGIONS, regionOf, type Group, type Region } from "@/lib/homework/diagram";
import { cn } from "@/lib/utils";

/**
 * The mouth and throat in section, facing left, for "tap where this sound
 * comes from". Each place a tajweed lesson names is its own shape; the ones
 * the question offers (all of them, as the loader builds it) are tappable.
 *
 * The drawing carries no labels — naming the parts would be the answer — so
 * what was picked is said in words underneath, and every shape is a radio
 * a screen reader announces by name.
 *
 * The sides of the tongue can't be seen in a side view, so they are drawn on
 * a small tongue seen from above, bottom right.
 */
const SHAPES: Record<Region, string> = {
  nose: "M44 138 C48 126 54 114 62 106 C90 98 140 98 172 106 C186 110 194 120 196 132 L196 144 L190 144 C184 138 172 133 150 131 C120 129 92 131 66 138 Z",
  lips: "M44 150 C42 156 44 160 50 162 L60 162 L60 150 Z M46 168 C44 174 46 180 54 182 L62 182 L62 168 Z",
  mouth_hollow: "M64 160 C90 140 140 132 176 140 L192 146 L190 158 C170 152 150 152 130 156 C110 158 90 166 66 172 Z",
  tongue_tip: "M66 172 C78 168 88 165 96 163 L100 190 C88 192 76 190 68 184 Z",
  tongue_middle: "M96 163 C110 159 124 156 138 155 L142 192 C128 193 114 192 100 190 Z",
  tongue_back: "M138 155 C158 153 176 156 190 160 C194 172 194 186 188 196 C172 196 156 194 142 192 Z",
  tongue_sides: "M262 236 C268 226 290 222 330 224 C336 226 338 230 336 234 C300 230 280 232 270 238 Z M262 262 C268 272 290 276 330 274 C336 272 338 268 336 264 C300 268 280 266 270 260 Z",
  throat_top: "M192 146 L212 146 L214 196 L194 196 C196 182 196 168 192 158 Z",
  throat_middle: "M194 198 L214 198 L216 244 L196 244 Z",
  throat_deep: "M196 246 L216 246 L218 296 L198 296 Z",
};

const HEAD = "M150 12 C95 12 62 38 58 78 C56 92 54 100 46 112 L28 134 C26 138 30 141 36 141 L50 142 C48 147 46 151 46 154 C46 158 50 160 54 160 L56 162 C50 165 48 169 48 173 C48 178 52 181 58 182 C56 190 58 200 66 208 C78 218 100 220 116 218 L128 226 L130 298 L236 298 C238 250 262 210 268 160 C274 90 230 12 150 12 Z";
const TONGUE_FROM_ABOVE = "M270 238 C280 232 300 230 336 234 C340 244 340 256 336 264 C300 268 280 266 270 260 C266 254 266 244 270 238 Z";

type DiagramProps = {
  options: { position: number; label: string; correct?: boolean }[];
  /** At most one position: this is a single-answer question. */
  selected: number[];
  onChange?: (next: number[]) => void;
  readOnly?: boolean;
  /** Draw the key against the pick: a teacher's view, or a marked paper. */
  reveal?: boolean;
};

export function MouthDiagram(props: DiagramProps) {
  return isGroupDiagram(props.options) ? <GroupDiagram {...props} /> : <PlaceDiagram {...props} />;
}

/**
 * The five groups have a head of their own, closer in than the one above.
 * Only the five areas are drawn, with head showing between every two of them:
 * teeth and a palate were tried, and read as more things to choose from.
 */
const GROUP_HEAD = "M84 0 C72 14 68 30 62 46 C54 62 36 78 24 92 C19 99 24 106 34 106 L50 108 C50 114 48 118 46 122 L46 176 C42 182 46 188 45 196 C40 210 46 228 64 236 C88 246 118 240 138 246 C152 252 156 262 157 280 L158 340 L286 340 C286 280 292 240 312 200 L340 0 Z";
const GROUP_SHAPES: Record<Group, string> = {
  nose: "M46 98 C50 88 66 76 74 60 C80 46 96 40 120 39 C156 37 194 44 212 62 C224 76 230 96 229 114 C222 104 206 100 188 99 C150 95 96 96 60 103 C54 104 46 104 46 98 Z",
  mouth_hollow: "M68 142 C70 126 90 117 112 115 C142 112 178 113 197 123 C211 131 215 150 215 170 C215 181 211 190 206 194 C204 176 198 158 184 149 C164 139 118 140 96 148 C88 151 81 156 76 162 C70 158 67 150 68 142 Z",
  tongue: "M80 172 C84 160 98 154 116 151 C146 147 174 150 186 162 C198 176 202 202 194 224 C188 234 172 232 158 226 C142 218 118 216 100 208 C84 200 76 186 80 172 Z",
  throat: "M229 136 C233 127 247 128 251 138 C257 176 256 240 254 340 L222 340 C223 296 219 262 210 240 C218 222 226 202 228 182 C229 164 227 148 229 136 Z",
  lips: "M48 117 C38 121 27 130 27 139 C27 147 39 149 50 148 C57 147 59 142 58 134 C57 126 54 119 48 117 Z M50 153 C38 152 28 156 28 164 C28 173 38 180 48 182 C54 181 57 175 58 167 C59 159 57 154 50 153 Z",
};

/** Where each group's name sits on the drawing: the middle of its label. */
const GROUP_LABEL_AT: Record<Group, [number, number]> = {
  nose: [146, 72],
  mouth_hollow: [142, 130],
  tongue: [138, 187],
  throat: [240, 262],
  lips: [66, 199],
};

/** "The tongue (al-lisān)" is labelled "al-lisān" (owner, 2026-12-23). */
const shortName = (g: Group) => /\((.+)\)/.exec(GROUPS[g])![1];

function GroupLabel({ group, mark }: { group: Group; mark?: "right" | "wrong" }) {
  const [x, y] = GROUP_LABEL_AT[group];
  const text = `${mark === "right" ? "✓ " : mark === "wrong" ? "✗ " : ""}${shortName(group)}`;
  const w = text.length * 6 + 12;
  return (
    <g aria-hidden pointerEvents="none">
      <rect
        x={x - w / 2} y={y - 10} width={w} height={20} rx={2} strokeWidth={1.2}
        className={cn("fill-card", mark === "right" ? "stroke-ok" : mark === "wrong" ? "stroke-danger" : "stroke-ink")}
      />
      <text
        x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={600}
        className={mark === "right" ? "fill-ok" : mark === "wrong" ? "fill-danger" : "fill-ink"}
      >
        {text}
      </text>
    </g>
  );
}

/**
 * The five main groups. Cropped to the face and neck, because the whole head
 * leaves the lips too small to hit with a thumb; the lips also take a tap a
 * little outside their line.
 *
 * What was picked is named on the drawing as soon as it is tapped (owner,
 * 2026-12-23); once marked, the answer is named there too.
 */
function GroupDiagram({ options, selected, onChange, readOnly = false, reveal = false }: DiagramProps) {
  const byGroup = new Map(options.map((o) => [groupOf(o.label)!, o] as const));
  const nameOf = (o: { label: string } | undefined) => (o ? groupOf(o.label) : null);
  const picked = nameOf(options.find((o) => selected.includes(o.position)));
  const key = nameOf(options.find((o) => o.correct));
  const live = !readOnly && !!onChange;

  const choose = (g: Group) => {
    if (!live) return;
    onChange!(picked === g ? [] : [byGroup.get(g)!.position]);
  };

  return (
    <div className="space-y-2">
      <svg
        viewBox="14 24 280 276"
        role="radiogroup"
        aria-label="Diagram of the mouth and throat"
        className="mx-auto block w-full max-w-md rounded-lg border border-line bg-page"
      >
        <path d={GROUP_HEAD} className="fill-muted stroke-ink" strokeWidth={2} strokeLinejoin="round" />
        {(Object.keys(GROUP_SHAPES) as Group[]).filter((g) => byGroup.has(g)).map((g) => (
          <g
            key={g}
            role="radio"
            aria-checked={picked === g}
            aria-label={GROUPS[g]}
            tabIndex={live ? 0 : -1}
            onClick={() => choose(g)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                choose(g);
              }
            }}
            className={cn("group outline-none", live && "cursor-pointer")}
          >
            {/* only the lips are small and clear of the rest: a wider band
                round the others would take their neighbours' taps */}
            {g === "lips" && <rect x={14} y={112} width={43} height={74} fill="transparent" />}
            <path
              d={GROUP_SHAPES[g]}
              strokeWidth={1.4}
              strokeLinejoin="round"
              className={cn(
                "stroke-ink/70 transition-colors",
                live && "group-focus-visible:stroke-ink group-focus-visible:[stroke-width:2.8]",
                !reveal && (picked === g ? "fill-ink/45" : cn("fill-card dark:fill-background", live && "group-hover:fill-ink/20")),
                reveal && picked === g && (key === g ? "fill-ok/55" : "fill-danger/50"),
                reveal && picked !== g && (key === g ? "fill-miss" : "fill-card dark:fill-background"),
              )}
            />
          </g>
        ))}
        {picked && <GroupLabel group={picked} mark={reveal ? (picked === key ? "right" : "wrong") : undefined} />}
        {reveal && key && picked !== key && <GroupLabel group={key} mark="right" />}
      </svg>
      {reveal && picked ? (
        <p className="sr-only">
          Picked: {GROUPS[picked]}. {picked !== key && key && <>Answer: {GROUPS[key]}.</>}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {reveal || (readOnly && !picked) ? (
            <span className={cn(reveal && "text-warn")}>Nothing picked.</span>
          ) : readOnly ? null : picked ? (
            "Tap it again to undo, or tap another area."
          ) : (
            "Tap an area on the drawing."
          )}
        </p>
      )}
    </div>
  );
}

function PlaceDiagram({
  options,
  selected,
  onChange,
  readOnly = false,
  reveal = false,
}: DiagramProps) {
  const byRegion = new Map(
    options.flatMap((o) => {
      const r = regionOf(o.label);
      return r ? [[r, o] as const] : [];
    }),
  );
  const picked = options.find((o) => selected.includes(o.position));
  const pickedRegion = picked ? regionOf(picked.label) : null;
  const keyRegion = regionOf(options.find((o) => o.correct)?.label ?? "");

  const choose = (r: Region) => {
    const o = byRegion.get(r);
    if (!o || readOnly || !onChange) return;
    onChange(pickedRegion === r ? [] : [o.position]);
  };

  return (
    <div className="space-y-2">
      <svg
        viewBox="0 0 360 300"
        role="radiogroup"
        aria-label="Diagram of the mouth and throat"
        className="mx-auto block w-full max-w-md rounded-lg border border-line bg-page"
      >
        <path d={HEAD} className="fill-muted/40 stroke-ink" strokeWidth={2} strokeLinejoin="round" />
        {/* The teeth, for bearings. */}
        <path d="M60 152 L64 152 L64 160 M60 172 L64 172 L64 180" className="fill-none stroke-ink/50" strokeWidth={1.5} />
        <path d={TONGUE_FROM_ABOVE} className="fill-page stroke-ink" strokeWidth={1.5} />
        {(Object.keys(SHAPES) as Region[]).map((r) => {
          const offered = byRegion.has(r);
          const isPick = pickedRegion === r;
          const isKey = keyRegion === r;
          return (
            <path
              key={r}
              d={SHAPES[r]}
              role={offered ? "radio" : undefined}
              aria-checked={offered ? isPick : undefined}
              aria-label={offered ? REGIONS[r] : undefined}
              tabIndex={offered && !readOnly ? 0 : -1}
              onClick={() => choose(r)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  choose(r);
                }
              }}
              strokeWidth={1.2}
              className={cn(
                "stroke-ink/70 outline-none transition-colors",
                offered && !readOnly && "cursor-pointer hover:fill-ink/20 focus-visible:stroke-ink focus-visible:[stroke-width:2.5]",
                !reveal && (isPick ? "fill-ink/45" : "fill-background"),
                reveal && isPick && isKey && "fill-ok/55",
                reveal && isPick && !isKey && "fill-danger/50",
                reveal && !isPick && isKey && "fill-miss",
                reveal && !isPick && !isKey && "fill-background",
              )}
            />
          );
        })}
        <text x={303} y={290} textAnchor="middle" className="fill-muted-foreground text-[9px]">
          tongue, from above
        </text>
      </svg>
      <p className="text-xs text-muted-foreground">
        {reveal ? (
          <>
            {pickedRegion ? (
              <span className={pickedRegion === keyRegion ? "text-ok" : "text-danger"}>
                Picked: {REGIONS[pickedRegion]}.
              </span>
            ) : (
              <span className="text-warn">Nothing picked.</span>
            )}{" "}
            {pickedRegion !== keyRegion && keyRegion && <>Answer: {REGIONS[keyRegion]}.</>}
          </>
        ) : pickedRegion ? (
          `You picked: ${REGIONS[pickedRegion]}. Tap it again to undo.`
        ) : readOnly ? (
          "Nothing picked."
        ) : (
          "Tap a place on the drawing."
        )}
      </p>
    </div>
  );
}
