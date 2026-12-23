import { ObjectId } from 'mongodb';

export type ListingCondition = 'new' | 'like-new' | 'used' | 'refurbished';
export type ListingStatus = 'pending' | 'approved' | 'rejected' | 'sold' | 'active';

export interface IListingDocument {
  _id: ObjectId;
  title: string;
  description: string;
  images: string[];
  price: number;
  categoryId: ObjectId;
  condition: ListingCondition;
  location: string;
  sellerId: ObjectId;
  status: ListingStatus;
  stock?: number;
  isFeatured: boolean;
  views: number;
  isDeleted?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICreateListingPayload {
  title: string;
  description: string;
  images: string[];
  price: number;
  categoryId: string;
  condition: ListingCondition;
  location: string;
  stock?: number;
}

export interface IUpdateListingPayload {
  title?: string;
  description?: string;
  images?: string[];
  price?: number;
  categoryId?: string;
  condition?: ListingCondition;
  location?: string;
  stock?: number;
}

export interface ISellerListingQuery {
  status?: ListingStatus;
  page?: number;
  limit?: number;
}

export interface IAdminListingQuery {
  search?: string;
  status?: ListingStatus;
  categoryId?: string;
  condition?: ListingCondition;
  isFeatured?: boolean;
  sort?: 'newest' | 'oldest' | 'price_asc' | 'price_desc' | 'views';
  page?: number;
  limit?: number;
}

export interface IPublicListingQuery {
  search?: string;
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  condition?: ListingCondition;
  location?: string;
  sort?: 'newest' | 'price_asc' | 'price_desc' | 'views' | 'popular';
  page?: number;
  limit?: number;
}
