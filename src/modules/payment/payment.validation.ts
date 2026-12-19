import { z } from 'zod';

export const createCheckoutSessionSchema = z.object({
  body: z.object({
    orderId: z.string().trim().min(1, 'Order ID is required'),
  }),
});

export const verifyPaymentSessionSchema = z.object({
  body: z.object({
    sessionId: z.string().trim().min(1, 'Stripe session ID is required'),
  }),
});
