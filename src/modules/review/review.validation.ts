import { z } from 'zod';

export const createReviewSchema = z.object({
  body: z.object({
    orderId: z.string().trim().min(1, 'Order ID is required'),
    rating: z
      .number()
      .int('Rating must be a whole number')
      .min(1, 'Rating must be between 1 and 5')
      .max(5, 'Rating must be between 1 and 5'),
    comment: z.string().trim().min(3, 'Comment must be at least 3 characters').max(1000),
  }),
});
