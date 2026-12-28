const DEFAULT_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes (< Render's 15 min idle timeout)
const REQUEST_TIMEOUT_MS = 10_000;

export function startKeepAlive(): () => void {
  if (process.env.KEEP_ALIVE_ENABLED === "false") {
    return () => {};
  }

  const baseUrl = (
    process.env.KEEP_ALIVE_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    ""
  ).replace(/\/+$/, "");

  if (!baseUrl) {
    return () => {};
  }

  const parsedInterval = Number.parseInt(
    process.env.KEEP_ALIVE_INTERVAL_MS || "",
    10
  );
  const intervalMs =
    Number.isFinite(parsedInterval) && parsedInterval >= 60_000
      ? parsedInterval
      : DEFAULT_INTERVAL_MS;

  const healthUrl = `${baseUrl}/api/health`;

  const ping = async () => {
    try {
      const response = await fetch(healthUrl, {
        method: "GET",
        headers: { "User-Agent": "portfolio-keep-alive/1.0" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        console.warn(`[KeepAlive] ${healthUrl} returned HTTP ${response.status}`);
      } else {
        console.log(`[KeepAlive] Ping OK (${response.status}) -> ${healthUrl}`);
      }
    } catch (error) {
      console.warn(`[KeepAlive] Ping failed for ${healthUrl}:`, error);
    }
  };

  console.log(
    `[KeepAlive] Enabled: pinging ${healthUrl} every ${Math.round(intervalMs / 1000)}s`
  );
  const timer = setInterval(() => {
    void ping();
  }, intervalMs);
  timer.unref();

  return () => clearInterval(timer);
}
