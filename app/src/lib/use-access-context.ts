import { useCallback, useEffect, useState } from "react";

export type AccessScope =
  | { kind: "personal"; ownerUserId: string }
  | { kind: "company"; companyId: string };

export type AccessActor = {
  id: string;
  role?: string;
  email?: string;
};

export type AccessContext = {
  actor?: AccessActor;
  actorId?: string;
  scope: AccessScope;
  requestId?: string;
};

export type AppAccessContext = {
  actor?: AccessActor;
  actorId?: string;
  scope: AccessScope | null;
  companyId: string | null;
  requestId?: string;
  setScope?: (scope: AccessScope | null) => void;
};

export const UNAUTHORIZED_ACCESS_CONTEXT: AppAccessContext = {
  scope: null,
  companyId: null,
};

function parseValidScope(raw: unknown): AccessScope | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Record<string, unknown>;
  if (
    candidate.kind === "company" &&
    typeof candidate.companyId === "string" &&
    candidate.companyId.trim().length > 0
  ) {
    return { kind: "company", companyId: candidate.companyId.trim() };
  }
  if (
    candidate.kind === "personal" &&
    typeof candidate.ownerUserId === "string" &&
    candidate.ownerUserId.trim().length > 0
  ) {
    return { kind: "personal", ownerUserId: candidate.ownerUserId.trim() };
  }
  return null;
}

function parseValidActor(raw: unknown): AccessActor | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const candidate = raw as Record<string, unknown>;
  if (typeof candidate.id !== "string" || !candidate.id.trim()) {
    return undefined;
  }
  return {
    id: candidate.id.trim(),
    ...(typeof candidate.role === "string" ? { role: candidate.role } : {}),
    ...(typeof candidate.email === "string" ? { email: candidate.email } : {}),
  };
}

function normalizeAccessContext(
  input: Partial<AppAccessContext>,
  fallback: AppAccessContext = UNAUTHORIZED_ACCESS_CONTEXT,
): AppAccessContext {
  const scope =
    input.scope === null
      ? null
      : (parseValidScope(input.scope) ?? fallback.scope);
  const companyId = scope?.kind === "company" ? scope.companyId : null;
  const actor = parseValidActor(input.actor) ?? fallback.actor;
  const actorId = input.actorId ?? actor?.id ?? fallback.actorId;
  return {
    ...(actor ? { actor } : {}),
    ...(actorId ? { actorId } : {}),
    scope,
    companyId,
    ...(input.requestId ? { requestId: input.requestId } : {}),
  };
}

export function parseAccessContextEnvelope(
  data: unknown,
): AppAccessContext | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  const nested =
    record.accessContext && typeof record.accessContext === "object"
      ? (record.accessContext as Record<string, unknown>)
      : null;
  const source = nested ?? record;
  const scope = parseValidScope(source.scope);
  if (!scope) return null;

  const actor = parseValidActor(source.actor);
  const actorId =
    typeof source.actorId === "string" && source.actorId.trim()
      ? source.actorId.trim()
      : actor?.id;
  const requestId =
    typeof source.requestId === "string" && source.requestId.trim()
      ? source.requestId.trim()
      : undefined;

  return {
    ...(actor ? { actor } : {}),
    ...(actorId ? { actorId } : {}),
    scope,
    companyId: scope.kind === "company" ? scope.companyId : null,
    ...(requestId ? { requestId } : {}),
  };
}

export function useAccessContext(
  overrides?: Partial<AppAccessContext>,
): AppAccessContext {
  const [context, setContext] = useState<AppAccessContext>(() =>
    overrides
      ? normalizeAccessContext(overrides, UNAUTHORIZED_ACCESS_CONTEXT)
      : UNAUTHORIZED_ACCESS_CONTEXT,
  );

  const setScope = useCallback((nextScope: AccessScope | null) => {
    setContext((prev) =>
      normalizeAccessContext(
        {
          ...prev,
          scope: nextScope,
          companyId: nextScope?.kind === "company" ? nextScope.companyId : null,
        },
        UNAUTHORIZED_ACCESS_CONTEXT,
      ),
    );
  }, []);

  useEffect(() => {
    if (overrides) {
      setContext((prev) => normalizeAccessContext(overrides, prev));
      return;
    }

    let cancelled = false;
    void fetchServerAccessContext("company").then((remote) => {
      if (!cancelled) {
        setContext(remote ?? UNAUTHORIZED_ACCESS_CONTEXT);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [overrides]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handler = (event: MessageEvent) => {
      if (event.origin && event.origin !== window.location.origin) return;
      if (
        event.data &&
        typeof event.data === "object" &&
        event.data.type === "access-context" &&
        event.data.context
      ) {
        const parsed = parseAccessContextEnvelope(event.data.context);
        if (parsed) {
          setContext(parsed);
        }
      }
    };

    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);

  return {
    ...context,
    setScope,
  };
}

export async function fetchServerAccessContext(
  scope: "company" | "personal" = "company",
): Promise<AppAccessContext | null> {
  try {
    const response = await fetch(`/api/access-context?scope=${scope}`, {
      method: "GET",
      credentials: "include",
    });
    if (!response.ok) return null;
    const data: unknown = await response.json().catch(() => null);
    return parseAccessContextEnvelope(data);
  } catch {
    return null;
  }
}
