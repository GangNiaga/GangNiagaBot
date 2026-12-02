import {
  CashForecastProps,
  CASH_FORECAST_DESCRIPTION,
  CASH_FORECAST_EXAMPLE,
  calculateForecast,
  type CashForecastInput,
} from "@openbot/shared/ceo-cash-forecast";
import { useState, type ReactNode } from "react";
import { z } from "zod";
import type { GalleryComponent } from "@/lib/copilot/gallery-registry";
import { GalleryFrame } from "./frame";

const shortText = z.string().trim().min(1).max(1000);
const cardTitle = z.string().trim().min(1).max(120);
const evidenceItem = z.object({
  label: shortText,
  reference: shortText,
  status: z.enum(["verified", "reported", "unverified"]),
});
const BusinessProposalProps = z.object({
  title: cardTitle,
  objective: shortText,
  recommendation: shortText,
  alternatives: z.array(shortText).max(5),
  assumptions: z.array(shortText).max(8),
  risks: z.array(shortText).max(8),
  decisionNeeded: shortText,
  evidence: z.array(evidenceItem).max(10),
});
const ProjectTimelineProps = z.object({
  title: cardTitle,
  milestones: z
    .array(
      z.object({
        label: shortText,
        owner: shortText,
        due: shortText,
        status: z.enum(["planned", "in_progress", "blocked", "verified"]),
        reference: shortText.optional(),
      }),
    )
    .min(1)
    .max(16),
});
const OptionMatrixProps = z
  .object({
    title: cardTitle,
    criteria: z.array(shortText).min(1).max(6),
    options: z
      .array(
        z.object({
          label: shortText,
          assessments: z.array(shortText).min(1).max(6),
        }),
      )
      .min(2)
      .max(6),
  })
  .refine(
    (v) => v.options.every((o) => o.assessments.length === v.criteria.length),
    "Each option needs one assessment per criterion",
  );
const RevenueSensitivityProps = z.object({
  title: cardTitle,
  targetMyr: z.number().finite().positive().max(1000000000),
  rateMyrPerThousand: z.number().finite().positive().max(1000000),
  basis: z.enum(["assumption", "user_supplied", "source_reported"]),
  source: shortText.optional(),
});
const EvidenceLedgerProps = z.object({
  title: cardTitle,
  entries: z.array(evidenceItem).min(1).max(16),
});
const UnitEconomicsProps = z.object({
  title: cardTitle,
  priceMyr: z.number().finite().positive().max(100000000),
  variableCostMyr: z.number().finite().nonnegative().max(100000000),
  adSpendMyr: z.number().finite().nonnegative().max(100000000),
  units: z.number().int().nonnegative().max(10000000),
  basis: z.enum(["assumption", "user_supplied", "source_reported"]),
  source: shortText.optional(),
});
const ExecutiveBriefingProps = z.object({
  title: cardTitle,
  period: shortText,
  findings: z
    .array(
      z.object({
        area: shortText,
        finding: shortText,
        reference: shortText,
        status: z.enum(["verified", "reported", "unverified"]),
      }),
    )
    .min(1)
    .max(8),
  decisions: z.array(shortText).max(5),
});

function withStableKeys<T>(items: readonly T[], base: (item: T) => string) {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const raw = base(item);
    const count = (seen.get(raw) ?? 0) + 1;
    seen.set(raw, count);
    return { item, key: count === 1 ? raw : `${raw}#${count}` };
  });
}

