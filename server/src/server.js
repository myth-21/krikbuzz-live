import app from './app.js';
import { env, validateEnv } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';

let server;

const startServer = async () => {
  const { warnings, errors } = validateEnv();

  warnings.forEach((warning) => console.warn(`[env] Warning: ${warning}`));

  if (errors.length > 0) {
    errors.forEach((error) => console.error(`[env] Error: ${error}`));
    process.exit(1);
  }

  try {
    const dbResult = await connectDatabase();
    if (!dbResult.connected) {
      console.warn(
        `[db] Skipped MongoDB connection (${dbResult.reason}). Server will start so /api/health remains accessible.`
      );
    }
  } catch {
    console.error('[server] Startup aborted because MongoDB connection failed.');
    process.exit(1);
  }

  server = app.listen(env.port, () => {
    console.log(
      `[server] Krikbuzz Live API running in ${env.nodeEnv} mode at http://localhost:${env.port}`
    );
    console.log(`[server] Health check: http://localhost:${env.port}/api/health`);
  });
};

const shutdown = async (signal) => {
  console.log(`\n[server] Received ${signal}. Shutting down gracefully...`);

  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  await disconnectDatabase();
  process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();
