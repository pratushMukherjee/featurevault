import express from 'express';
import config from './config';
import { requestLogger } from './middleware/requestLogger';
import { errorHandler } from './middleware/errorHandler';
import featureGroupRoutes from './routes/featureGroups';
import featureRoutes from './routes/features';
import servingRoutes from './routes/serving';
import ingestionRoutes from './routes/ingestion';
import healthRoutes from './routes/health';
import { getDatabase } from './database';
import { getFreshnessReport, getSystemStats } from './services/monitoringService';

export function createApp(): express.Application {
  const app = express();

  // Middleware
  app.use(express.json({ limit: '10mb' }));
  if (config.logRequests) {
    app.use(requestLogger);
  }

  // Health check (top-level)
  app.use('/health', healthRoutes);

  // API routes
  app.use('/api/v1/feature-groups', featureGroupRoutes);
  app.use('/api/v1/features', featureRoutes);
  app.use('/api/v1/serve', servingRoutes);
  app.use('/api/v1/ingest', ingestionRoutes);

  // Monitoring routes
  app.get('/api/v1/monitoring/freshness', (_req, res, next) => {
    try {
      const report = getFreshnessReport();
      res.json(report);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/v1/monitoring/stats', (_req, res, next) => {
    try {
      const stats = getSystemStats();
      res.json(stats);
    } catch (err) {
      next(err);
    }
  });

  // Error handler
  app.use(errorHandler);

  return app;
}

// Start server if run directly
if (require.main === module) {
  // Initialize database
  getDatabase();
  console.log('Database initialized');

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`FeatureVault server running on port ${config.port}`);
    console.log(`Health check: http://localhost:${config.port}/health`);
    console.log(`API base: http://localhost:${config.port}/api/v1`);
  });
}
