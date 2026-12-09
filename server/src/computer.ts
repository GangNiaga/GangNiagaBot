import { isPersonBrowserId } from "@openbot/shared/openbot-browser";
import { enterpriseControls } from "./admin/controls";
import { createAuditStore } from "./audit";
import { personBrowserEgressPolicy } from "./browser/egress";
import { botRecordRefusal, withPersonBrowsers } from "./browser/host";
import { startPolicyListener } from "./computer/policy-listener";
import { withPolicyPushOnWake } from "./computer/policy-network";
import {
  createPolicyStore,
  DEFAULT_ACTION_POLICY,
} from "./computer/policy-store";
import { createComputerProvider } from "./computer/provider";
import type { DeploymentConfig } from "./config";
import type { Database } from "./db/client";

export interface ComputerSetup {
  personBrowserPolicy: ReturnType<typeof personBrowserEgressPolicy>;
  computerProvider: ReturnType<typeof createComputerProvider> | undefined;
  recordRefused: ReturnType<typeof botRecordRefusal> | undefined;
  policyStore: ReturnType<typeof createPolicyStore>;
  policySource: string;
  bootAuditStore: ReturnType<typeof createAuditStore>;
  policyListener: Awaited<ReturnType<typeof startPolicyListener>>;
}

export async function setupComputer(
  config: DeploymentConfig,
  database: Database,
): Promise<ComputerSetup> {
  const personBrowserPolicy = personBrowserEgressPolicy({
    native: config.browser !== undefined,
    allowPrivateHosts: config.computer?.allowPrivateHosts ?? false,
    openbotUrls: [config.publicUrl, config.appUrl],
    gatewayUrl: config.runtime.intelligence.gatewayWsUrl,
  });

  const computerProvider = config.computer
    ? withPolicyPushOnWake(
        withPersonBrowsers(
          createComputerProvider(config.computer),
          config.browser?.url,
          config.edition,
        ),
        {
          policyForBot: (botId) =>
            isPersonBrowserId(botId)
              ? Promise.resolve(personBrowserPolicy)
              : enterpriseControls()?.policyForBot(botId),
          ...(config.computer.token ? { token: config.computer.token } : {}),
          ...(config.webBotAuth ? { webBotAuth: config.webBotAuth } : {}),
        },
      )
    : undefined;

  const recordRefused =
    botRecordRefusal(computerProvider, config.edition) ?? undefined;

  if (computerProvider?.warm) {
    void computerProvider.warm();
  }

  const policyStore = createPolicyStore(
    config.computer?.policy ?? DEFAULT_ACTION_POLICY,
    database,
  );

  const policySource = await policyStore.load();

  const policyListener = await startPolicyListener(
    config.databaseUrl,
    policyStore,
  );

  const bootAuditStore = createAuditStore(database);

  return {
    personBrowserPolicy,
    computerProvider,
    recordRefused,
    policyStore,
    policySource,
    bootAuditStore,
    policyListener,
  };
}
