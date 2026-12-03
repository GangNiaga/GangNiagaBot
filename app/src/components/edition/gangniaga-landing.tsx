import { Link } from "@tanstack/react-router";
import { BrandLockup } from "@/components/edition/gangniaga-brand";
import {
  NiagaIcon,
  type NiagaIconName,
} from "@/components/edition/niaga-icons";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/theme-provider";
import { THE_GANG } from "@/lib/gang-characters";
import { LivingAnimationPreview } from "@/components/agents/living-gang";

const capabilities: readonly {
  title: string;
  detail: string;
  icon: NiagaIconName;
}[] = [
  {
    title: "AI workforce",
    detail: "Direct your Bots and organize specialist work in one workspace.",
    icon: "workforce",
  },
  {
    title: "Computer use",
    detail: "Inspect, navigate and use available browser and computer tools.",
    icon: "computer-use",
  },
  {
    title: "Knowledge & SOPs",
    detail: "Work with your approved files, skills and knowledge.",
    icon: "knowledge",
  },
  {
    title: "Workflows",
    detail: "Organize recurring tasks and existing automations.",
    icon: "workflow",
  },
  {
    title: "Governance",
    detail: "Review scoped actions, permissions and approval rules.",
    icon: "approval",
  },
  {
    title: "Developer workspace",
    detail:
      "Use the existing Studio, browser, files and terminal when available.",
    icon: "terminal",
  },
];

export function GangniagaLanding() {
  const { dark, setDark } = useTheme();
  return (
    <main className="niaga-landing" id="niaga-top">
      <a className="niaga-skip" href="#niaga-content">
        Skip to content
      </a>
      <header className="niaga-landing-header">
        <a href="#niaga-top" aria-label="GANGNIAGA home">
          <BrandLockup />
        </a>
        <nav aria-label="Product navigation" className="niaga-landing-nav">
          <a href="#the-gang">The Gang</a>
          <a href="#capabilities">Capabilities</a>
          <a href="#how-it-works">How it works</a>
        </nav>
        <div className="niaga-header-actions">
          <Button
            variant="outline"
            size="icon"
            aria-label={dark ? "Use light theme" : "Use dark theme"}
            onClick={() => setDark(!dark)}
          >
            <NiagaIcon name="settings" size={20} />
          </Button>
          <Button render={<Link to="/sign" />}>
            Open workspace <NiagaIcon name="arrow-right" size={20} />
          </Button>
        </div>
      </header>
      <section id="niaga-content" className="niaga-hero niaga-grid-surface">
        <div className="niaga-hero-inner">
          <p className="niaga-kicker">
            <span className="niaga-square" /> AI BUSINESS OPERATING SYSTEM /
            NIAGA-PIXEL
          </p>
          <h1 className="niaga-display">
            <span>Bring the GANG.</span>
            <br />
            <span className="niaga-accent">We'll handle the NIAGA.</span>
          </h1>
          <p className="niaga-hero-copy">
            One workspace for your AI workforce. Plan with your assistant, work
            with specialist Bots, review outcomes and stay in control.
          </p>
          <div className="niaga-hero-actions">
            <Button size="lg" render={<Link to="/sign" />}>
              Launch GANGNIAGA <NiagaIcon name="arrow-right" size={20} />
            </Button>
            <Button variant="outline" size="lg" render={<a href="#the-gang" />}>
              Meet the GANG
            </Button>
          </div>
          <section
            className="niaga-terminal-preview"
            aria-label="Illustrative workflow"
          >
            <div className="niaga-terminal-top">
              <span>WORKSPACE / ILLUSTRATION</span>
              <NiagaIcon name="terminal" size={20} />
            </div>
            <div className="niaga-terminal-line">
              <span className="niaga-accent">&gt;</span> owner: define the
              outcome
            </div>
            <div className="niaga-terminal-line">
              <span className="niaga-accent">&gt;</span> assistant: prepare a
              plan
            </div>
            <div className="niaga-terminal-line">
              <span className="niaga-accent">&gt;</span> review: approve
              permitted execution
            </div>
            <p className="niaga-demo-note">
              Example only. Available actions depend on your deployment and
              grants.
            </p>
          </section>
        </div>
      </section>
      <section className="niaga-section" id="the-gang">
        <div className="niaga-section-heading">
          <p className="niaga-kicker">01 / CHARACTER COLLECTION</p>
          <h2>Meet THE GANG.</h2>
          <p>Premium pixel streetwear. Different minds, one mission.</p>
        </div>
        <div className="niaga-gang-grid">
          {THE_GANG.map((character, i) => (
            <article className="niaga-character-card" key={character.id}>
              <div className="niaga-character-art">
                <span className="niaga-character-number">0{i + 1}</span>
                <img
                  src={character.image}
                  alt={character.name}
                  width="72"
                  height="128"
                  loading="lazy"
                  onError={(event) => {
                    if (
                      event.currentTarget.getAttribute("src") !==
                      character.portrait
                    ) {
                      event.currentTarget.src = character.portrait;
                    }
                  }}
                />
              </div>
              <div className="niaga-character-info">
                <h3>{character.name}</h3>
                <p className="niaga-kicker">{character.role}</p>
                <p>{character.description}</p>
              </div>
            </article>
          ))}
        </div>
        <p className="niaga-demo-note">
          Character collection, not a live list of connected or authorized Bots.
        </p>
      </section>
      <LivingAnimationPreview />
      <section className="niaga-section" id="how-it-works">
        <div className="niaga-section-heading">
          <p className="niaga-kicker">02 / OPERATING PRINCIPLES</p>
          <h2>Your business. Your control.</h2>
        </div>
        <div className="niaga-flow-grid">
          {[
            ["01", "Direct", "Set the objective and scope.", "ceo"],
            [
              "02",
              "Coordinate",
              "Prepare a plan and select permitted specialists.",
              "delegation",
            ],
            [
              "03",
              "Review & execute",
              "Use approved tools and inspect evidence.",
              "approval",
            ],
          ].map(([step, title, detail, icon]) => (
            <article className="niaga-feature-card" key={step}>
              <span className="niaga-kicker">{step}</span>
              <NiagaIcon name={icon as NiagaIconName} size={32} />
              <h3>{title}</h3>
              <p>{detail}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="niaga-section" id="capabilities">
        <div className="niaga-section-heading">
          <p className="niaga-kicker">03 / CAPABILITY SYSTEM</p>
          <h2>Built for real work.</h2>
          <p>
            Shared workspace, tools and review controls. Check your runtime for
            availability.
          </p>
        </div>
        <div className="niaga-capability-grid">
          {capabilities.map((item) => (
            <article key={item.title} className="niaga-feature-card">
              <NiagaIcon name={item.icon} size={32} />
              <h3>{item.title}</h3>
              <p>{item.detail}</p>
            </article>
          ))}
        </div>
      </section>
      <footer className="niaga-landing-footer">
        <div className="niaga-footer-content">
          <BrandLockup />
          <h2>Build your GANG.</h2>
          <p>Bring the GANG. We'll handle the NIAGA.</p>
          <Button size="lg" render={<Link to="/sign" />}>
            Open your workspace <NiagaIcon name="arrow-right" size={20} />
          </Button>
        </div>
        <div className="niaga-footer-pattern" aria-hidden="true" />
      </footer>
    </main>
  );
}
