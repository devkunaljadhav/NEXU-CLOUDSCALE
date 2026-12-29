const baseUrl = (process.env.BASE_URL || "http://localhost:5000").replace(/\/$/, "");
const totalRequests = Number(process.env.REQUESTS || 500);
const concurrency = Number(process.env.CONCURRENCY || 20);

if (!Number.isInteger(totalRequests) || totalRequests < 1 || totalRequests > 50000) {
  throw new Error("REQUESTS must be an integer from 1 through 50000.");
}
if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 200) {
  throw new Error("CONCURRENCY must be an integer from 1 through 200.");
}

let nextRequest = 0;
const durations = [];
const failures = [];

async function worker() {
  while (nextRequest < totalRequests) {
    const requestId = nextRequest;
    nextRequest += 1;
    const started = performance.now();
    try {
      const response = await fetch(`${baseUrl}/api/events`, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      if (!payload.success || !Array.isArray(payload.data)) throw new Error("Unexpected API response");
      durations[requestId] = performance.now() - started;
    } catch (error) {
      failures.push({ requestId, error: error.message });
    }
  }
}

const startedAt = performance.now();
await Promise.all(Array.from({ length: Math.min(concurrency, totalRequests) }, worker));
durations.sort((a, b) => a - b);
const percentile = (p) => durations.length
  ? Math.round(durations[Math.min(durations.length - 1, Math.ceil(durations.length * p) - 1)])
  : null;

console.log(JSON.stringify({
  baseUrl,
  requests: totalRequests,
  concurrency,
  succeeded: durations.length,
  failed: failures.length,
  elapsedSeconds: Number(((performance.now() - startedAt) / 1000).toFixed(2)),
  p50Ms: percentile(0.5),
  p95Ms: percentile(0.95),
  sampleFailures: failures.slice(0, 5)
}, null, 2));

if (failures.length) process.exitCode = 1;
