import { Router, Request, Response, NextFunction } from 'express';
import {
  createFeature,
  listFeatures,
  getFeatureWithStats,
  updateFeature,
  deleteFeature,
} from '../services/featureService';

const router = Router();

router.post('/', (req: Request, res: Response, next: NextFunction) => {
  try {
    const feature = createFeature(req.body);
    res.status(201).json(feature);
  } catch (err) {
    next(err);
  }
});

router.get('/', (req: Request, res: Response, next: NextFunction) => {
  try {
    const groupId = req.query.group_id as string | undefined;
    const features = listFeatures(groupId);
    res.json(features);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', (req: Request, res: Response, next: NextFunction) => {
  try {
    const feature = getFeatureWithStats(req.params.id);
    res.json(feature);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', (req: Request, res: Response, next: NextFunction) => {
  try {
    const feature = updateFeature(req.params.id, req.body);
    res.json(feature);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', (req: Request, res: Response, next: NextFunction) => {
  try {
    deleteFeature(req.params.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default router;
