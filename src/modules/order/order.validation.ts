import { z } from 'zod';

export const createOrderSchema = z.object({
  body: z.object({
    listingId: z.string().trim().min(1, 'Listing ID is required'),
    shippingAddress: z
      .string()
      .trim()
      .min(5, 'Shipping address must be at least 5 characters')
      .max(300),
  }),
});

export const updateOrderStatusSchema = z.object({
  body: z.object({
    status: z.enum(['confirmed', 'shipped', 'delivered', 'cancelled', 'refunded']),
  }),
});
