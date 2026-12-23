import { z } from 'zod';

export const aiChatSchema = z.object({
  body: z.object({
    message: z
      .string()
      .trim()
      .min(1, 'Message cannot be empty')
      .max(1000, 'Message is too long (max 1000 characters)'),
    currentPath: z.string().trim().max(200).optional(),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'model']),
          text: z.string().trim().min(1).max(2000),
        }),
      )
      .max(12)
      .optional(),
  }),
});
