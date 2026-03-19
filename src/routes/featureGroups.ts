import { Router, Request, Response, NextFunction } from 'express';
import {
  createFeatureGroup,
  listFeatureGroups,
  getFeatureGroupWithFeatures,
} from '../services/featureGroupService';

const router = Router();

router.post('/', (req: Request, res: Response, next: NextFunction) => {
  try {
    const group = createFeatureGroup(req.body);
    res.status(201).json(group);
  } catch (err) {
    next(err);
  }
});

router.get('/', (_req: Request, res: Response, next: NextFunction) => {
  try {
    const groups = listFeatureGroups();
    res.json(groups);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', (req: Request, res: Response, next: NextFunction) => {
  try {
    const group = getFeatureGroupWithFeatures(req.params.id);
    res.json(group);
  } catch (err) {
    next(err);
  }
});

export default router;
