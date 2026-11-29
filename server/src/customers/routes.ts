import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { z } from "zod";
import {
  type AccessContextResolverDeps,
  type AccessContextVariables,
  accessErrorStatus,
  createAccessContextResolver,
} from "../access/context";
import type { AppVariables } from "../auth/guards";
import type { Database } from "../db/client";
import {
  applyCustomerMerge,
  CustomerFeatureUnavailableError,
  CustomerNotFoundError,
  CustomerValidationError,
  findCustomersWithDuplicates,
  getCustomerMergeLineage,
  linkCustomerToPayment,
  proposeCustomerMerge,
} from "./service";
import { createCustomer, getCustomersByCompany } from "./store";

export interface CustomerRouteDeps {
  database: Database;
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>;
  accessContextDeps?: AccessContextResolverDeps;
}

const createCustomerSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().nullable().optional(),
  status: z.string().trim().min(1).max(64).optional(),
  statusId: z.string().trim().min(1).max(64).optional(),
  tags: z.array(z.string().trim().min(1).max(64)).max(50).optional(),
  ownerAgentId: z.string().trim().min(1).nullable().optional(),
});

const proposeMergeSchema = z.object({
  sourceId: z.string().trim().min(1),
  targetId: z.string().trim().min(1),
});

const applyMergeSchema = z.object({
  proposalId: z.string().trim().min(1),
  expectedRevisions: z.record(z.string(), z.number().int().min(0)),
});

const linkPaymentSchema = z.object({
  transactionId: z.string().trim().min(1),
});

function customerErrorStatus(error: unknown): ContentfulStatusCode {
  if (error instanceof CustomerValidationError) return 400;
  if (error instanceof CustomerNotFoundError) return 404;
  if (error instanceof CustomerFeatureUnavailableError) return 501;
  return 500;
}

export function createCustomerRoutes(deps: CustomerRouteDeps) {
  const { database, requireUser, accessContextDeps } = deps;
  const router = new Hono<{ Variables: AccessContextVariables }>();

  const resolveAccess = createAccessContextResolver(accessContextDeps);

  // F01 company-scope enforcement: every customer operation requires a verified company AccessContext
  router.use("/*", requireUser, async (context, next) => {
    try {
      const accessContext = await resolveAccess(context);
      if (accessContext.scope.kind !== "company") {
        return context.json(
          {
            error: "Company scope is required for customer operations.",
            reason: "company_scope_required",
          },
          403,
        );
      }
      context.set("accessContext", accessContext);
      await next();
    } catch (error) {
      if (error instanceof Error) {
        const status = accessErrorStatus(error) ?? 403;
        return context.json(
          {
            error: error.message,
            reason: (error as { reason?: string }).reason ?? "access_denied",
          },
          status,
        );
      }
      throw error;
    }
  });

  function verifiedCompanyId(context: { var: AccessContextVariables }): string {
    const scope = context.var.accessContext.scope;
    if (scope.kind !== "company") {
      throw new Error("Company scope required");
    }
    return scope.companyId;
  }

  /**
   * GET /api/customers - List customers in the verified company scope
   */
  router.get("/", async (context) => {
    const companyId = verifiedCompanyId(context);
    const items = await getCustomersByCompany(database, companyId);
    return context.json({ customers: items });
  });

  /**
   * POST /api/customers - Create a customer in the verified company scope
   */
  router.post("/", async (context) => {
    const body = await context.req.json().catch(() => null);
    const parsed = createCustomerSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid customer payload.", details: parsed.error.issues },
        400,
      );
    }

    const companyId = verifiedCompanyId(context);
    const created = await createCustomer(database, companyId, {
      name: parsed.data.name,
      email: parsed.data.email ?? null,
      status: parsed.data.status ?? parsed.data.statusId ?? "active",
      tags: parsed.data.tags ?? [],
      ownerAgentId: parsed.data.ownerAgentId ?? null,
    });
    return context.json(
      { customerId: created.id, customer: created, revision: 1 },
      201,
    );
  });

  /**
   * GET /api/customers/duplicates - Advisory duplicate check scoped to verified company
   */
  router.get("/duplicates", async (context) => {
    const email = context.req.query("email")?.trim() ?? "";
    if (!email) {
      return context.json({ error: "email query parameter is required." }, 400);
    }

    const companyId = verifiedCompanyId(context);
    try {
      const result = await findCustomersWithDuplicates(
        companyId,
        email,
        database,
      );
      return context.json(result);
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        customerErrorStatus(error),
      );
    }
  });

  /**
   * POST /api/customers/merge/propose - Propose a reviewed merge within verified company
   */
  router.post("/merge/propose", async (context) => {
    const body = await context.req.json().catch(() => null);
    const parsed = proposeMergeSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid merge proposal payload.",
          details: parsed.error.issues,
        },
        400,
      );
    }

    const companyId = verifiedCompanyId(context);
    try {
      const proposal = await proposeCustomerMerge(
        companyId,
        parsed.data.sourceId,
        parsed.data.targetId,
        database,
      );
      return context.json(proposal);
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        customerErrorStatus(error),
      );
    }
  });

  /**
   * POST /api/customers/merge/apply - Apply a reviewed merge (refuses honestly until storage exists)
   */
  router.post("/merge/apply", async (context) => {
    const body = await context.req.json().catch(() => null);
    const parsed = applyMergeSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid merge apply payload.", details: parsed.error.issues },
        400,
      );
    }

    try {
      const result = await applyCustomerMerge(
        parsed.data.proposalId,
        parsed.data.expectedRevisions,
      );
      return context.json(result);
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        customerErrorStatus(error),
      );
    }
  });

  const handleLinkPayment = async (context: {
    var: AccessContextVariables;
    req: { param: (k: string) => string; json: () => Promise<unknown> };
    json: (body: unknown, status?: ContentfulStatusCode) => Response;
  }) => {
    const customerId = context.req.param("customerId").trim();
    if (!customerId) {
      return context.json({ error: "customerId is required." }, 400);
    }

    const body = await context.req.json().catch(() => null);
    const parsed = linkPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid payment link payload.",
          details: parsed.error.issues,
        },
        400,
      );
    }

    const companyId = verifiedCompanyId(context);
    try {
      const reference = await linkCustomerToPayment(
        companyId,
        customerId,
        parsed.data.transactionId,
        database,
      );
      return context.json(reference);
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        customerErrorStatus(error),
      );
    }
  };

  /**
   * POST /api/customers/:customerId/link-payment - Link an existing company payment transaction
   */
  router.post("/:customerId/link-payment", handleLinkPayment);
  router.post("/:customerId/payments", handleLinkPayment);

  const handleMergeLineage = async (context: {
    req: { param: (k: string) => string };
    json: (body: unknown, status?: ContentfulStatusCode) => Response;
  }) => {
    const customerId = context.req.param("customerId").trim();
    if (!customerId) {
      return context.json({ error: "customerId is required." }, 400);
    }

    try {
      const lineage = await getCustomerMergeLineage(customerId);
      return context.json(lineage);
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        customerErrorStatus(error),
      );
    }
  };

  /**
   * GET /api/customers/:customerId/merge-lineage - Get customer merge lineage (refuses honestly until storage exists)
   */
  router.get("/:customerId/merge-lineage", handleMergeLineage);
  router.get("/:customerId/lineage", handleMergeLineage);

  return router;
}
