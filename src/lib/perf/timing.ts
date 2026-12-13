import "server-only";

/**
 * Opt-in timing for slow-page diagnosis. Off unless `MONO_PERF_LOG=1` is set in the server
 * environment, in which case it logs only a label and the elapsed milliseconds. It never logs
 * queries, parameters, user ids or any private data.
 */
export async function timed<T>(label: string, work: () => Promise<T>): Promise<T> {
  if (process.env.MONO_PERF_LOG !== "1") return work();
  const start = performance.now();
  try {
    return await work();
  } finally {
    console.info(`[perf] ${label} ${Math.round(performance.now() - start)}ms`);
  }
}
