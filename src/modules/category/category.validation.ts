import { z } from 'zod';

const imageUrlSchema = z
  .string()
  .trim()
  .url('Category image must be a valid URL')
  .or(z.literal(''));

const parentIdSchema = z.string().trim().nullable().optional();

export const createCategorySchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Category name must be at least 2 characters').max(80),
    description: z.string().trim().max(400).optional(),
    image: imageUrlSchema.optional(),
    parentId: parentIdSchema,
    isActive: z.boolean().optional(),
  }),
});

export const updateCategorySchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2, 'Category name must be at least 2 characters').max(80).optional(),
      description: z.string().trim().max(400).optional(),
      image: imageUrlSchema.optional(),
      parentId: parentIdSchema,
      isActive: z.boolean().optional(),
    })
    .refine(
      (data) =>
        data.name !== undefined ||
        data.description !== undefined ||
        data.image !== undefined ||
        data.parentId !== undefined ||
        data.isActive !== undefined,
      { message: 'At least one field must be provided for update' },
    ),
});
