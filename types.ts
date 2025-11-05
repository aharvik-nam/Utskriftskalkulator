
export interface PaperSettings {
    rollPrice: number;
    rollLength: number;
    pricePerM2: number;
}

export interface Settings {
    ink: {
        size: number;
        price: number;
    };
    maint: number;
    paper: {
        premium_luster: PaperSettings;
        enhanced_matte: PaperSettings;
        presentation: PaperSettings;
    };
    inkUsageFactor: number;
    maintUsageFactor: number;
}

export interface ColorUsage {
    cyan: number;
    magenta: number;
    yellow: number;
    black: number;
}

export interface ImageMetadata {
    fileName: string;
    isPdf: boolean;
    dimensions: {
        width: number; // in pixels
        height: number;
    };
}

export interface CalculationResult {
    totalCost: number;
    imageTotalCost: number;
    whiteBorderTotalCost: number;
    imagePaperCost: number;
    imageInkCost: number;
    imageMaintCost: number;
    inkVolumeMl: number;
    imageArea: number;
    whiteBorderPaperCost: number;
    whiteBorderMaintCost: number;
    whiteBorderArea: number;
    printWidth: number;
    printLength: number;
    paperType: string;
    paperSize: string;
    quality: string;
}

export type PaperType = 'premium_luster' | 'enhanced_matte' | 'presentation';
export type PaperSize = 'A5' | 'A4' | 'A3' | 'A2' | 'A1' | 'A0' | 'actual_size' | 'manual_size';
export type Quality = 'draft' | 'standard' | 'kvalitet';
