import type {
  Category,
  DealVerdict,
  PricePoint,
  ProductItem,
  SelectionEntry,
  ShopperProfile,
  UserPreferences,
} from '../types/shopping';
import { PRODUCT_PHOTOS, type ProductPhoto } from '../data/photos';
import { STORE_PHOTOS, type StorePhoto } from '../data/storePhotos';

const CATEGORY_IMAGE_MAP: Record<Category, string> = {
  'Skincare & Beauty': './products/skincare-beauty.jpg',
  'Shoes & Sneakers': './products/shoes-sneakers.jpg',
  'Accessories & Jewelry': './products/accessories-jewelry.jpg',
  'Apparel & Loungewear': './products/apparel-loungewear.jpg',
  'Cookware & Kitchen': './products/cookware-kitchen.jpg',
  'Tech & Audio': './products/tech-audio.jpg',
  'Fitness & Travel': './products/fitness-travel.jpg',
  'Gaming & Home Theater': './products/gaming-theater.jpg',
  'Home & Furniture': './products/home-furniture.jpg',
  'Smart Home': './products/smart-home.jpg',
  'Toys & Kids': './products/toys-kids.jpg',
  'Outdoor & Camping': './products/outdoor-camping.jpg',
  'Pet Supplies': './products/pet-supplies.jpg',
};

/**
 * Image for a product, in priority order: a user-supplied URL (custom items),
 * the retailer's official photo, a vetted freely licensed photo, then the
 * category photo.
 */
export function getProductImageSrc(
  product: Pick<ProductItem, 'id' | 'category' | 'imageUrl'>,
): string {
  const custom = product.imageUrl;
  if (custom && (custom.startsWith('http') || custom.startsWith('./') || custom.startsWith('/'))) {
    return custom;
  }
  const store = STORE_PHOTOS[product.id];
  if (store) return store.url;
  return getLocalImageSrc(product);
}

/** Image bundled with the site: never depends on another server being up. */
export function getLocalImageSrc(product: Pick<ProductItem, 'id' | 'category'>): string {
  const photo = PRODUCT_PHOTOS[product.id];
  if (photo) return `./products/items/${photo.file}`;
  return CATEGORY_IMAGE_MAP[product.category] ?? './products/tech-audio.jpg';
}

/**
 * onError handler for product images: swap to the bundled image once, so a
 * moved or blocked retailer photo never leaves a broken image behind.
 */
export function handleProductImageError(
  event: { currentTarget: HTMLImageElement },
  product: Pick<ProductItem, 'id' | 'category'>,
): void {
  const img = event.currentTarget;
  if (img.dataset.fallback === '1') return;
  img.dataset.fallback = '1';
  img.src = getLocalImageSrc(product);
}

export function getPhotoCredit(productId: string): ProductPhoto | undefined {
  return PRODUCT_PHOTOS[productId];
}

export function getStorePhoto(productId: string): StorePhoto | undefined {
  return STORE_PHOTOS[productId];
}

export function getDiscountPercent(msrp: number, currentPrice: number): number {
  if (msrp <= 0) return 0;
  return Math.max(0, Math.round(((msrp - currentPrice) / msrp) * 100));
}

export function getSavingsAmount(msrp: number, currentPrice: number): number {
  return Math.max(0, Number((msrp - currentPrice).toFixed(2)));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function computeVerdict(
  msrp: number,
  currentPrice: number,
  allTimeLow: number,
  avg90Day: number,
): DealVerdict {
  if (currentPrice <= allTimeLow * 1.02) {
    return 'all-time-low';
  }
  if (currentPrice > avg90Day * 1.02 || currentPrice >= msrp * 0.94) {
    return 'watch-out';
  }
  if (currentPrice <= avg90Day * 0.85 || currentPrice <= msrp * 0.72) {
    return 'great-deal';
  }
  return 'fair-deal';
}

export function computePersonalizedScore(
  product: ProductItem,
  prefs: UserPreferences,
): number {
  let score = 58;

  if (prefs.genderFocus === 'all') {
    score += 10;
  } else if (product.genderFocus === prefs.genderFocus) {
    score += 20;
  } else if (product.genderFocus === 'unisex') {
    score += 13;
  } else {
    score -= 12;
  }

  if (prefs.favoriteCategories.includes(product.category)) {
    score += 16;
  }

  if (prefs.budgetTier === 'under-75') {
    score += product.currentPrice <= 75 ? 10 : -8;
  } else if (prefs.budgetTier === 'mid') {
    score += product.currentPrice > 75 && product.currentPrice <= 300 ? 10 : 0;
  } else if (prefs.budgetTier === 'luxury') {
    score += product.currentPrice >= 250 ? 10 : 0;
  }

  if (product.verdict === 'all-time-low') score += 8;
  else if (product.verdict === 'great-deal') score += 4;
  else if (product.verdict === 'watch-out') score -= 18;

  return Math.max(40, Math.min(99, score));
}

export function getVerdictMeta(verdict: DealVerdict): {
  label: string;
  shortLabel: string;
  description: string;
  toneClass: string;
} {
  switch (verdict) {
    case 'all-time-low':
      return {
        label: 'All-Time Low',
        shortLabel: 'ATL',
        description: 'Matches or beats the lowest tracked 12-month price.',
        toneClass: 'verdict-atl',
      };
    case 'great-deal':
      return {
        label: 'Verified Drop',
        shortLabel: 'GREAT',
        description: 'Significantly below the 90-day average selling price.',
        toneClass: 'verdict-great',
      };
    case 'fair-deal':
      return {
        label: 'Solid Sale',
        shortLabel: 'GOOD',
        description: 'Respectable Black Friday markdown, though similar promos occur.',
        toneClass: 'verdict-fair',
      };
    case 'watch-out':
      return {
        label: 'Fake Markdown Alert',
        shortLabel: 'WAIT',
        description: 'Price was lower earlier this year or discount is minimal vs. 90-day average.',
        toneClass: 'verdict-warn',
      };
  }
}

export function generateDefaultHistory(msrp: number, currentPrice: number): PricePoint[] {
  const months = ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Oct', 'BF 26'];
  const mid = Number(((msrp + currentPrice) / 2).toFixed(0));
  return months.map((month, idx) => {
    if (idx === months.length - 1) {
      return { month, price: currentPrice, note: 'Black Friday' };
    }
    if (idx === 3) {
      return { month, price: Math.round(msrp * 0.82), note: 'Summer Promo' };
    }
    if (idx === 5) {
      return { month, price: msrp, note: 'Pre-BF MSRP' };
    }
    return { month, price: idx % 2 === 0 ? msrp : mid };
  });
}

export interface SharePayload {
  shoppers: ShopperProfile[];
  selections: SelectionEntry[];
  customItems: ProductItem[];
}

export function encodeSharePayload(payload: SharePayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSharePayload(encoded: string): SharePayload | null {
  try {
    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<SharePayload>;
    if (!Array.isArray(parsed.shoppers) || !Array.isArray(parsed.selections)) {
      return null;
    }
    return {
      shoppers: parsed.shoppers,
      selections: parsed.selections,
      customItems: Array.isArray(parsed.customItems) ? parsed.customItems : [],
    };
  } catch {
    return null;
  }
}
