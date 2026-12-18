import app from './app.js';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';

async function bootstrap() {
  try {
    if (env.mongodbUri) {
      await connectDatabase();
    }
    app.listen(env.port, () => {
      console.log(`Bechedaw server listening on port ${env.port}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

bootstrap();
