import { Router } from 'express';
import { getHealth, getSimulatorHealth } from '../controllers/healthController.js';

const router = Router();

router.get('/', getHealth);
router.get('/simulator', getSimulatorHealth);

export default router;
