
import { PaperSize, Quality } from './types';

export const PAPER_SIZES: Record<Exclude<PaperSize, 'actual_size' | 'manual_size'>, { width: number; height: number }> = {
    'A5': { width: 14.8, height: 21.0 },
    'A4': { width: 21.0, height: 29.7 },
    'A3': { width: 29.7, height: 42.0 },
    'A2': { width: 42.0, height: 59.4 },
    'A1': { width: 59.4, height: 84.1 },
    'A0': { width: 84.1, height: 118.9 }
};

export const QUALITY_MULTIPLIERS: Record<Quality, number> = {
    draft: 0.6,
    standard: 1.0,
    kvalitet: 1.7,
};

export const PAPER_TYPE_NAMES: Record<string, string> = {
    premium_luster: 'Foto Papir (Premium Luster)',
    enhanced_matte: 'Matt Papir (Enhanced Matte)',
    presentation: 'Presentation Paper',
};

export const QUALITY_NAMES: Record<string, string> = {
    draft: 'Draft',
    standard: 'Standard',
    kvalitet: 'Kvalitet',
};

export const MAX_PRINTER_WIDTH_CM = 111.8;
export const ROLL_WIDTH_CM = 111.8;
export const DPI = 300;
