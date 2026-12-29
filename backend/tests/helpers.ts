import { TestWorkflowEnvironment } from '@temporalio/testing';
import { DefaultLogger, makeTelemetryFilterString, Runtime } from '@temporalio/worker';

export const quietLogger = new DefaultLogger('ERROR');

export function startTemporal(): Promise<TestWorkflowEnvironment> {
  Runtime.install({
    logger: quietLogger,
    telemetryOptions: { logging: { filter: makeTelemetryFilterString({ core: 'ERROR' }) } },
  });

  const address = process.env.TEMPORAL_ADDRESS;
  if (address) return TestWorkflowEnvironment.createFromExistingServer({ address });

  const path = process.env.TEMPORAL_CLI_PATH;
  return TestWorkflowEnvironment.createLocal({
    server: { startupTimeout: '60s', ...(path && { executable: { type: 'existing-path', path } }) },
  });
}

export async function waitUntil(check: () => boolean, limitMs = 8_000): Promise<void> {
  const deadline = Date.now() + limitMs;
  while (!check()) {
    if (Date.now() > deadline) throw new Error('waitUntil: condition was never met');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
