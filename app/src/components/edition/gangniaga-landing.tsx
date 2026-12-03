import { Link } from "@tanstack/react-router";
import { LivingAnimationPreview } from "@/components/agents/living-gang";
import { BrandLockup } from "@/components/edition/gangniaga-brand";
import { GangniagaCapabilities } from "@/components/edition/gangniaga-capabilities";
import { GangniagaProductDemo } from "@/components/edition/gangniaga-product-demo";
import {
  NiagaIcon,
  type NiagaIconName,
} from "@/components/edition/niaga-icons";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { THE_GANG } from "@/lib/gang-characters";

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
          <a href="#how-it-works">For teams</a>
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
          <div className="niaga-hero-intro">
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
              Set the goal with your AI CEO, coordinate specialist Bots in
              Project Rooms, and approve decisions in the Boardroom. Use the
              same workspace for workflows, customers, knowledge and connected
              tools.
            </p>
            <div className="niaga-hero-actions">
              <Button size="lg" render={<Link to="/sign" />}>
                Launch GANGNIAGA <NiagaIcon name="arrow-right" size={20} />
              </Button>
              <Button
                variant="outline"
                size="lg"
                render={<a href="#capabilities" />}
              >
                Explore capabilities
              </Button>
            </div>
          </div>
          <GangniagaProductDemo />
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
                  alt=""
                  width="72"
                  height="128"
                  loading="lazy"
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
          <p className="niaga-kicker">02 / WHO IT’S FOR</p>
          <h2>One workspace for the people who run the business.</h2>
        </div>
        <div className="niaga-flow-grid">
          {[
            [
              "01",
              "Founders & owners",
              "Set the mandate with THE BOSS. Review the proposed plan, budget and evidence before approving what goes ahead.",
              "ceo",
            ],
            [
              "02",
              "Operations teams",
              "Keep tasks and working files in Project Rooms. Turn repeatable work into workflows and scheduled routines.",
              "delegation",
            ],
            [
              "03",
              "Builders & admins",
              "Connect approved tools and models, set access and approval rules, and review activity as work progresses.",
              "admin",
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
      <GangniagaCapabilities />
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
