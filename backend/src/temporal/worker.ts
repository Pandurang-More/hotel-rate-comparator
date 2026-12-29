import { NativeConnection, Worker } from '@temporalio/worker';
import { TASK_QUEUE, TEMPORAL_ADDRESS } from '../shared/config';
import * as activities from './activities';
import { useTypeScriptLoader } from './webpackConfig';

async function connectToTemporal(): Promise<NativeConnection> {
  for (;;) {
    try {
      return await NativeConnection.connect({ address: TEMPORAL_ADDRESS });
    } catch {
      console.log(`Waiting for Temporal at ${TEMPORAL_ADDRESS}...`);
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
  }
}

async function main() {
  const connection = await connectToTemporal();
  const worker = await Worker.create({
    connection,
    taskQueue: TASK_QUEUE,
    workflowsPath: require.resolve('./workflows'),
    bundlerOptions: { webpackConfigHook: useTypeScriptLoader },
    activities,
  });

  console.log(`Worker ready on task queue "${TASK_QUEUE}"`);
  await worker.run();
  await connection.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