function List({ values }: { values: string[] }) {
  return values.length ? (
    <ul className="list-disc space-y-1 pl-5">
      {withStableKeys(values, (v) => v).map(({ item: v, key }) => (
        <li key={key}>{v}</li>
      ))}
    </ul>
  ) : (
    <span className="text-muted-foreground">None supplied</span>
  );
}
function Section({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section className="space-y-1">
      <h4 className="text-xs font-semibold text-muted-foreground">{name}</h4>
      {children}
    </section>
  );
}
function Evidence({
  entries,
}: {
  entries: z.infer<typeof EvidenceLedgerProps>["entries"];
}) {
  return (
    <ul className="divide-y">
      {withStableKeys(entries, (e) => `${e.label}|${e.reference}`).map(
        ({ item: e, key }) => (
          <li key={key} className="space-y-1 py-2 break-words">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-medium">{e.label}</span>
              <span className="text-xs text-muted-foreground">{e.status}</span>
            </div>
            <p className="text-xs text-muted-foreground">{e.reference}</p>
          </li>
        ),
      )}
    </ul>
  );
}
function Proposal(p: z.infer<typeof BusinessProposalProps>) {
  return (
    <GalleryFrame title={p.title} caption="Proposal — not an approval">
      <div className="space-y-3 text-sm break-words">
        <Section name="Objective">{p.objective}</Section>
        <Section name="Recommendation">{p.recommendation}</Section>
        <Section name="Alternatives">
          <List values={p.alternatives} />
        </Section>
        <Section name="Assumptions">
          <List values={p.assumptions} />
        </Section>
        <Section name="Risks">
          <List values={p.risks} />
        </Section>
        <Section name="Evidence">
          <Evidence entries={p.evidence} />
        </Section>
        <Section name="Decision to consider">{p.decisionNeeded}</Section>
      </div>
    </GalleryFrame>
  );
}
function Timeline(p: z.infer<typeof ProjectTimelineProps>) {
  return (
    <GalleryFrame
      title={p.title}
      caption="Reported milestones; does not change task state"
    >
      <ol className="divide-y text-sm">
        {p.milestones.map((m) => (
          <li
            key={`${m.label}-${m.due}-${m.owner}`}
            className="space-y-1 py-3 break-words"
          >
            <div className="flex flex-wrap justify-between gap-2">
              <strong>{m.label}</strong>
              <span className="text-xs text-muted-foreground">
                {m.status.replaceAll("_", " ")}
              </span>
            </div>
            <p>
              {m.owner} · {m.due}
            </p>
            {m.reference && (
              <p className="text-xs text-muted-foreground">{m.reference}</p>
            )}
          </li>
        ))}
      </ol>
    </GalleryFrame>
  );
}
function Matrix(p: z.infer<typeof OptionMatrixProps>) {
  return (
    <GalleryFrame title={p.title}>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              <th scope="col" className="p-2">
                Option
              </th>
              {p.criteria.map((c) => (
                <th scope="col" key={c} className="p-2">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {p.options.map((o) => (
              <tr key={o.label} className="border-t">
                <th scope="row" className="p-2">
                  {o.label}
                </th>
                {o.assessments.map((v, j) => (
                  <td
                    key={`${o.label}-${p.criteria[j] ?? v}`}
                    className="min-w-24 p-2 break-words"
                  >
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </GalleryFrame>
  );
}
const money = (n: number) =>
  new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(
    n,
  );
function NumericField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="block space-y-1 text-xs">
      <span>{label}</span>
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        className="w-full rounded-md border bg-background p-2 text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
function Sensitivity(p: z.infer<typeof RevenueSensitivityProps>) {
  const [target, setTarget] = useState(String(p.targetMyr));
  const [rate, setRate] = useState(String(p.rateMyrPerThousand));
  const parsed = RevenueSensitivityProps.safeParse({
    ...p,
    targetMyr: Number(target),
    rateMyrPerThousand: Number(rate),
  });
  const views =
    parsed.success && target.trim() && rate.trim()
      ? Math.ceil(
          (parsed.data.targetMyr * 1000) / parsed.data.rateMyrPerThousand,
        )
      : null;
  return (
    <GalleryFrame
      title={p.title}
      caption="Local scenario — not earnings or monetization verification"
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <NumericField
            label="Monthly target (MYR)"
            value={target}
            onChange={setTarget}
          />
          <NumericField
            label="Effective ad revenue / 1,000 views (MYR)"
            value={rate}
            onChange={setRate}
          />
        </div>
        <div aria-live="polite">
          <p className="text-xs text-muted-foreground">
            Required monthly views
          </p>
          <p className="text-xl font-semibold tabular-nums">
            {typeof views === "number" && Number.isSafeInteger(views)
              ? views.toLocaleString("en-MY")
              : "Enter valid positive inputs"}
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          Input basis: {p.basis.replaceAll("_", " ")}. Edited values are
          assumptions. {p.source}
        </p>
      </div>
    </GalleryFrame>
  );
}
function Ledger(p: z.infer<typeof EvidenceLedgerProps>) {
  return (
    <GalleryFrame
      title={p.title}
      caption="Reported evidence; not independent verification"
    >
      <Evidence entries={p.entries} />
    </GalleryFrame>
  );
}
function Economics(p: z.infer<typeof UnitEconomicsProps>) {
  const [price, P] = useState(String(p.priceMyr));
  const [cost, C] = useState(String(p.variableCostMyr));
  const [ads, A] = useState(String(p.adSpendMyr));
  const [units, U] = useState(String(p.units));
  const parsed = UnitEconomicsProps.safeParse({
    ...p,
    priceMyr: Number(price),
    variableCostMyr: Number(cost),
    adSpendMyr: Number(ads),
    units: Number(units),
  });
  const v =
    parsed.success && [price, cost, ads, units].every((x) => x.trim())
      ? parsed.data
      : null;
  const revenue = v ? v.priceMyr * v.units : 0,
    contribution = v ? (v.priceMyr - v.variableCostMyr) * v.units : 0;
  return (
    <GalleryFrame
      title={p.title}
      caption="Local scenario; excludes unentered fixed costs and taxes"
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <NumericField
            label="Selling price / unit (MYR)"
            value={price}
            onChange={P}
          />
          <NumericField
            label="Variable cost / unit (MYR)"
            value={cost}
            onChange={C}
          />
          <NumericField label="Ad spend (MYR)" value={ads} onChange={A} />
          <NumericField
            label="Attributed units sold"
            value={units}
            onChange={U}
          />
        </div>
        {v ? (
          <dl className="grid grid-cols-2 gap-3 text-sm" aria-live="polite">
            {[
              ["Revenue", money(revenue)],
              ["Contribution before ads", money(contribution)],
              ["Contribution after ads", money(contribution - v.adSpendMyr)],
              [
                "Contribution margin",
                (((v.priceMyr - v.variableCostMyr) / v.priceMyr) * 100).toFixed(
                  1,
                ) + "%",
              ],
              [
                "ROAS",
                v.adSpendMyr > 0
                  ? (revenue / v.adSpendMyr).toFixed(2) + "×"
                  : "Not defined",
              ],
              [
                "Break-even ROAS",
                v.priceMyr > v.variableCostMyr
                  ? (v.priceMyr / (v.priceMyr - v.variableCostMyr)).toFixed(2) +
                    "×"
                  : "Not achievable at this margin",
              ],
            ].map(([k, val]) => (
              <div key={k}>
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="font-semibold tabular-nums break-words">
                  {val}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p role="alert">Enter valid scenario inputs.</p>
        )}
        <p className="text-xs text-muted-foreground">
          Input basis: {p.basis.replaceAll("_", " ")}. Edited values are
          assumptions. {p.source}
        </p>
      </div>
    </GalleryFrame>
  );
}
function Briefing(p: z.infer<typeof ExecutiveBriefingProps>) {
  return (
    <GalleryFrame title={p.title} caption={p.period}>
      <div className="space-y-3 text-sm">
        <ul className="divide-y">
          {withStableKeys(p.findings, (f) => `${f.area}|${f.reference}`).map(
            ({ item: f, key }) => (
              <li key={key} className="space-y-1 py-2 break-words">
                <div className="flex flex-wrap justify-between">
                  <strong>{f.area}</strong>
                  <span className="text-xs text-muted-foreground">
                    {f.status}
                  </span>
                </div>
                <p>{f.finding}</p>
                <p className="text-xs text-muted-foreground">{f.reference}</p>
              </li>
            ),
          )}
        </ul>
        <Section name="Decisions to consider">
          <List values={p.decisions} />
        </Section>
      </div>
    </GalleryFrame>
  );
}

function CashForecast(p: CashForecastInput) {
  const [selected, S] = useState<"low" | "base" | "high">("base");
  const [draft, D] = useState(p);
  const v = draft.scenarios[selected];
  const result = calculateForecast(draft, selected);
  const amount = (n: number | null) =>
    n === null ? "Unknown" : money(n / 100);
  const change = (key: keyof typeof v, raw: string) => {
    const value =
      raw.trim() === "" && key === "rateSenPerThousand" ? null : Number(raw);
    if (raw.trim() === "" && key !== "rateSenPerThousand") return;
    const next = {
      ...draft,
      scenarios: { ...draft.scenarios, [selected]: { ...v, [key]: value } },
    };
    const parsed = CashForecastProps.safeParse(next);
    if (parsed.success) D(parsed.data);
  };
  return (
    <GalleryFrame
      title={p.title}
      caption="Illustrative planning model · no external action"
    >
      <div className="space-y-3 min-w-0">
        <div className="flex flex-wrap gap-2">
          {(["low", "base", "high"] as const).map((key) => (
            <button
              type="button"
              key={key}
              aria-pressed={selected === key}
              className={
                "min-h-11 rounded-md border px-3 capitalize " +
                (selected === key ? "bg-muted font-semibold" : "")
              }
              onClick={() => S(key)}
            >
              {key}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground break-words">
          {p.basis} Edited values are local assumptions. Currency inputs use sen
          (100 sen = RM1).
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(
            [
              ["monthlyViews", "Monthly views"],
              [
                "rateSenPerThousand",
                "Ad rate (sen / 1,000 views; empty = unknown)",
              ],
              ["eligibleFromMonth", "Eligibility month (1–13)"],
              ["collectionLagMonths", "Collection lag (months)"],
              ["monthlyAdditionalCashSen", "Monthly extra cost (sen)"],
              ["monthlyVideos", "Videos per month"],
              ["minutesPerVideo", "Minutes per video"],
              ["otherMonthlyMinutes", "Other monthly minutes"],
            ] as const
          ).map(([key, label]) => (
            <NumericField
              key={key}
              label={label}
              value={v[key] === null ? "" : String(v[key])}
              onChange={(raw) => change(key, raw)}
            />
          ))}
        </div>
        <p aria-live="polite" className="text-sm font-medium">
          {result.budgetBreached
            ? "Budget exceeded"
            : "Within stated cash budget"}{" "}
          · {amount(result.totalCostSen)} / {amount(draft.totalBudgetSen)}
        </p>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <dt>Required views / month</dt>
            <dd className="font-semibold">
              {result.requiredViews?.toLocaleString("en-MY") ?? "Unknown"}
            </dd>
          </div>
          <div>
            <dt>Cash received (12 months)</dt>
            <dd className="font-semibold">
              {amount(result.totalCollectedSen)}
            </dd>
          </div>
          <div>
            <dt>Closing cash</dt>
            <dd className="font-semibold">{amount(result.closingCashSen)}</dd>
          </div>
          <div>
            <dt>Owner hours</dt>
            <dd className="font-semibold">
              {(result.ownerMinutes / 60).toLocaleString("en-MY")}
            </dd>
          </div>
        </dl>
        <section
          className="max-w-full overflow-x-auto"
          aria-label="Monthly cash forecast"
        >
          <table className="w-full whitespace-nowrap text-left text-xs">
            <thead>
              <tr>
                {[
                  "Month",
                  "Estimated ads",
                  "Cash received",
                  "Cost",
                  "Closing cash",
                ].map((t) => (
                  <th key={t} scope="col" className="p-2">
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row) => (
                <tr key={row.month} className="border-t">
                  <th scope="row" className="p-2">
                    {row.month}
                  </th>
                  {(
                    [
                      ["revenue", row.revenueSen],
                      ["collected", row.collectedSen],
                      ["cost", row.costSen],
                      ["closing", row.closingCashSen],
                    ] as const
                  ).map(([col, n]) => (
                    <td key={col} className="p-2 tabular-nums">
                      {amount(n)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </GalleryFrame>
  );
}

export const GALLERY: GalleryComponent[] = [
  {
    name: "showCashForecast",
    title: "12-month cash forecast",
    kind: "card",
    summary: "Interactive low/base/high cash flow and budget scenarios.",
    description: CASH_FORECAST_DESCRIPTION,
    parameters: CashForecastProps,
    Component: (props) => {
      const v = CashForecastProps.safeParse(props);
      return v.success ? <CashForecast {...v.data} /> : null;
    },
    preview: CASH_FORECAST_EXAMPLE,
    confirmation: "The component is displayed in the conversation.",
  },
  {
    name: "showBusinessProposal",
    title: "Business proposal",
    kind: "card",
    summary: "Recommendation, alternatives, risks and decision to consider.",
    description:
      "Show a compact proposal for a business decision requested in chat. Label evidence and assumptions honestly. This is not approval, a mandate or execution. Do not use for ordinary replies.",
    parameters: BusinessProposalProps,
    Component: (props) => {
      const v = BusinessProposalProps.safeParse(props);
      return v.success ? <Proposal {...v.data} /> : null;
    },
    preview: {
      title: "Channel pilot (example)",
      objective: "RM5,000/month from advertising",
      recommendation: "Compare original-content niches",
      alternatives: ["Tutorials", "Screen demos"],
      assumptions: ["Additional cash RM0"],
      risks: ["Eligibility and demand uncertain"],
      decisionNeeded: "Whether to proceed with research",
      evidence: [
        {
          label: "Demand",
          reference: "Not researched in this example",
          status: "unverified",
        },
      ],
    },
    confirmation: "The component is displayed in the conversation.",
  },
  {
    name: "showProjectTimeline",
    title: "Project timeline",
    kind: "card",
    summary: "Milestones, owners, dates and progress.",
    description:
      "Show a project timeline when milestones and their dependencies matter. Mark verified only with genuine evidence; label planned owners and dates as such. This does not assign workers, create tasks or change status.",
    parameters: ProjectTimelineProps,
    Component: (props) => {
      const v = ProjectTimelineProps.safeParse(props);
      return v.success ? <Timeline {...v.data} /> : null;
    },
    preview: {
      title: "Research pilot (example)",
      milestones: [
        {
          label: "Gather sources",
          owner: "Proposed: Knowledge",
          due: "Week 1",
          status: "planned",
        },
        {
          label: "Review assumptions",
          owner: "Proposed: Finance",
          due: "Week 2",
          status: "planned",
        },
      ],
    },
    confirmation: "The component is displayed in the conversation.",
  },
  {
    name: "showOptionMatrix",
    title: "Option comparison",
    kind: "card",
    summary: "Compare alternatives against common criteria.",
    description:
      "Compare two to six options using aligned criteria when a tradeoff benefits from a table. Assessments are text, not invented rankings. Do not claim a decision has been approved.",
    parameters: OptionMatrixProps,
    Component: (props) => {
      const v = OptionMatrixProps.safeParse(props);
      return v.success ? <Matrix {...v.data} /> : null;
    },
    preview: {
      title: "Production options (example)",
      criteria: ["Cash cost", "Owner time"],
      options: [
        { label: "Tutorials", assessments: ["RM0 assumed", "High"] },
        { label: "Screen demos", assessments: ["RM0 assumed", "Medium"] },
      ],
    },
    confirmation: "The component is displayed in the conversation.",
  },
  {
    name: "showRevenueSensitivity",
    title: "Revenue sensitivity",
    kind: "card",
    summary: "Interactive advertising revenue target calculator.",
    description:
      "Show an interactive calculator for advertising revenue targets when useful. Use effective creator advertising revenue per 1,000 views, not advertiser CPM. Label the rate basis; never invent verified earnings. No spending or financial action.",
    parameters: RevenueSensitivityProps,
    Component: (props) => {
      const v = RevenueSensitivityProps.safeParse(props);
      return v.success ? <Sensitivity {...v.data} /> : null;
    },
    preview: {
      title: "Advertising (example)",
      targetMyr: 5000,
      rateMyrPerThousand: 5,
      basis: "assumption",
    },
    confirmation: "The component is displayed in the conversation.",
  },
  {
    name: "showEvidenceLedger",
    title: "Evidence ledger",
    kind: "card",
    summary: "Evidence references and reported verification status.",
    description:
      "Show an evidence ledger when a decision depends on several sources. References must be real or explicitly missing. Verification statuses are reported by the model, not independent proof from this component.",
    parameters: EvidenceLedgerProps,
    Component: (props) => {
      const v = EvidenceLedgerProps.safeParse(props);
      return v.success ? <Ledger {...v.data} /> : null;
    },
    preview: {
      title: "Research evidence (example)",
      entries: [
        {
          label: "Demand evidence",
          reference: "Not collected yet",
          status: "unverified",
        },
      ],
    },
    confirmation: "The component is displayed in the conversation.",
  },
  {
    name: "showUnitEconomics",
    title: "SKU margin and ROAS",
    kind: "card",
    summary: "Interactive local scenario calculator for unit economics.",
    description:
      "Show SKU margin and ROAS sensitivity only when the person needs to compare financial inputs. Use MYR, variable cost per unit excluding ads, ad spend and units attributable to that spend. State input basis. This is a scenario, not a verified ledger, quote or purchase.",
    parameters: UnitEconomicsProps,
    Component: (props) => {
      const v = UnitEconomicsProps.safeParse(props);
      return v.success ? <Economics {...v.data} /> : null;
    },
    preview: {
      title: "SKU scenario (example)",
      priceMyr: 100,
      variableCostMyr: 60,
      adSpendMyr: 200,
      units: 10,
      basis: "assumption",
    },
    confirmation: "The component is displayed in the conversation.",
  },
  {
    name: "showExecutiveBriefing",
    title: "Executive briefing",
    kind: "card",
    summary: "Compact briefing of sourced business findings and decisions.",
    description:
      "Show a concise executive briefing only when asked for a multi-domain briefing. Read authorized data first or explicitly label missing evidence. Do not invent live collections, campaigns or routines. Never use for routine summaries.",
    parameters: ExecutiveBriefingProps,
    Component: (props) => {
      const v = ExecutiveBriefingProps.safeParse(props);
      return v.success ? <Briefing {...v.data} /> : null;
    },
    preview: {
      title: "Morning briefing (example)",
      period: "Illustrative only",
      findings: [
        {
          area: "Collections",
          finding: "No live records checked",
          reference: "Source not provided",
          status: "unverified",
        },
      ],
      decisions: ["Check authorized collections data"],
    },
    confirmation: "The component is displayed in the conversation.",
  },
];
