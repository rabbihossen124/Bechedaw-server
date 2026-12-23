import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { globalErrorHandler } from './middlewares/error.middleware.js';
import { notFoundHandler } from './middlewares/notFound.middleware.js';
import { aiRoutes } from './modules/ai/ai.routes.js';
import { analyticsRoutes } from './modules/analytics/analytics.routes.js';
import { categoryRoutes } from './modules/category/category.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { listingRoutes } from './modules/listing/listing.routes.js';
import { orderRoutes } from './modules/order/order.routes.js';
import { webhookHandler } from './modules/payment/payment.controller.js';
import { paymentRoutes } from './modules/payment/payment.routes.js';
import { reviewRoutes } from './modules/review/review.routes.js';
import {
  sellerApplicationRoutes,
  sellerRoutes,
} from './modules/sellerApplication/sellerApplication.routes.js';
import { settingsRoutes } from './modules/settings/settings.routes.js';
import { userRoutes } from './modules/user/user.routes.js';

const app = express();

app.use(
  cors({
    origin: env.clientUrls,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);

app.post(
  '/api/v1/payments/webhook',
  express.raw({ type: 'application/json' }),
  async (_req: Request, _res: Response, next: NextFunction) => {
    try {
      await connectDatabase();
      next();
    } catch (err) {
      next(err);
    }
  },
  webhookHandler,
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

app.use(async (req: Request, _res: Response, next: NextFunction) => {
  if (req.path === '/' || req.path.startsWith('/api/v1/health')) {
    next();
    return;
  }
  try {
    await connectDatabase();
    next();
  } catch (err) {
    next(err);
  }
});

app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Bechedaw.com API',
  });
});

app.use('/api/v1/health', healthRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/seller-applications', sellerApplicationRoutes);
app.use('/api/v1/sellers', sellerRoutes);
app.use('/api/v1/categories', categoryRoutes);
app.use('/api/v1/listings', listingRoutes);
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1/payments', paymentRoutes);
app.use('/api/v1/reviews', reviewRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/ai', aiRoutes);
app.use('/api/v1/settings', settingsRoutes);

app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
