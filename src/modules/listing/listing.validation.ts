import { z } from 'zod';

const conditionEnum = z.enum(['new', 'like-new', 'used', 'refurbished']);
const imageUrlSchema = z.string().trim().url('Each image must be a valid URL');

export const createListingSchema = z.object({
  body: z.object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(140),
    description: z
      .string()
      .trim()
      .min(10, 'Description must be at least 10 characters')
      .max(3000),
    images: z.array(imageUrlSchema).min(1, 'At least one listing image is required').max(8),
    price: z.number().finite().positive('Price must be greater than 0'),
    categoryId: z.string().trim().min(1, 'Category is required'),
    condition: conditionEnum,
    location: z.string().trim().min(2, 'Location is required').max(120),
    stock: z.number().int().min(1, 'Stock must be at least 1').max(9999).optional(),
  }),
});

export const updateListingSchema = z.object({
  body: z
    .object({
      title: z.string().trim().min(3, 'Title must be at least 3 characters').max(140).optional(),
      description: z
        .string()
        .trim()
        .min(10, 'Description must be at least 10 characters')
        .max(3000)
        .optional(),
      images: z.array(imageUrlSchema).min(1, 'At least one listing image is required').max(8).optional(),
      price: z.number().finite().positive('Price must be greater than 0').optional(),
      categoryId: z.string().trim().min(1, 'Category is required').optional(),
      condition: conditionEnum.optional(),
      location: z.string().trim().min(2, 'Location is required').max(120).optional(),
      stock: z.number().int().min(0, 'Stock cannot be negative').max(9999).optional(),
    })
    .refine(
      (data) => Object.values(data).some((value) => value !== undefined),
      { message: 'At least one field must be provided for update' },
    ),
});

export const updateListingStatusSchema = z.object({
  body: z.object({
    status: z.enum(['pending', 'approved', 'rejected', 'active', 'sold']),
  }),
});

export const toggleListingFeatureSchema = z.object({
  body: z.object({
    isFeatured: z.boolean(),
  }),
});
