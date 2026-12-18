import { z } from 'zod';

export const updateProfileSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80).optional(),
    profileImage: z
      .string()
      .trim()
      .url('Profile image must be a valid URL')
      .or(z.literal(''))
      .optional(),
    phone: z.string().trim().max(25).optional(),
    address: z.string().trim().max(250).optional(),
    businessName: z.string().trim().max(120).optional(),
    businessDescription: z.string().trim().max(500).optional(),
  }),
});

export const toggleBanSchema = z.object({
  body: z.object({
    isBanned: z.boolean(),
  }),
});
