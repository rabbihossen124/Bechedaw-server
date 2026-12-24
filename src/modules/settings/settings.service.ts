import { collections, getDb } from '../../config/db.js';

export interface ISiteSettingsPayload {
  heroImage?: string;
  heroImages?: string[];
  heroEyebrow?: string;
  heroTitle?: string;
  heroDescription?: string;
}

export const DEFAULT_SITE_SETTINGS = {
  heroImage: '/images/hero-banner.jpg',
  heroImages: ['/images/hero-banner.jpg'],
  heroEyebrow: 'Verified Community Marketplace',
  heroTitle: 'Quality Pre-Owned Finds, Trusted Locally.',
  heroDescription:
    'Buy and sell second-hand electronics, furniture, vehicles, books, and everyday essentials in one moderated marketplace with verified sellers and secure online payments.',
};

export async function getSiteSettings() {
  const db = getDb();
  const doc = await db.collection(collections.settings).findOne({ key: 'site' });

  const rawImages = Array.isArray(doc?.heroImages)
    ? doc.heroImages.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    : [];

  const singleFallback =
    typeof doc?.heroImage === 'string' && doc.heroImage.trim()
      ? doc.heroImage.trim()
      : DEFAULT_SITE_SETTINGS.heroImage;

  const heroImages = rawImages.length > 0 ? rawImages : [singleFallback];

  return {
    heroImage: heroImages[0],
    heroImages,
    heroEyebrow:
      typeof doc?.heroEyebrow === 'string' && doc.heroEyebrow.trim()
        ? doc.heroEyebrow
        : DEFAULT_SITE_SETTINGS.heroEyebrow,
    heroTitle:
      typeof doc?.heroTitle === 'string' && doc.heroTitle.trim()
        ? doc.heroTitle
        : DEFAULT_SITE_SETTINGS.heroTitle,
    heroDescription:
      typeof doc?.heroDescription === 'string' && doc.heroDescription.trim()
        ? doc.heroDescription
        : DEFAULT_SITE_SETTINGS.heroDescription,
  };
}

export async function updateSiteSettings(payload: ISiteSettingsPayload) {
  const db = getDb();
  const updates: Record<string, unknown> = {
    key: 'site',
    updatedAt: new Date(),
  };

  if (payload.heroImages !== undefined) {
    const cleaned = payload.heroImages.map((u) => u.trim()).filter(Boolean);
    if (cleaned.length > 0) {
      updates.heroImages = cleaned;
      updates.heroImage = cleaned[0];
    }
  } else if (payload.heroImage !== undefined) {
    const img = payload.heroImage.trim() || DEFAULT_SITE_SETTINGS.heroImage;
    updates.heroImage = img;
    updates.heroImages = [img];
  }

  if (payload.heroEyebrow !== undefined) updates.heroEyebrow = payload.heroEyebrow.trim();
  if (payload.heroTitle !== undefined) updates.heroTitle = payload.heroTitle.trim();
  if (payload.heroDescription !== undefined) {
    updates.heroDescription = payload.heroDescription.trim();
  }

  await db
    .collection(collections.settings)
    .updateOne({ key: 'site' }, { $set: updates }, { upsert: true });

  return getSiteSettings();
}
