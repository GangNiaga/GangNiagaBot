export type AcpRuntimeDefinition = {
  id: string;
  executablePath: string;
  args: readonly string[];
  timeoutMs: number;
  env?: Readonly<Record<string, string>>;
};

export type RuntimeInspectResult = {
  runtimeId: string;
  protocolVersion: string | null;
  advertised: string[];
};

export type RuntimeStartInput = {
  runtimeId: string;
  runId: string;
  threadId: string;
  signal: AbortSignal;
};

export type RuntimeStartResult = {
  runtimeId: string;
  sessionId: string;
  pid: number;
  runId?: string;
  threadId?: string;
};

export type RuntimeInspectInput = {
  runtimeId: string;
  signal: AbortSignal;
};

export type RuntimeStartOutput = RuntimeStartResult;
