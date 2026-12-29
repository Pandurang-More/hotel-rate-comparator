import { TestWorkflowEnvironment } from '@temporalio/testing';

async function main() {
  console.log('Starting Temporal (the first run downloads it, please wait)...');

  const cliPath = process.env.TEMPORAL_CLI_PATH;
  const temporal = await TestWorkflowEnvironment.createLocal({
    server: {
      port: 7233,
      ui: true,
      uiPort: 8233,
      startupTimeout: '60s',
      ...(cliPath && { executable: { type: 'existing-path', path: cliPath } }),
    },
  });

  console.log('Temporal running on localhost:7233');
  console.log('Temporal Web UI: http://localhost:8233');

  const keepAlive = setInterval(() => {}, 60_000);
  const stop = async () => {
    clearInterval(keepAlive);
    await temporal.teardown();
    process.exit(0);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

main().catch((err) => {
  console.error('Could not start Temporal:', err);
  process.exit(1);
});
