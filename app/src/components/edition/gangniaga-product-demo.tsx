import { useState } from "react";
import {
  NiagaIcon,
  type NiagaIconName,
} from "@/components/edition/niaga-icons";

const stages = [
  {
    id: "mandate",
    label: "Mandate",
    title: "Give THE BOSS one goal.",
    icon: "ceo",
    copy: "The owner sets the outcome and budget. The CEO proposes one plan for review.",
    example: "Build a weekly sales report from approved records. Spend RM0.",
    exampleLabel: "OWNER BRIEF",
  },
  {
    id: "room",
    label: "Project Room",
    title: "Follow the plan in a Project Room.",
    icon: "delegation",
    copy: "Keep tasks, participating Bots and working evidence together in a room with scoped access.",
    example:
      "The Archivist lists approved sources. The Engineer drafts the reporting workflow.",
    exampleLabel: "PROPOSED ASSIGNMENTS",
  },
  {
    id: "boardroom",
    label: "Boardroom",
    title: "Record an owner decision.",
    icon: "boardroom",
    copy: "Review the proposal and its constraints. Choose to approve, amend, defer or reject it.",
    example:
      "Review the draft and its evidence before approving a recurring run.",
    exampleLabel: "DECISION FOR REVIEW",
  },
] as const satisfies readonly {
  id: string;
  label: string;
  title: string;
  icon: NiagaIconName;
  copy: string;
  example: string;
  exampleLabel: string;
}[];

export function GangniagaProductDemo() {
  const [index, setIndex] = useState(0);
  const stage = stages[index] ?? stages[0];
  return (
    <section className="niaga-product-demo" aria-label="Product walkthrough">
      <div className="niaga-demo-banner">
        <span className="niaga-kicker">THE NIAGA LOOP</span>
        <span>Interactive example</span>
      </div>
      <fieldset className="niaga-demo-steps" aria-label="Walkthrough steps">
        {stages.map(({ id, label }, step) => (
          <button
            key={id}
            type="button"
            onClick={() => setIndex(step)}
            aria-pressed={index === step}
          >
            <span aria-hidden="true">0{step + 1}</span>
            {label}
          </button>
        ))}
      </fieldset>
      <div className="niaga-demo-stage" aria-live="polite">
        <NiagaIcon name={stage.icon} size={28} />
        <h2>{stage.title}</h2>
        <p>{stage.copy}</p>
        <div className="niaga-demo-example">
          <span className="niaga-kicker">{stage.exampleLabel}</span>
          <p>{stage.example}</p>
        </div>
      </div>
      <p className="niaga-demo-note">
        Illustrative only. No Bot runs and no workspace data is used.
      </p>
    </section>
  );
}
