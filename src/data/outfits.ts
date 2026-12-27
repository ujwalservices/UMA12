import type { OutfitId } from '../types';

export interface UmaOutfit {
  id: OutfitId;
  name: string;
  fabric: string;
  mood: string;
  image: string;
  accentHex: string;
  glowRgba: string;
  keywords: string[];
  selfPickReason: string;
}

export const UMA_OUTFITS: UmaOutfit[] = [
  {
    id: 'royal',
    name: 'Black Frock',
    fabric: 'Tiered Off-Shoulder Dress · Gold Watch',
    mood: 'Signature Everyday',
    image: '/src/assets/images/uma_black_tiered_frock_1798310215517.jpg',
    accentHex: '#B6A5E8',
    glowRgba: 'rgba(182, 165, 232, 0.22)',
    keywords: ['black', 'frock', 'dress', 'kala', 'kaala', 'western', 'classic', 'default', 'royal'],
    selfPickReason: 'Switched to the black tiered off-shoulder frock dress with gold watch — sleek and classy for Ujwal!',
  },
  {
    id: 'festive',
    name: 'Champagne Gold',
    fabric: 'Silk Zari Saree · Black Blouse',
    mood: 'Glamorous Evening',
    image: '/src/assets/images/uma_champagne_gold_saree_1798310268225.jpg',
    accentHex: '#DFC28E',
    glowRgba: 'rgba(223, 194, 142, 0.22)',
    keywords: ['gold', 'champagne', 'beige', 'sunehra', 'festive', 'shaadi', 'party', 'glam', 'crimson', 'red', 'warm', 'cute'],
    selfPickReason: 'Switched to the glamorous Champagne Gold zari saree with black silk blouse — classy evening look for Ujwal!',
  },
  {
    id: 'pastel',
    name: 'Wine Glam',
    fabric: 'Shimmer Satin Saree · Gold Cuff',
    mood: 'Bold & Glamorous',
    image: '/src/assets/images/uma_wine_glam_evening_1798310956253.jpg',
    accentHex: '#D88AA2',
    glowRgba: 'rgba(216, 138, 162, 0.24)',
    keywords: ['wine', 'burgundy', 'maroon', 'glam', 'bold', 'hot', 'sexy', 'date', 'night', 'pink', 'pastel', 'lavender', 'purple', 'soft', 'calm', 'sleep', 'study', 'read'],
    selfPickReason: 'Switched to the bold Wine Glam shimmer-satin saree with berry-rose glam makeup — confident evening vibes for Ujwal!',
  },
  {
    id: 'emerald',
    name: 'Emerald Cream',
    fabric: 'Chanderi Silk · Watch',
    mood: 'Work & Focus',
    image: '/src/assets/images/uma_saree_emerald_1798307660067.jpg',
    accentHex: '#5AB89B',
    glowRgba: 'rgba(90, 184, 155, 0.22)',
    keywords: ['green', 'emerald', 'hara', 'cream', 'work', 'office', 'focus', 'tax', 'code', 'meeting'],
    selfPickReason: 'Picked crisp emerald & cream Chanderi for sharp focus on coding, reports, and tax work.',
  },
];

export function getOutfit(id: OutfitId): UmaOutfit {
  return UMA_OUTFITS.find((o) => o.id === id) || UMA_OUTFITS[0];
}
