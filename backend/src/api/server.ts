import { Client, Connection } from '@temporalio/client';
import { API_PORT, TEMPORAL_ADDRESS } from '../shared/config';
import { createApiApp } from './app';

const connection = Connection.lazy({ address: TEMPORAL_ADDRESS });
const client = new Client({ connection });

createApiApp(client).listen(API_PORT, () => {
  console.log(`API running on http://localhost:${API_PORT}`);
});
