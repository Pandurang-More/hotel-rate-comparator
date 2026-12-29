import { randomUUID } from 'node:crypto';
import { type Client, ServiceError, WorkflowFailedError, type WorkflowHandle } from '@temporalio/client';
import { ApplicationFailure, TimeoutFailure } from '@temporalio/common';
import express from 'express';
import { TASK_QUEUE } from '../shared/config';
import type { searchHotelsWorkflow } from '../temporal/workflows';
import { parseSearch } from './parseSearch';

export function createApiApp(client: Client) {
  const app = express();
  app.use(express.json());

  app.post('/api/search-hotels', async (req, res) => {
    const parsed = parseSearch(req.body);
    if (!parsed.ok) {
      res.status(400).json({ message: parsed.message });
      return;
    }

    const workflowId = `hotel-search-${randomUUID()}`;
    let handle: WorkflowHandle<typeof searchHotelsWorkflow> | undefined;
    let userLeft = false;

    const cancelWorkflow = async () => {
      try {
        await handle?.cancel();
        console.log(`[api] user cancelled, stopping ${workflowId}`);
      } catch (err) {
        console.error(`[api] could not cancel ${workflowId}`, err);
      }
    };

    res.on('close', () => {
      if (res.writableFinished) return;
      userLeft = true;
      if (handle) void cancelWorkflow();
    });

    try {
      handle = await client.workflow.start<typeof searchHotelsWorkflow>('searchHotelsWorkflow', {
        taskQueue: TASK_QUEUE,
        workflowId,
        args: [parsed.search],
        workflowExecutionTimeout: '30s',
      });
      if (userLeft) await cancelWorkflow();

      res.json(await handle.result());
    } catch (err) {
      if (userLeft) return;
      const { status, message } = describeError(err);
      console.error(`[api] ${workflowId} failed: ${message}`);
      res.status(status).json({ message });
    }
  });

  return app;
}

function describeError(err: unknown): { status: number; message: string } {
  if (err instanceof WorkflowFailedError) {
    if (err.cause instanceof ApplicationFailure && err.cause.type === 'AllSuppliersFailed') {
      return { status: 502, message: 'Both suppliers are unavailable right now. Please try again.' };
    }
    if (err.cause instanceof TimeoutFailure) {
      return { status: 504, message: 'The search took too long. Please try again.' };
    }
  }
  if (err instanceof ServiceError) {
    return { status: 503, message: 'The search service is not available. Please try again.' };
  }
  return { status: 500, message: 'Something went wrong. Please try again.' };
}
