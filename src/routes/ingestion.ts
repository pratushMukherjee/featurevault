import { Router, Request, Response, NextFunction } from 'express';
import {
  ingestFeatures,
  listIngestionJobs,
  getIngestionJob,
} from '../services/ingestionService';

const router = Router();

router.post('/', (req: Request, res: Response, next: NextFunction) => {
  try {
    const job = ingestFeatures(req.body);
    res.status(201).json(job);
  } catch (err) {
    next(err);
  }
});

router.get('/jobs', (_req: Request, res: Response, next: NextFunction) => {
  try {
    const jobs = listIngestionJobs();
    res.json(jobs);
  } catch (err) {
    next(err);
  }
});

router.get('/jobs/:id', (req: Request, res: Response, next: NextFunction) => {
  try {
    const job = getIngestionJob(req.params.id);
    res.json(job);
  } catch (err) {
    next(err);
  }
});

export default router;
