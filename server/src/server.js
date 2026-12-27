import http from 'node:http';
import app from './app.js';
import { env, getGeminiConfigDiagnostics, validateEnv } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { ensureDemoMatch } from './services/matchInitService.js';
import { startDemoSimulator, stopDemoSimulator } from './services/matchSimulator.js';
import { MatchWebSocketHub } from './services/wsHub.js';
import { processPersistedBallForPredictions } from './services/predictionService.js';

let server;
let wsHub;
let isShuttingDown = false;

const startServer = async () => {
  const { warnings, errors } = validateEnv();

  warnings.forEach((warning) => console.warn(`[env] Warning: ${warning}`));
  console.log('[env] Moderation config:', JSON.stringify(getGeminiConfigDiagnostics()));

  if (errors.length > 0) {
    errors.forEach((error) => console.error(`[env] Error: ${error}`));
    process.exit(1);
  }

  let dbConnected = false;
  try {
    const dbResult = await connectDatabase();
    dbConnected = dbResult.connected;
    if (!dbConnected) {
      console.warn(
        `[db] Skipped MongoDB connection (${dbResult.reason}). Server will start so /api/health remains accessible.`
      );
    }
  } catch {
    console.error('[server] Startup aborted because MongoDB connection failed.');
    process.exit(1);
  }

  server = http.createServer(app);
  wsHub = new MatchWebSocketHub({
    heartbeatIntervalMs: env.wsHeartbeatIntervalMs,
    maxConnections: env.wsMaxConnections,
  });
  wsHub.attach(server);

  if (dbConnected) {
    try {
      const { match, created } = await ensureDemoMatch();
      console.log(
        `[match] Demo match "${match.matchId}" ${created ? 'created' : 'loaded'} (${match.teamA.shortCode} vs ${match.teamB.shortCode}, status=${match.status}, innings=${match.currentInnings})`
      );

      if (env.simulatorEnabled) {
        await startDemoSimulator({
          intervalMs: env.simulatorIntervalMs,
          onBallPersisted: (ball) => {
            wsHub.publishBall(ball);
            // Non-blocking prediction locking and over scoring
            processPersistedBallForPredictions(ball).catch((error) => {
              console.error(
                `[predictions] Failed processing ball seq=${ball.seq}: ${error.message}`
              );
            });
          },
        });
      } else {
        console.log('[sim] Demo simulator disabled via SIMULATOR_ENABLED=false.');
      }
    } catch (error) {
      console.error(`[sim] Failed to initialize demo match or simulator: ${error.message}`);
    }
  }

  server.listen(env.port, () => {
    console.log(
      `[server] Krikbuzz Live API running in ${env.nodeEnv} mode at http://localhost:${env.port}`
    );
    console.log(`[ws] WebSocket endpoint ready at ws://localhost:${env.port}/ws?matchId=demo`);
    console.log(`[server] Health check: http://localhost:${env.port}/api/health`);
  });
};

const shutdown = async (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`\n[server] Received ${signal}. Shutting down gracefully...`);

  await stopDemoSimulator();

  if (wsHub) {
    await wsHub.close();
  }

  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  await disconnectDatabase();
  process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();
