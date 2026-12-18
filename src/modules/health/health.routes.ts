import { Router } from 'express';
import { sendResponse } from '../../utils/sendResponse.js';

const router = Router();

router.get('/', (_req, res) => {
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Bechedaw API server is running',
    data: {
      service: 'bechedaw-server',
      timestamp: new Date().toISOString(),
    },
  });
});

export const healthRoutes = router;
