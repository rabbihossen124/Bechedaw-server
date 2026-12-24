import { z } from 'zod';

const heroImageSchema = z
  .string()
  .trim()
  .refine(
    (val) => val === '' || val.startsWith('/') || /^https?:\/\/.+/i.test(val),
    'Banner image must be a valid URL or relative path',
  );

export const updateSiteSettingsSchema = z.object({
  body: z
    .object({
      heroImage: heroImageSchema.optional(),
      heroImages: z.array(heroImageSchema).min(1).max(6).optional(),
      heroEyebrow: z.string().trim().min(2).max(80).optional(),
      heroTitle: z.string().trim().min(3).max(140).optional(),
      heroDescription: z.string().trim().min(10).max(500).optional(),
    })
    .refine((data) => Object.values(data).some((v) => v !== undefined), {
      message: 'At least one field must be provided',
    }),
});
