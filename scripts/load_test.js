/**
 * StayCool Concurrent Load Test Script (Zero external dependencies)
 *
 * Usage:
 *   node scripts/load_test.js
 *   node scripts/load_test.js --url http://localhost:3000 --concurrency 100 --duration 10 --paths /,/auth
 */

const http = require('http');
const https = require('https');

const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 200 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 200 });

function parseArgs() {
  const args = process.argv.slice(2);
  const config = {
    url: 'http://localhost:3000',
    concurrency: 100,
    durationSec: 10,
    paths: ['/'],
  };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--url' && args[i + 1]) config.url = args[++i].replace(/\/$/, '');
    else if (args[i] === '--concurrency' && args[i + 1]) config.concurrency = Math.max(1, parseInt(args[++i], 10));
    else if (args[i] === '--duration' && args[i + 1]) config.durationSec = Math.max(1, parseInt(args[++i], 10));
    else if (args[i] === '--paths' && args[i + 1]) config.paths = args[++i].split(',').map((p) => p.trim());
  }

  return config;
}

function requestOnce(targetUrl) {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    const isHttps = targetUrl.startsWith('https://');
    const client = isHttps ? https : http;
    const agent = isHttps ? httpsAgent : httpAgent;

    const req = client.get(targetUrl, { timeout: 10000, agent }, (res) => {
      // Drain response body
      res.on('data', () => { });
      res.on('end', () => {
        const ms = Number(process.hrtime.bigint() - start) / 1e6;
        resolve({ status: res.statusCode || 0, ms, error: null });
      });
    });

    req.on('timeout', () => {
      req.destroy();
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      resolve({ status: 0, ms, error: 'TIMEOUT' });
    });

    req.on('error', (err) => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      resolve({ status: 0, ms, error: err.code || err.message });
    });
  });
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function main() {
  const { url, concurrency, durationSec, paths } = parseArgs();
  console.log(`\n🚀 Starting Load Test: ${concurrency} concurrent users for ${durationSec}s`);
  console.log(`🎯 Target: ${url} (paths: ${paths.join(', ')})\n`);

  const stopAt = Date.now() + durationSec * 1000;
  const latencies = [];
  const MAX_SAMPLES = 10000;
  let latencySum = 0;
  const statusCounts = {};
  const errorCounts = {};
  let totalRequests = 0;

  async function worker(workerId) {
    let i = workerId;
    while (Date.now() < stopAt) {
      const path = paths[i % paths.length];
      i++;
      const res = await requestOnce(`${url}${path}`);
      totalRequests++;
      latencySum += res.ms;
      if (latencies.length < MAX_SAMPLES) {
        latencies.push(res.ms);
      } else {
        const replaceIdx = Math.floor(Math.random() * totalRequests);
        if (replaceIdx < MAX_SAMPLES) latencies[replaceIdx] = res.ms;
      }

      if (res.error) {
        errorCounts[res.error] = (errorCounts[res.error] || 0) + 1;
      } else {
        statusCounts[res.status] = (statusCounts[res.status] || 0) + 1;
      }
    }
  }

  const testStart = Date.now();
  await Promise.all(Array.from({ length: concurrency }, (_, idx) => worker(idx)));
  const elapsedSec = Math.max(0.001, (Date.now() - testStart) / 1000);
  httpAgent.destroy();
  httpsAgent.destroy();

  latencies.sort((a, b) => a - b);
  const avg = totalRequests ? latencySum / totalRequests : 0;

  console.log('=== Load Test Results ===');
  console.log(`Total Requests : ${totalRequests}`);
  console.log(`Duration       : ${elapsedSec.toFixed(2)}s`);
  console.log(`Throughput     : ${(totalRequests / elapsedSec).toFixed(2)} req/s`);
  console.log(`Latency Avg    : ${avg.toFixed(1)} ms`);
  console.log(`Latency p50    : ${percentile(latencies, 50).toFixed(1)} ms`);
  console.log(`Latency p95    : ${percentile(latencies, 95).toFixed(1)} ms`);
  console.log(`Latency p99    : ${percentile(latencies, 99).toFixed(1)} ms`);
  console.log('Status Codes   :', statusCounts);
  if (Object.keys(errorCounts).length > 0) {
    console.log('Errors         :', errorCounts);
  }
}

main().catch((err) => {
  console.error('Load test failed:', err);
  process.exit(1);
});
