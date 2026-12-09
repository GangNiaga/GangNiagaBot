// Extracted from server/src/index.ts — Fix 6 module split
// Learning subsystem setup

import { eq } from "drizzle-orm";
import { enterpriseControls } from "./admin/controls";
import type { AgentProfileStore } from "./agents/profile-store";
import type { AgentActor } from "./agents/profile-types";
import { createAuditStore } from "./audit";
import type { ChannelStore } from "./channels/routes";
import type { ThreadIdentity } from "./channels/thread-identity";
import type { DeploymentConfig } from "./config";
import type { RuntimeModel } from "./copilot";
import type { Database } from "./db/client";
import { users } from "./db/schema";
import type { createDeliveryScopes } from "./delivery/scope";
import type { Edition } from "./edition";
import { createIntelligenceClient } from "./intelligence-client";
import { createSkillApprovalStore } from "./learning/approvals";
import {
  createLearningAutoAssign,
  probeLearningContainer,
  withLearningAutoAssign,
} from "./learning/auto-assign";
import {
  cliLoginPresent,
  createLearningContainer,
  ensureLearningContainer,
  intelligenceApiOrigin,
  keyIntelligence,
  type LearningContainerCredentials,
  type LearningContainerSpec,
  learningSetupInstructions,
} from "./learning/ensure-container";
import {
  createLearningModelCalls,
  learningModelEndpointFor,
} from "./learning/model-endpoint";
import {
  createPersonalLearningSpaces,
  createPersonSpaceStore,
} from "./learning/personal-space";
import { clearLearningRevisionFallback } from "./learning/runtime";
import {
  configuredLearningContainer,
  createLearningSettingsStore,
} from "./learning/settings";
import {
  createLearningSharingStore,
  createOpenSkillIndex,
} from "./learning/sharing";
import { createMemoryDefaults } from "./memory/defaults";
import { createMemoryIngestion } from "./memory/ingestion";
import { createIntelligenceMemory } from "./memory/intelligence";
import { createMemoryRuntime } from "./memory/runtime";
import { createMemoryStore } from "./memory/store";
import { createModelCatalogue } from "./model-catalogue";
import type { PluginStore } from "./plugins/store";
import type { TeamBots } from "./team-bots/team-bots";

export interface LearningParams {
  config: DeploymentConfig;
  database: Database;
  edition: Edition;
  singleUser: boolean;
  resolveRuntimeModelApiKey: Parameters<
    typeof createModelCatalogue
  >[0]["apiKey"];
  // Lazy forward references (defined later in index.ts)
  getThreadIdentity: () => ThreadIdentity;
  getChannelStore: () => ChannelStore;
  getActorFor: () => (ownerUserId: string) => Promise<AgentActor>;
  getAgentProfileStore: () => AgentProfileStore;
  getRuntimeModel: () => RuntimeModel;
  getPluginStore: () => PluginStore;
  getDeliveryScopeFor: () => ReturnType<
    typeof createDeliveryScopes
  >["scopeFor"];
  getTeamBots: () => TeamBots;
}

