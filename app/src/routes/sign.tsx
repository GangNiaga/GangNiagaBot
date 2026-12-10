import { useQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import AgentOrb from "@/components/agents/orb/agent-orb";
import { ProviderLogo } from "@/components/auth/provider-logo";
import { BrandLockup } from "@/components/edition/gangniaga-brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { UiLanguageSelect } from "@/components/ui-language-select";
import {
  providerName,
  signInWith,
  signInWithEmailDomain,
} from "@/lib/auth/client";
import { resumeUrlFor, verifierPathFor } from "@/lib/auth/resume";
import { appConfig } from "@/lib/generated/application-config";
import { searchTextEntry } from "@/lib/search-text";
import { useUiLanguage } from "@/lib/ui-language";
import {
  type AuthProviderId,
  authProvidersQueryOptions,
  currentUserQueryOptions,
} from "../lib/auth/queries";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

const ENTRANCE_SECONDS = 0.4;
const ENTRANCE_STAGGER_SECONDS = 0.08;
const ENTRANCE_OFFSET = "translateY(12px)";

export const Route = createFileRoute("/sign")({
  /*
   * `?flow_id=` is the handle a brokered authorization arrived with, sent here when its session had
   * lapsed. It is a value to carry back, never a place to go: see `resumeUrlFor`.
   *
   * READ AS TEXT WHATEVER THE ROUTER PARSED IT INTO, which is what `searchText` is for: a handle
   * made of digits arrives here as a number and a JSON-shaped one as an object, so a `typeof`
   * guard would drop the correlation for whichever handles the vendor's generator happens to emit
   * — working in testing and losing the return leg's binding in production.
   *
   * The key is omitted rather than set to undefined, for the reason the connected-accounts screen
   * gives for `?connected=`: present-but-undefined makes `search` a required prop on every Link to
   * this route, which is a lot of ripple for a parameter only the verifier sets.
   */
  validateSearch: (search: Record<string, unknown>): { flow_id?: string } =>
    searchTextEntry("flow_id", search.flow_id),
  beforeLoad: async ({ context, search }) => {
    const user = await context.queryClient.ensureQueryData(
      currentUserQueryOptions(),
    );
    if (user) {
      /*
       * Signed in already, so the handle has nowhere to be lost between here and the verifier.
       *
       * `href` rather than `to` because the verifier is an API path, not a router route — and
       * `reloadDocument` because of what follows from that. A redirect the router is left to
       * handle is a navigation INSIDE the app: it resolves the href against the route tree, finds
       * nothing (there is no route for `/api/…`, and there cannot be — the verifier is served by
       * the server, not this build), and `__root.tsx` sends an address it does not know home. The
       * person who was part-way through connecting an app would be dropped on the home screen with
       * the authorization they started abandoned and nothing said about it, because no request for
       * the verifier was ever made. `reloadDocument` makes this a document navigation, which is
       * the only kind that leaves the app and therefore the only kind that arrives.
       */
      const verifier = verifierPathFor(search.flow_id);
      throw verifier
        ? redirect({ href: verifier, reloadDocument: true })
        : redirect({ to: "/" });
    }
    // Loaded here so the screen paints with its buttons rather than painting empty and then
    // growing them, which reads as "no providers" for exactly as long as the request takes.
    await context.queryClient.ensureQueryData(authProvidersQueryOptions());
  },
  component: SignScreen,
});

function SignScreen() {
  const { flow_id: flowId } = Route.useSearch();
  // Which provider is being opened, rather than whether one is: with three buttons, a single
  // boolean would put "Opening…" on all of them.
  const [opening, setOpening] = useState<AuthProviderId | "sso" | null>(null);
  const [error, setError] = useState<{
    detail: string | null;
    provider: AuthProviderId | "sso";
  } | null>(null);
  const { data: options } = useQuery(authProvidersQueryOptions());
  const providers = options?.providers ?? [];
  const isGangniaga = appConfig.brand.tenantId === "gangniaga";
  const bm = useUiLanguage() === "bm" && isGangniaga;
  const [email, setEmail] = useState("");

  /**
   * Sign in through whichever identity provider covers this address.
   *
   * No password is asked for and none is checked here: only the part after the @ is used, to decide
   * which registered provider to hand somebody to.
   */
  async function handleDomainSignIn(submission: React.FormEvent) {
    submission.preventDefault();
    setError(null);
    setOpening("sso");

    try {
      await signInWithEmailDomain(
        email,
        undefined,
        resumeUrlFor(window.location.origin, flowId),
      );
    } catch (caughtError) {
      setError({
        detail: caughtError instanceof Error ? caughtError.message : null,
        provider: "sso",
      });
      setOpening(null);
    }
  }

  async function handleSignIn(provider: AuthProviderId) {
    setError(null);
    setOpening(provider);

    try {
      await signInWith(
        provider,
        undefined,
        resumeUrlFor(window.location.origin, flowId),
      );
    } catch (caughtError) {
      setError({
        detail: caughtError instanceof Error ? caughtError.message : null,
        provider,
      });
      setOpening(null);
    }
  }

  const errorMessage = !error
    ? null
    : bm
      ? error.provider === "sso"
        ? "Tak dapat log masuk dengan akaun syarikat. Semak alamat e-mel dan cuba lagi."
        : `Tak dapat log masuk dengan ${providerName(error.provider)}. Cuba lagi.`
      : (error.detail ??
        (error.provider === "sso"
          ? "No company sign-in is set up for that address."
          : `Couldn't open ${providerName(error.provider)} sign-in. Try again.`));

  const providerButtons = (
    <div className="flex flex-col gap-2">
      {providers.map((provider) => (
        /*
         * Every provider gets the same button, and it is the light-themed outline one
         * rather than the app's filled primary. Google's guidelines require their button be
         * at least as prominent as any other sign-in option and specify its fill and
         * stroke, so making one provider the loud one would break that for the others. The
         * same size and weight throughout is also the honest presentation: a deployment
         * that configured three has three, and none of them is the recommended one.
         */
        <Button
          className={
            isGangniaga
              ? "niaga-sign-provider h-12 w-full justify-start gap-3 px-3 tracking-tight"
              : "h-10 w-full justify-start gap-3 px-3 tracking-tight"
          }
          disabled={opening !== null}
          key={provider}
          onClick={() => handleSignIn(provider)}
          size="lg"
          variant="outline"
        >
          <ProviderLogo provider={provider} />
          {/* Centred against the button, not against the space left of the mark. */}
          <span className="flex-1 text-center">
            {opening === provider
              ? bm
                ? `Membuka ${providerName(provider)}…`
                : `Opening ${providerName(provider)}…`
              : bm
                ? `Teruskan dengan ${providerName(provider)}`
                : `Continue with ${providerName(provider)}`}
          </span>
          {/* Balances the mark so the label sits in the middle of the button. */}
          <span aria-hidden="true" className="size-[18px]" />
        </Button>
      ))}
    </div>
  );

  const prefersReducedMotion = useReducedMotion();
  const hidden = {
    opacity: 0,
    ...(prefersReducedMotion ? {} : { transform: ENTRANCE_OFFSET }),
  };
  const shown = {
    opacity: 1,
    ...(prefersReducedMotion ? {} : { transform: "translateY(0px)" }),
  };

  return (
    <main
      className={
        isGangniaga
          ? "niaga-sign-surface"
          : "flex flex-col h-dvh w-full items-center justify-center -mt-12"
      }
    >
      <motion.div
        animate="shown"
        className={
          isGangniaga
            ? "niaga-sign-form"
            : "flex-1 flex w-full max-w-82 flex-col items-center justify-center p-4"
        }
        initial={isGangniaga ? false : "hidden"}
        variants={{
          hidden: {},
          shown: {
            transition: { staggerChildren: ENTRANCE_STAGGER_SECONDS },
          },
        }}
      >
        {!isGangniaga && (
          <motion.div
            transition={{ duration: ENTRANCE_SECONDS, ease: EASE_OUT }}
            variants={{ hidden, shown }}
            className="flex items-center justify-center"
          >
            <AgentOrb size="56px" />
          </motion.div>
        )}
        {isGangniaga && (
          <div className="niaga-sign-brand flex flex-wrap items-center justify-between gap-2">
            <BrandLockup />
            <UiLanguageSelect />
          </div>
        )}
        <div className={isGangniaga ? "w-full" : "contents"}>
          <motion.h1
            className={
              isGangniaga
                ? "niaga-sign-title font-semibold"
                : "text-2xl font-medium tracking-tight text-center mt-8"
            }
            transition={{ duration: ENTRANCE_SECONDS, ease: EASE_OUT }}
            variants={{ hidden, shown }}
          >
            {isGangniaga ? (
              bm ? (
                "Masuk ke ruang kerja"
              ) : (
                "Sign in to your workspace"
              )
            ) : (
              <>Sign in to {appConfig.brand.productName}</>
            )}
          </motion.h1>
          {isGangniaga && (
            <p className="niaga-sign-copy">
              {bm
                ? "Sambung kerja kau di GANGNIAGA."
                : "Pick up where you left off in GANGNIAGA."}
            </p>
          )}
          <motion.div
            className={isGangniaga ? "mt-5 w-full" : "mt-8 w-full"}
            transition={{ duration: ENTRANCE_SECONDS, ease: EASE_OUT }}
            variants={{ hidden, shown }}
          >
            {options?.ssoRequired ? (
              <p className="mb-3 text-center text-sm text-muted-foreground">
                {bm
                  ? "Organisasi kau mewajibkan log masuk dengan akaun syarikat."
                  : "Your organization requires you to sign in with your company account."}
              </p>
            ) : null}
            {providers.length > 0 && !options?.ssoRequired ? (
              providerButtons
            ) : options?.sso || options?.ssoRequired ? null : (
              <p className="text-center text-sm text-muted-foreground">
                {bm
                  ? "Log masuk belum tersedia. Pentadbir perlu menyediakannya dahulu."
                  : "Sign-in isn't set up yet. An admin has to set it up first."}
              </p>
            )}
            {/*
             * The way in for a company that runs its own identity provider.
             *
             * Below the buttons, because a deployment with both has more people arriving through the
             * buttons: the registered providers are for the companies whose IdP was added by hand.
             */}
            {options?.sso ? (
              <form className="mt-3" onSubmit={handleDomainSignIn}>
                {providers.length > 0 ? (
                  <div className="mb-3 flex items-center gap-3">
                    <Separator className="flex-1" />
                    <span className="text-muted-foreground text-xs">
                      {bm ? "atau" : "or"}
                    </span>
                    <Separator className="flex-1" />
                  </div>
                ) : null}
                <Label className="mb-2" htmlFor="company-email">
                  {bm ? "E-mel syarikat" : "Company email"}
                </Label>
                <Input
                  autoComplete="email"
                  id="company-email"
                  inputMode="email"
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={bm ? "nama@syarikat.com" : "you@company.com"}
                  required
                  type="email"
                  value={email}
                />
                <Button
                  className="mt-2 h-10 w-full tracking-tight"
                  disabled={opening !== null || email.trim().length === 0}
                  size="lg"
                  type="submit"
                  variant="outline"
                >
                  {opening === "sso"
                    ? bm
                      ? "Membuka…"
                      : "Opening…"
                    : bm
                      ? "Teruskan dengan akaun syarikat"
                      : "Continue with your company account"}
                </Button>
              </form>
            ) : null}
            {/* The administrators' audited break-glass while SSO is required; everybody else is refused. */}
            {options?.ssoRequired && providers.length > 0 ? (
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer text-center text-muted-foreground">
                  {bm ? "Log masuk pentadbir" : "Admin sign-in"}
                </summary>
                <div className="mt-3">{providerButtons}</div>
              </details>
            ) : null}
            {errorMessage ? (
              <p className="mt-3 text-sm text-destructive" role="alert">
                {errorMessage}
              </p>
            ) : null}
          </motion.div>
        </div>
        {isGangniaga && (
          <footer className="niaga-sign-footer">
            <a className="niaga-sign-about" href="/welcome">
              {bm ? "Kenali THE GANG" : "Meet THE GANG"}{" "}
              <span aria-hidden="true">→</span>
            </a>
          </footer>
        )}
      </motion.div>
    </main>
  );
}
