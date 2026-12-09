import { useQueries, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type CSSProperties, useEffect, useState } from "react";
import { NiagaIcon } from "@/components/edition/niaga-icons";
import { agentListQueryOptions } from "@/lib/agents/queries";
import {
  botActivityQueryOptions,
  botAttentionQueryOptions,
} from "@/lib/bot-lifecycle/queries";
import { gangCharacterCopy, THE_GANG } from "@/lib/gang-characters";
import { appConfig } from "@/lib/generated/application-config";
import { spriteLayout } from "@/lib/living-agent-atlas";
import {
  freshActivity,
  type LivingStatus,
  PETDEX_ROWS,
  petdexRowFor,
  resolveLivingStatus,
} from "@/lib/living-agent-state";
import { useUiLanguage } from "@/lib/ui-language";

type Character = (typeof THE_GANG)[number];
// Optional source-derived master artwork and reviewed strips. Vite embeds local assets; no user-supplied URLs.
// The portable artwork pack may be installed without changing the engine or its security scope.
let artwork: Record<string, string> = {};
// Vite expands this at build time; the Bun unit-test runtime has no glob transform.
try {
  artwork = import.meta.glob<string>("/src/assets/brand/pixel/living/*.png", {
    eager: true,
    query: "?url",
    import: "default",
  });
} catch {
  /* static master fallback */
}
const asset = (name: string) =>
  artwork[`/src/assets/brand/pixel/living/${name}`];
const icons = {
  unknown: "more",
  quiet: "more",
  paused: "pause",
  working: "automation",
  handoff: "delegation",
  approval: "approval",
  waiting: "memory",
  failed: "close",
  review: "check",
} as const;

/** Load and validate the actual asset before enabling animation; malformed art falls back to the master. */
function LivingSprite({
  src,
  phase,
  pilot,
  master,
  fallback,
}: {
  src: string;
  phase: LivingStatus["phase"];
  pilot: boolean;
  master: string;
  fallback: string;
}) {
  const [dimensions, setDimensions] = useState<{
    width: number;
    height: number;
  }>();
  const layout =
    dimensions &&
    spriteLayout(phase, dimensions.width, dimensions.height, pilot);
  return (
    <>
      {layout ? (
        <span
          className="niaga-living-sprite niaga-atlas-sprite"
          aria-hidden="true"
          style={
            {
              backgroundImage: `url("${src}")`,
              "--sprite-columns": `${layout.columns * 100}%`,
              "--sprite-rows": `${layout.rows * 100}%`,
              "--sprite-row": `${layout.rowPercent}%`,
              "--sprite-end": `${layout.endPercent}%`,
              "--sprite-frames": layout.frames,
              "--sprite-duration": `${layout.durationMs}ms`,
            } as CSSProperties
          }
        />
      ) : (
        <img
          className="niaga-living-art"
          src={master}
          alt=""
          loading="lazy"
          onError={(e) => {
            if (e.currentTarget.getAttribute("src") !== fallback)
              e.currentTarget.src = fallback;
          }}
        />
      )}
      <img
        hidden
        src={src}
        alt=""
        onLoad={(e) =>
          setDimensions({
            width: e.currentTarget.naturalWidth,
            height: e.currentTarget.naturalHeight,
          })
        }
        onError={() => setDimensions(undefined)}
      />
    </>
  );
}

/** A full reviewed atlas takes precedence; the original working strip is an honest pilot fallback. */
export function LivingCharacter({
  character,
  status,
  reducedMotion = false,
}: {
  character: Character;
  status: LivingStatus;
  reducedMotion?: boolean;
}) {
  const row = petdexRowFor(status.phase);
  const atlas = asset(`${character.id}-atlas.png`);
  const pilot =
    !atlas && status.phase === "working" && character.id === "boss"
      ? asset("boss-working.png")
      : undefined;
  const master = asset(`${character.id}-master.png`) ?? character.image;
  const sprite =
    status.phase !== "unknown" && status.phase !== "paused"
      ? (atlas ?? pilot)
      : undefined;
  return (
    <div
      className="niaga-living-stage"
      data-phase={status.phase}
      data-reduced-motion={reducedMotion ? "true" : undefined}
      data-petdex-row={PETDEX_ROWS.indexOf(row)}
    >
      {sprite ? (
        <LivingSprite
          key={sprite}
          src={sprite}
          phase={status.phase}
          pilot={!!pilot}
          master={master}
          fallback={character.image}
        />
      ) : (
        <img
          className="niaga-living-art"
          src={master}
          alt=""
          loading="lazy"
          onError={(e) => {
            if (e.currentTarget.getAttribute("src") !== character.image)
              e.currentTarget.src = character.image;
          }}
        />
      )}
      <span
        className="niaga-living-state"
        data-phase={status.phase}
        title={status.detail}
      >
        <NiagaIcon name={icons[status.phase]} size={16} /> {status.label}
      </span>
    </div>
  );
}

/** Mounted only on the authenticated dashboard; no roster/status requests on the public page.
 * Match exact approved deployment IDs AND seeds, never a copied profile seed alone.
 */
