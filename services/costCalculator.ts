
import { Settings, ColorUsage, ImageMetadata, Quality, PaperType, PaperSize, CalculationResult } from '../types';
import { QUALITY_MULTIPLIERS, PAPER_SIZES, DPI, MAX_PRINTER_WIDTH_CM, ROLL_WIDTH_CM } from '../constants';

interface CalculationParams {
    settings: Settings;
    colorUsage: ColorUsage | null;
    imageMetadata: ImageMetadata | null;
    paperType: PaperType;
    paperSize: PaperSize;
    quality: Quality;
    manualWidth: number;
    manualHeight: number;
}

export const calculateCost = (params: CalculationParams): CalculationResult | { error: string } => {
    const { settings, colorUsage, imageMetadata, paperType, paperSize, quality, manualWidth, manualHeight } = params;

    let printWidth: number;
    let printLength: number;

    if (paperSize === 'actual_size') {
        if (!imageMetadata) return { error: 'Please upload an image to use "Actual Size".' };
        printWidth = (imageMetadata.dimensions.width / DPI) * 2.54;
        printLength = (imageMetadata.dimensions.height / DPI) * 2.54;
    } else if (paperSize === 'manual_size') {
        if (isNaN(manualWidth) || manualWidth <= 0 || isNaN(manualHeight) || manualHeight <= 0) {
            return { error: 'Please enter valid dimensions for manual size.' };
        }
        printWidth = manualWidth;
        printLength = manualHeight;
    } else {
        const dimensions = PAPER_SIZES[paperSize];
        printWidth = dimensions.width;
        printLength = dimensions.height;
    }

    if (printWidth > printLength) {
      [printWidth, printLength] = [printLength, printWidth]; // Orient to fit portrait on roll
    }

    if (printWidth > MAX_PRINTER_WIDTH_CM) {
        return { error: `Image width (${printWidth.toFixed(1)} cm) exceeds maximum printer width (${MAX_PRINTER_WIDTH_CM} cm).` };
    }

    const imageAreaM2 = (printWidth * printLength) / 10000;
    const whiteBorderAreaM2 = ((ROLL_WIDTH_CM - printWidth) * printLength) / 10000;
    
    // Paper Cost
    const paperPricePerM2 = settings.paper[paperType].pricePerM2;
    const imagePaperCost = imageAreaM2 * paperPricePerM2;
    const whiteBorderPaperCost = whiteBorderAreaM2 * paperPricePerM2;

    // Ink Cost
    const inkCostPerML = settings.ink.price / settings.ink.size;
    const qualityMultiplier = QUALITY_MULTIPLIERS[quality];
    const avgSaturation = colorUsage
        ? (colorUsage.cyan + colorUsage.magenta + colorUsage.yellow + colorUsage.black) / 4
        : 0.5; // Default saturation if no analysis
    const colorAdjustment = 0.5 + avgSaturation;
    
    const inkVolumeMl = settings.inkUsageFactor * colorAdjustment * qualityMultiplier * imageAreaM2;
    const imageInkCost = inkVolumeMl * inkCostPerML;

    // Maintenance Cost
    const maintFactor = settings.maintUsageFactor;
    const maintPrice = settings.maint;
    const imageMaintCost = (maintPrice * maintFactor * imageAreaM2) / 10;
    const whiteBorderMaintCost = (maintPrice * maintFactor * whiteBorderAreaM2) / 10;

    // Totals
    const imageTotalCost = imagePaperCost + imageInkCost + imageMaintCost;
    const whiteBorderTotalCost = whiteBorderPaperCost + whiteBorderMaintCost;
    const totalCost = imageTotalCost + whiteBorderTotalCost;

    return {
        totalCost,
        imageTotalCost,
        whiteBorderTotalCost,
        imagePaperCost,
        imageInkCost,
        imageMaintCost,
        inkVolumeMl,
        imageArea: imageAreaM2,
        whiteBorderPaperCost,
        whiteBorderMaintCost,
        whiteBorderArea: whiteBorderAreaM2,
        printWidth,
        printLength,
        paperType,
        paperSize,
        quality,
    };
};
