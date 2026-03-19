import { Router, Request, Response, NextFunction } from 'express';
import { serveFeatures, serveBatch } from '../services/servingService';

const router = Router();

router.post('/', (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = serveFeatures(req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/batch', (req: Request, res: Response, next: NextFunction) => {
  try {
    const results = serveBatch(req.body);
    res.json(results);
  } catch (err) {
    next(err);
  }
});

export default router;
