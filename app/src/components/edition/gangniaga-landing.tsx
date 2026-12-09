import { Link } from "@tanstack/react-router";
import { LivingAnimationPreview } from "@/components/agents/living-gang";
import { BrandLockup } from "@/components/edition/gangniaga-brand";
import {
  NiagaIcon,
  type NiagaIconName,
} from "@/components/edition/niaga-icons";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { UiLanguageSelect } from "@/components/ui-language-select";
import { gangCharacterCopy, THE_GANG } from "@/lib/gang-characters";
import { useUiLanguage } from "@/lib/ui-language";

const capabilities: readonly {
  title: string;
  detail: string;
  titleBm: string;
  detailBm: string;
  icon: NiagaIconName;
}[] = [
  {
    title: "AI workforce",
    detail: "Direct your Bots and organize specialist work in one workspace.",
    titleBm: "Pasukan AI",
    detailBm:
      "Beri arahan kepada bot dan susun kerja pakar dalam satu ruang kerja.",
    icon: "workforce",
  },
  {
    title: "Computer use",
    detail: "Inspect, navigate and use available browser and computer tools.",
    titleBm: "Penggunaan komputer",
    detailBm:
      "Semak, layari dan gunakan alat pelayar serta komputer yang tersedia.",
    icon: "computer-use",
  },
  {
    title: "Knowledge & SOPs",
    detail: "Work with your approved files, skills and knowledge.",
    titleBm: "Pengetahuan dan SOP",
    detailBm: "Gunakan fail, kemahiran dan pengetahuan yang diluluskan.",
    icon: "knowledge",
  },
  {
    title: "Workflows",
    detail: "Organize recurring tasks and existing automations.",
    titleBm: "Aliran kerja",
    detailBm: "Susun tugas berulang dan automasi yang sedia ada.",
    icon: "workflow",
  },
  {
    title: "Governance",
    detail: "Review scoped actions, permissions and approval rules.",
    titleBm: "Tadbir urus",
    detailBm: "Semak tindakan, kebenaran dan peraturan kelulusan.",
    icon: "approval",
  },
  {
    title: "Developer workspace",
    detail:
      "Use the existing Studio, browser, files and terminal when available.",
    titleBm: "Ruang kerja pembangun",
    detailBm: "Gunakan Studio, pelayar, fail dan terminal apabila tersedia.",
    icon: "terminal",
  },
];