export function LivingGangPanel() {
  const language = useUiLanguage();
  const bm = language === "bm";
  const roster = useQuery(agentListQueryOptions());
  const attention = useQuery(botAttentionQueryOptions());
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 5_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const characters =
    roster.isSuccess && !roster.isError
      ? THE_GANG.flatMap((character) => {
          const profile = roster.data.find(
            (p) =>
              p.id === character.seed &&
              p.avatarSeed === character.seed &&
              !p.hidden,
          );
          return profile ? [{ character, profile }] : [];
        })
      : [];
  const results = useQueries({
    queries: characters.map(({ profile }) => ({
      ...botActivityQueryOptions(profile.id),
      enabled:
        attention.isSuccess &&
        attention.data.some((a) => a.agentId === profile.id),
      retry: false,
      refetchIntervalInBackground: false,
    })),
  });
  if (appConfig.brand.tenantId !== "gangniaga") return null;
  if (roster.isPending)
    return (
      <p className="niaga-living-note">
        {bm ? "Menyemak pasukan…" : "Checking workforce…"}
      </p>
    );
  if (roster.isError)
    return (
      <p className="niaga-living-note" role="status">
        {bm
          ? "Status pasukan tidak tersedia."
          : "Workforce status unavailable."}
      </p>
    );
  if (!characters.length)
    return (
      <p className="niaga-living-note">
        {bm
          ? "Tiada Bot THE GANG dalam senarai yang boleh kau lihat."
          : "No mapped THE GANG Bots in your visible roster."}
      </p>
    );
  return (
    <section
      className="niaga-living-gang"
      aria-label={bm ? "Status Aktiviti Bot" : "Living Agent Status"}
    >
      <div className="niaga-living-heading">
        <span className="niaga-kicker">
          {bm
            ? "THE GANG / AKTIVITI DIREKODKAN"
            : "THE GANG / TRACKED ACTIVITY"}
        </span>
        <div className="niaga-living-links">
          <Link to="/boardroom">{bm ? "Bilik Lembaga" : "Boardroom"}</Link>
          <Link to="/welcome">
            {bm ? "Tentang GANGNIAGA" : "About GANGNIAGA"}
          </Link>
          <Link to="/bots">
            {bm ? "Lihat Bot" : "View Bots"}{" "}
            <NiagaIcon name="arrow-right" size={16} />
          </Link>
        </div>
      </div>
      <div className="niaga-living-grid">
        {characters.map(({ character, profile }, i) => {
          const result = results[i];
          const observedAt = Math.max(
            now,
            attention.dataUpdatedAt,
            result?.dataUpdatedAt ?? 0,
          );
          const status = resolveLivingStatus({
            attention: attention.data?.find((a) => a.agentId === profile.id),
            activity: result?.data,
            language,
            fresh:
              !!result &&
              freshActivity(attention, observedAt) &&
              freshActivity(result, observedAt),
          });
          return (
            <Link
              className="niaga-living-card"
              key={profile.id}
              to="/bots/$agentId"
              params={{ agentId: profile.id }}
              aria-label={`${character.name}: ${status.label}`}
            >
              <LivingCharacter character={character} status={status} />
              <span className="niaga-living-name">{character.name}</span>
              <span className="niaga-living-role">
                {gangCharacterCopy(character, language).role}
              </span>
            </Link>
          );
        })}
      </div>
      <p className="niaga-living-note">
        {bm
          ? "Aktiviti daripada rekod Bot yang dibenarkan dikemas kini setiap 10–15 saat. Status sesi datang daripada pelayan yang menjawab, bukan petunjuk sambungan keseluruhan."
          : "Activity from your authorized Bot records, refreshed every 10–15s. Runtime evidence comes from the responding server; it is not a global online indicator."}
      </p>
    </section>
  );
}

/** Public artwork demonstration: never invokes the Bot activity API or executes a task. */
export function LivingAnimationPreview() {
  const bm = useUiLanguage() === "bm";
  const [working, setWorking] = useState(true);
  const status: LivingStatus = working
    ? {
        phase: "working",
        label: bm
          ? "Sedang bekerja (demo animasi)"
          : "Working (animation demo)",
        detail: bm
          ? "Pratonton karya, bukan tugasan sebenar."
          : "An artwork preview, not a live task.",
      }
    : {
        phase: "quiet",
        label: bm
          ? "Watak pegun (demo animasi)"
          : "Static master (animation demo)",
        detail: bm ? "Lukisan watak asal." : "The original character artwork.",
      };
  return (
    <section className="niaga-section niaga-living-preview" id="living-agent">
      <div className="niaga-section-heading">
        <p className="niaga-kicker">
          {bm ? "THE GANG / DEMO WATAK" : "THE GANG / LIVING AGENT DEMO"}
        </p>
        <h2>{bm ? "Setiap watak ada peranan." : "Characters with purpose."}</h2>
        <p>
          {bm
            ? "Animasi kerja enam bingkai, diinspirasikan oleh Petdex."
            : "A six-frame working animation inspired by Petdex."}
        </p>
      </div>
      <div className="niaga-living-preview-layout">
        <LivingCharacter character={THE_GANG[0]} status={status} />
        <div>
          <p className="niaga-kicker">
            {bm ? "THE BOSS / DEMO KARYA" : "THE BOSS / ARTWORK DEMO"}
          </p>
          <p>
            {bm
              ? "Tukar paparan untuk melihat lukisan asal atau animasi kerja. Demo ini tidak menunjukkan aktiviti sebenar atau menjalankan Bot."
              : "Switch between the original artwork and the working animation. This demo does not show live activity or run a Bot."}
          </p>
          <button
            className="niaga-preview-toggle"
            type="button"
            aria-pressed={working}
            onClick={() => setWorking((v) => !v)}
          >
            {working
              ? bm
                ? "Lihat watak pegun"
                : "Show static character"
              : bm
                ? "Lihat animasi kerja"
                : "Show working animation"}
          </button>
          <p className="niaga-living-note">
            {bm
              ? "Ruang kerja menggunakan aktiviti Bot yang dibenarkan, bukan suis demo ini."
              : "The signed-in workspace uses authorized Bot activity, not this demo switch."}
          </p>
        </div>
      </div>
    </section>
  );
}
