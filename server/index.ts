import { env } from './config/env.js';
import { getDb } from './db/sqlite.js';
import { createApp } from './app.js';

await getDb();
const app = createApp();

app.listen(env.PORT, () => {
  console.log(`VyaparMantra API server running on http://localhost:${env.PORT}`);
});