export function GangniagaLanding() {
  const { dark, setDark } = useTheme();
  const language = useUiLanguage();
  const bm = language === "bm";
  const t = (en: string, ms: string) => (bm ? ms : en);
  return (
    <main className="niaga-landing" id="niaga-top">
      <a className="niaga-skip" href="#niaga-content">
        {t("Skip to content", "Langkau ke kandungan")}
      </a>
      <header className="niaga-landing-header">
        <a
          href="#niaga-top"
          aria-label={t("GANGNIAGA home", "Laman utama GANGNIAGA")}
        >
          <BrandLockup />
        </a>
        <nav
          aria-label={t("Product navigation", "Navigasi produk")}
          className="niaga-landing-nav"
        >
          <a href="#the-gang">THE GANG</a>
          <a href="#capabilities">{t("Capabilities", "Keupayaan")}</a>
          <a href="#how-it-works">{t("How it works", "Cara ia berfungsi")}</a>
        </nav>
        <div className="niaga-header-actions !flex-wrap">
          <UiLanguageSelect />
          <Button
            variant="outline"
            size="icon"
            aria-label={
              dark
                ? t("Use light theme", "Guna tema cerah")
                : t("Use dark theme", "Guna tema gelap")
            }
            onClick={() => setDark(!dark)}
          >
            <NiagaIcon name="settings" size={20} />
          </Button>
          <Button render={<Link to="/sign" />}>
            {t("Open workspace", "Buka ruang kerja")}{" "}
            <NiagaIcon name="arrow-right" size={20} />
          </Button>
        </div>
      </header>
      <section id="niaga-content" className="niaga-hero niaga-grid-surface">
        <div className="niaga-hero-inner">
          <p className="niaga-kicker">
            <span className="niaga-square" />{" "}
            {t("AI BUSINESS OPERATING SYSTEM", "SISTEM OPERASI PERNIAGAAN AI")}{" "}
            / NIAGA-PIXEL
          </p>
          <h1 className="niaga-display" lang="en">
            <span>Bring the GANG.</span>
            <br />
            <span className="niaga-accent">We'll handle the NIAGA.</span>
          </h1>
          <p className="niaga-hero-copy">
            {t(
              "One workspace for your AI workforce. Plan with your assistant, work with specialist Bots, review outcomes and stay in control.",
              "Satu ruang kerja untuk pasukan AI kau. Rancang dengan pembantu, agihkan tugas kepada bot pakar dan semak hasilnya.",
            )}
          </p>
          <div className="niaga-hero-actions">
            <Button size="lg" render={<Link to="/sign" />}>
              {t("Launch GANGNIAGA", "Buka GANGNIAGA")}{" "}
              <NiagaIcon name="arrow-right" size={20} />
            </Button>
            <Button variant="outline" size="lg" render={<a href="#the-gang" />}>
              {t("Meet THE GANG", "Kenali THE GANG")}
            </Button>
          </div>
          <section
            className="niaga-terminal-preview"
            aria-label={t("Illustrative workflow", "Contoh aliran kerja")}
          >
            <div className="niaga-terminal-top">
              <span>
                {t("WORKSPACE / ILLUSTRATION", "RUANG KERJA / CONTOH")}
              </span>
              <NiagaIcon name="terminal" size={20} />
            </div>
            <div className="niaga-terminal-line">
              <span className="niaga-accent">&gt;</span>{" "}
              {t(
                "owner: define the outcome",
                "pemilik: tetapkan hasil yang dikehendaki",
              )}
            </div>
            <div className="niaga-terminal-line">
              <span className="niaga-accent">&gt;</span>{" "}
              {t("assistant: prepare a plan", "pembantu: sediakan rancangan")}
            </div>
            <div className="niaga-terminal-line">
              <span className="niaga-accent">&gt;</span>{" "}
              {t(
                "review: approve permitted execution",
                "semakan: luluskan tindakan yang dibenarkan",
              )}
            </div>
            <p className="niaga-demo-note">
              {t(
                "Example only. Available actions depend on your deployment and grants.",
                "Contoh sahaja. Tindakan yang tersedia bergantung pada pemasangan dan kebenaran kau.",
              )}
            </p>
          </section>
        </div>
      </section>
      <section className="niaga-section" id="the-gang">
        <div className="niaga-section-heading">
          <p className="niaga-kicker">
            01 / {t("CHARACTER COLLECTION", "KOLEKSI WATAK")}
          </p>
          <h2>{t("Meet THE GANG.", "Kenali THE GANG.")}</h2>
          <p>
            {t(
              "Premium pixel streetwear. Different minds, one mission.",
              "Gaya jalanan piksel. Kepakaran berbeza, satu misi.",
            )}
          </p>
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
                <p className="niaga-kicker">
                  {gangCharacterCopy(character, language).role}
                </p>
                <p>{gangCharacterCopy(character, language).description}</p>
              </div>
            </article>
          ))}
        </div>
        <p className="niaga-demo-note">
          {t(
            "Character collection, not a live list of connected or authorized Bots.",
            "Koleksi watak, bukan senarai langsung bot yang disambungkan atau diberi kebenaran.",
          )}
        </p>
      </section>
      <LivingAnimationPreview />
      <section className="niaga-section" id="how-it-works">
        <div className="niaga-section-heading">
          <p className="niaga-kicker">
            02 / {t("OPERATING PRINCIPLES", "PRINSIP OPERASI")}
          </p>
          <h2>
            {t(
              "Your business. Your control.",
              "Perniagaan kau. Kau yang kawal.",
            )}
          </h2>
        </div>
        <div className="niaga-flow-grid">
          {[
            [
              "01",
              t("Direct", "Beri arahan"),
              t("Set the objective and scope.", "Tetapkan matlamat dan skop."),
              "ceo",
            ],
            [
              "02",
              t("Coordinate", "Selaras kerja"),
              t(
                "Prepare a plan and select permitted specialists.",
                "Sediakan rancangan dan pilih pakar yang dibenarkan.",
              ),
              "delegation",
            ],
            [
              "03",
              t("Review & execute", "Semak dan jalankan"),
              t(
                "Use approved tools and inspect evidence.",
                "Gunakan alat yang diluluskan dan semak bukti.",
              ),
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
          <p className="niaga-kicker">03 / {t("CAPABILITIES", "KEUPAYAAN")}</p>
          <h2>{t("Built for real work.", "Dibina untuk kerja sebenar.")}</h2>
          <p>
            {t(
              "Shared workspace, tools and review controls. Check your runtime for availability.",
              "Ruang kerja bersama, alat dan kawalan semakan. Semak fungsi yang tersedia dalam persekitaran kau.",
            )}
          </p>
        </div>
        <div className="niaga-capability-grid">
          {capabilities.map((item) => (
            <article key={item.title} className="niaga-feature-card">
              <NiagaIcon name={item.icon} size={32} />
              <h3>{bm ? item.titleBm : item.title}</h3>
              <p>{bm ? item.detailBm : item.detail}</p>
            </article>
          ))}
        </div>
      </section>
      <footer className="niaga-landing-footer">
        <div className="niaga-footer-content">
          <BrandLockup />
          <h2>{t("Build your GANG.", "Bina GANG kau.")}</h2>
          <p lang="en">Bring the GANG. We'll handle the NIAGA.</p>
          <Button size="lg" render={<Link to="/sign" />}>
            {t("Open your workspace", "Buka ruang kerja kau")}{" "}
            <NiagaIcon name="arrow-right" size={20} />
          </Button>
        </div>
        <div className="niaga-footer-pattern" aria-hidden="true" />
      </footer>
    </main>
  );
}
