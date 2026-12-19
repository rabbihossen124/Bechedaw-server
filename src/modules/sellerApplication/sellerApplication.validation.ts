import { z } from 'zod';

export const submitSellerApplicationSchema = z.object({
  body: z.object({
    businessName: z.string().trim().min(2, 'Business name is required').max(120),
    businessDescription: z
      .string()
      .trim()
      .min(10, 'Business description must be at least 10 characters')
      .max(600),
    nidOrDocument: z.string().trim().min(3, 'NID or verification document is required').max(500),
  }),
});

export const reviewSellerApplicationSchema = z.object({
  body: z.object({
    status: z.enum(['approved', 'rejected']),
  }),
});

export const updateSellerStatusSchema = z.object({
  body: z
    .object({
      sellerStatus: z.enum(['pending', 'approved', 'rejected']).optional(),
      isBanned: z.boolean().optional(),
    })
    .refine((data) => data.sellerStatus !== undefined || data.isBanned !== undefined, {
      message: 'At least one of sellerStatus or isBanned must be provided',
    }),
});
