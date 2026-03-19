import { Router, Request, Response } from 'express';
import { getDatabase } from '../database';

const router = Router();
const startTime = Date.now();

router.get('/', (_req: Request, res: Response) => {
  let dbStatus = 'ok';
  try {
    const db = getDatabase();
    db.prepare('SELECT 1').get();
  } catch {
    dbStatus = 'error';
  }

  const uptimeSeconds = Math.floor((Date.now() - startTime) / 1000);

  res.json({
    status: dbStatus === 'ok' ? 'healthy' : 'degraded',
    database: dbStatus,
    uptime_seconds: uptimeSeconds,
    timestamp: new Date().toISOString(),
  });
});

export default router;
