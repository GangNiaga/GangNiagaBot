import type { Plugin } from "vite";

/** Bound peak compiler memory without changing targets, minification, source maps, or results. */
export function serialAsync<Context, Args extends unknown[], Result>(
  run: (this: Context, ...args: Args) => Result | PromiseLike<Result>,
): (this: Context, ...args: Args) => Promise<Result> {
  let tail: Promise<void> = Promise.resolve();
  return function (this: Context, ...args: Args) {
    const current = tail.then(() => run.apply(this, args));
    // Keep the original rejection for the caller; let subsequent queued work settle normally.
    tail = current.then(
      () => undefined,
      () => undefined,
    );
    return current;
  };
}

/**
 * Vite 7 schedules renderChunk across many chunks at once. On Windows, the Go esbuild
 * service can exhaust system commit even with available physical RAM. Serialize that
 * one hook on Windows; all original compiler options and returned results remain intact.
 * The plugin is resolved before Vite constructs its per-environment Rollup hooks.
 */
export function windowsSerialTranspile(): Plugin {
  return {
    name: "gangniaga-windows-serial-transpile",
    apply: "build",
    configResolved(config) {
      if (process.platform !== "win32" || config.esbuild === false) return;
      const transpiler = config.plugins.find(
        (p) => p.name === "vite:esbuild-transpile",
      );
      const hook = transpiler?.renderChunk;
      if (!transpiler || !hook) {
        config.logger.warn(
          "Windows transpile guard: Vite's esbuild render hook was not found.",
        );
        return;
      }
      transpiler.renderChunk =
        typeof hook === "function"
          ? serialAsync(hook)
          : { ...hook, handler: serialAsync(hook.handler) };
      config.logger.info(
        "Windows build: serial esbuild chunk transpilation enabled.",
      );
    },
  };
}
