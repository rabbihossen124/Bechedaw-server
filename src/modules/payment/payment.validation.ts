import { z } from 'zod';

export const createCheckoutSessionSchema = z.object({
  body: z
    .object({
      orderId: z.string().trim().min(1).optional(),
      listingId: z.string().trim().min(1).optional(),
      shippingAddress: z
        .string()
        .trim()
        .min(5, 'Shipping address must be at least 5 characters')
        .max(300)
        .optional(),
    })
    .refine(
      (data) => Boolean(data.orderId) || (Boolean(data.listingId) && Boolean(data.shippingAddress)),
      { message: 'Either orderId or listingId with shippingAddress is required' },
    ),
});

export const verifyPaymentSessionSchema = z.object({
  body: z.object({
    sessionId: z.string().trim().min(1, 'Stripe session ID is required'),
  }),
});