export function setupLearning(params: LearningParams) {
  const {
    config,
    database,
    edition,
    singleUser,
    resolveRuntimeModelApiKey,
    getThreadIdentity,
    getChannelStore,
    getActorFor,
    getAgentProfileStore,
    getRuntimeModel,
    getPluginStore,
    getDeliveryScopeFor,
    getTeamBots,
  } = params;

  clearLearningRevisionFallback();

  const configuredLearning = configuredLearningContainer(config.learning);

  const learningSettingsStore = createLearningSettingsStore(
    database,
    configuredLearning,
  );

  const learningProbeIntelligence = createIntelligenceClient(
    config.runtime.intelligence,
  );

  const learningApiUrl = config.runtime.intelligence.apiUrl.replace(/\/+$/, "");
  const learningApiOrigin = (() => {
    try {
      return intelligenceApiOrigin(learningApiUrl);
    } catch {
      return undefined;
    }
  })();

  const learningCredentials = (): LearningContainerCredentials => ({
    directory: process.cwd(),
    apiUrl: learningApiOrigin ?? learningApiUrl,
    nonInteractive: true,
    key: keyIntelligence(
      learningApiUrl,
      config.runtime.intelligence.apiKey,
      config.runtime.intelligence.gatewayWsUrl,
    ),
    cliLogin: learningApiOrigin !== undefined && cliLoginPresent(),
    ...(config.learningSetup && learningApiOrigin
      ? {
          serviceToken: {
            token: config.learningSetup.serviceToken,
            projectId: config.learningSetup.projectId,
          },
        }
      : {}),
  });

  const learningAutoAssign = createLearningAutoAssign({
    enabled: config.learningAutoAssign,
    configured: configuredLearning,
    store: learningSettingsStore,
    probe: (containerId: string) =>
      probeLearningContainer(learningProbeIntelligence, containerId),
    instructions: learningSetupInstructions(
      learningApiOrigin ?? learningApiUrl,
    ),
    create: () => ensureLearningContainer(learningCredentials()),
    audit: createAuditStore(database),
  });

  const personalLearningSpaces = createPersonalLearningSpaces({
    readSettings: () => learningSettingsStore.read(),
    snapshots: learningProbeIntelligence,
    store: createPersonSpaceStore(database),
    create: (container: LearningContainerSpec) =>
      createLearningContainer({ ...learningCredentials(), container }),
    nameFor: async (userId: string) => {
      const rows = await database
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      return rows.map((row) => row.name?.trim() || null)[0] ?? null;
    },
  });

  const skillApprovalStore = createSkillApprovalStore(database);
  const learningSharingStore = createLearningSharingStore(database);

  const openSkillIndex = createOpenSkillIndex({
    read: () => learningSharingStore.openSources(),
  });

  const learningSettings = withLearningAutoAssign(
    learningSettingsStore,
    learningAutoAssign,
  );
  learningAutoAssign.start();

  const runtimeModel = getRuntimeModel();

  const learningModelEndpoint = learningModelEndpointFor(
    runtimeModel.plan,
    process.env.OPENBOT_LEARNING_MODEL_TOKEN,
    createLearningModelCalls(),
  );

  const modelCatalogue = createModelCatalogue({
    model: runtimeModel,
    apiKey: resolveRuntimeModelApiKey,
    ...(singleUser
      ? {}
      : {
          allowlist: () =>
            enterpriseControls()?.snapshot()?.settings.modelAllowlist,
        }),
  });
  modelCatalogue.start();

  const personalMemoryStore = createMemoryStore(database, {
    intelligence: createIntelligenceMemory({
      client: createIntelligenceClient(config.runtime.intelligence),
    }),
  });

  const memoryIngestion = createMemoryIngestion({
    store: personalMemoryStore,
    plugins: getPluginStore(),
    canUseBot: async (owner: string, bot: string) =>
      (await getPluginStore().agentOwner(bot)) === owner ||
      (await getAgentProfileStore().get(await getActorFor()(owner), bot)) !==
        null,
  });

  const memoryDefaults = createMemoryDefaults({
    database,
    ingestion: memoryIngestion,
    sources: config.memoryDefaults.sources,
    research: config.memoryDefaults.research,
    edition,
    channelBots: async (ownerUserId: string, channelId: string) =>
      (await getChannelStore().get(await getActorFor()(ownerUserId), channelId))
        ?.agentIds ?? null,
    canDeliver: async (
      ownerUserId: string,
      channelId: string,
      agentId: string,
    ) =>
      (await getDeliveryScopeFor()(ownerUserId, channelId, agentId)) !== null,
    mintThreadId: () => getThreadIdentity().mint(),
    publishedByAnother: (ownerUserId: string, agentId: string) =>
      getTeamBots().publishedByAnother(ownerUserId, agentId),
  });

  const memoryRuntime = createMemoryRuntime({
    edition,
    defaults: memoryDefaults,
    ingestion: memoryIngestion,
    store: personalMemoryStore,
  });

  return {
    configuredLearning,
    learningSettingsStore,
    learningProbeIntelligence,
    learningAutoAssign,
    personalLearningSpaces,
    skillApprovalStore,
    learningSharingStore,
    openSkillIndex,
    learningSettings,
    learningModelEndpoint,
    modelCatalogue,
    personalMemoryStore,
    memoryIngestion,
    memoryDefaults,
    memoryRuntime,
  };
}

export type LearningResult = ReturnType<typeof setupLearning>;
