
import React, { useState, useCallback, useMemo, useEffect, useRef, createContext, useContext, ReactNode, FC, ChangeEvent, DragEvent } from 'react';
import ReactDOM from 'react-dom/client';

// ===============================================================================================
// CONSOLIDATED FROM: types.ts
// ===============================================================================================

interface PaperSettings {
    rollPrice: number;
    rollLength: number;
    pricePerM2: number;
}

interface Settings {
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

interface ColorUsage {
    cyan: number;
    magenta: number;
    yellow: number;
    black: number;
}

interface ImageMetadata {
    fileName: string;
    isPdf: boolean;
    dimensions: {
        width: number; // in pixels
        height: number;
    };
}

interface CalculationResult {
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

type PaperType = 'premium_luster' | 'enhanced_matte' | 'presentation';
type PaperSize = 'A5' | 'A4' | 'A3' | 'A2' | 'A1' | 'A0' | 'actual_size' | 'manual_size';
type Quality = 'draft' | 'standard' | 'kvalitet';


// ===============================================================================================
// CONSOLIDATED FROM: constants.ts
// ===============================================================================================

const PAPER_SIZES: Record<Exclude<PaperSize, 'actual_size' | 'manual_size'>, { width: number; height: number }> = {
    'A5': { width: 14.8, height: 21.0 },
    'A4': { width: 21.0, height: 29.7 },
    'A3': { width: 29.7, height: 42.0 },
    'A2': { width: 42.0, height: 59.4 },
    'A1': { width: 59.4, height: 84.1 },
    'A0': { width: 84.1, height: 118.9 }
};

const QUALITY_MULTIPLIERS: Record<Quality, number> = {
    draft: 0.6,
    standard: 1.0,
    kvalitet: 1.7,
};

const PAPER_TYPE_NAMES: Record<string, string> = {
    premium_luster: 'Foto Papir (Premium Luster)',
    enhanced_matte: 'Matt Papir (Enhanced Matte)',
    presentation: 'Presentation Paper',
};

const QUALITY_NAMES: Record<string, string> = {
    draft: 'Draft',
    standard: 'Standard',
    kvalitet: 'Kvalitet',
};

const MAX_PRINTER_WIDTH_CM = 111.8;
const ROLL_WIDTH_CM = 111.8;
const DPI = 300;


// ===============================================================================================
// CONSOLIDATED FROM: services/imageAnalyzer.ts
// ===============================================================================================

declare const UTIF: any;
declare const pdfjsLib: any;

const rgbToCmyk = (r: number, g: number, b: number): { c: number; m: number; y: number; k: number } => {
    r /= 255;
    g /= 255;
    b /= 255;
    const k = 1 - Math.max(r, g, b);
    let c = 0, m = 0, y = 0;
    if (k < 1) {
        c = (1 - r - k) / (1 - k);
        m = (1 - g - k) / (1 - k);
        y = (1 - b - k) / (1 - k);
    }
    return { c, m, y, k };
};

const calculateColorUsageFromPixels = (pixels: Uint8ClampedArray): ColorUsage => {
    let totalCyan = 0;
    let totalMagenta = 0;
    let totalYellow = 0;
    let totalBlack = 0;
    let pixelCount = 0;
    const sampleRate = 20;

    for (let i = 0; i < pixels.length; i += 4 * sampleRate) {
        const a = pixels[i + 3];
        if (a < 128) continue;

        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];

        const cmyk = rgbToCmyk(r, g, b);
        totalCyan += cmyk.c;
        totalMagenta += cmyk.m;
        totalYellow += cmyk.y;
        totalBlack += cmyk.k;
        pixelCount++;
    }

    if (pixelCount === 0) return { cyan: 0.25, magenta: 0.25, yellow: 0.25, black: 0.25 };

    return {
        cyan: totalCyan / pixelCount,
        magenta: totalMagenta / pixelCount,
        yellow: totalYellow / pixelCount,
        black: totalBlack / pixelCount,
    };
};

const analyzeGenericImage = (file: File): Promise<{ colorUsage: ColorUsage; metadata: ImageMetadata }> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                const metadata: ImageMetadata = {
                    fileName: file.name,
                    isPdf: false,
                    dimensions: { width: img.naturalWidth, height: img.naturalHeight },
                };

                const maxSampleSize = 1000;
                const scale = Math.min(1, maxSampleSize / Math.max(img.width, img.height));
                const canvas = document.createElement('canvas');
                canvas.width = img.width * scale;
                canvas.height = img.height * scale;
                const ctx = canvas.getContext('2d');
                if (!ctx) return reject(new Error('Could not get canvas context'));

                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const colorUsage = calculateColorUsageFromPixels(imageData.data);

                URL.revokeObjectURL(img.src);
                resolve({ colorUsage, metadata });
            };
            img.onerror = () => reject(new Error('Image failed to load'));
            img.src = e.target?.result as string;
        };
        reader.onerror = () => reject(new Error('File could not be read'));
        reader.readAsDataURL(file);
    });
};

const analyzeTiff = (file: File): Promise<{ colorUsage: ColorUsage; metadata: ImageMetadata }> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const ifds = UTIF.decode(e.target!.result);
                const firstPage = ifds[0];
                UTIF.decodeImage(e.target!.result, firstPage);
                const rgba = UTIF.toRGBA8(firstPage);

                 const metadata: ImageMetadata = {
                    fileName: file.name,
                    isPdf: false,
                    dimensions: { width: firstPage.width, height: firstPage.height },
                };

                const colorUsage = calculateColorUsageFromPixels(new Uint8ClampedArray(rgba.buffer));

                resolve({ colorUsage, metadata });
            } catch (error) {
                reject(error);
            }
        };
        reader.onerror = () => reject(new Error('Could not read TIFF file'));
        reader.readAsArrayBuffer(file);
    });
};

const analyzePdf = (file: File): Promise<{ colorUsage: ColorUsage; metadata: ImageMetadata }> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const typedArray = new Uint8Array(e.target!.result as ArrayBuffer);
                const pdf = await pdfjsLib.getDocument({ data: typedArray }).promise;
                const page = await pdf.getPage(1);
                const viewport1 = page.getViewport({ scale: 1.0 });
                
                const metadata: ImageMetadata = {
                    fileName: file.name,
                    isPdf: true,
                    dimensions: { width: viewport1.width, height: viewport1.height },
                };

                const maxSampleSize = 500;
                const scale = Math.min(1, maxSampleSize / Math.max(viewport1.width, viewport1.height));
                const viewport = page.getViewport({ scale });
                
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const ctx = canvas.getContext('2d');
                if (!ctx) return reject(new Error('Could not get canvas context'));

                await page.render({ canvasContext: ctx, viewport }).promise;
                const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const colorUsage = calculateColorUsageFromPixels(imageData.data);

                resolve({ colorUsage, metadata });
            } catch (error) {
                console.warn('PDF rendering failed, using fallback color estimation.', error);
                const colorUsage: ColorUsage = { cyan: 0.4, magenta: 0.35, yellow: 0.35, black: 0.3 };
                const metadata: ImageMetadata = { fileName: file.name, isPdf: true, dimensions: { width: 2480, height: 3508 } }; // A4 at 300dpi
                resolve({ colorUsage, metadata });
            }
        };
        reader.onerror = () => reject(new Error('Could not read PDF file'));
        reader.readAsArrayBuffer(file);
    });
};

const analyzeFile = (file: File): Promise<{ colorUsage: ColorUsage; metadata: ImageMetadata }> => {
    const fileName = file.name.toLowerCase();
    const fileType = file.type;

    if (fileName.endsWith('.tif') || fileName.endsWith('.tiff') || fileType === 'image/tiff') {
        return analyzeTiff(file);
    }
    if (fileName.endsWith('.pdf') || fileType === 'application/pdf') {
        return analyzePdf(file);
    }
    if (fileType.startsWith('image/')) {
        return analyzeGenericImage(file);
    }

    return Promise.reject(new Error('Unsupported file type'));
};


// ===============================================================================================
// CONSOLIDATED FROM: services/costCalculator.ts
// ===============================================================================================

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

const calculateCost = (params: CalculationParams): CalculationResult | { error: string } => {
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
    
    const paperPricePerM2 = settings.paper[paperType].pricePerM2;
    const imagePaperCost = imageAreaM2 * paperPricePerM2;
    const whiteBorderPaperCost = whiteBorderAreaM2 * paperPricePerM2;

    let inkVolumeMl = 0;
    let imageInkCost = 0;

    // Only calculate ink cost if an image has been analyzed (colorUsage is available)
    if (colorUsage) {
        const inkCostPerML = settings.ink.price / settings.ink.size;
        const qualityMultiplier = QUALITY_MULTIPLIERS[quality];
        const avgSaturation = (colorUsage.cyan + colorUsage.magenta + colorUsage.yellow + colorUsage.black) / 4;
        const colorAdjustment = 0.5 + avgSaturation;
        
        inkVolumeMl = settings.inkUsageFactor * colorAdjustment * qualityMultiplier * imageAreaM2;
        imageInkCost = inkVolumeMl * inkCostPerML;
    }

    const maintFactor = settings.maintUsageFactor;
    const maintPrice = settings.maint;
    const imageMaintCost = (maintPrice * maintFactor * imageAreaM2) / 10;
    const whiteBorderMaintCost = (maintPrice * maintFactor * whiteBorderAreaM2) / 10;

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

// ===============================================================================================
// CONSOLIDATED FROM: services/pdfGenerator.ts
// ===============================================================================================

declare const jspdf: any;

const generatePdfReport = (result: CalculationResult, colorUsage: ColorUsage | null) => {
    if (typeof jspdf === 'undefined') {
        alert('PDF library not loaded. Please refresh the page.');
        return;
    }

    const { jsPDF } = jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');
    const pageWidth = 210;
    const margin = 15;
    let yPos = margin;

    const addHeader = () => {
        doc.setFontSize(18);
        doc.setFont(undefined, 'bold');
        doc.text('Print Cost Report - Epson SC-P9500', pageWidth / 2, yPos, { align: 'center' });
        yPos += 10;
        doc.setFontSize(9);
        doc.setFont(undefined, 'normal');
        doc.setTextColor(100, 100, 100);
        doc.text(`Generated: ${new Date().toLocaleString('en-US')}`, pageWidth / 2, yPos, { align: 'center' });
        doc.setTextColor(0, 0, 0);
        yPos += 12;
    };

    const addVisualLayout = () => {
        doc.setFontSize(12);
        doc.setFont(undefined, 'bold');
        doc.text('Visual Layout', margin, yPos);
        yPos += 6;
        
        const diagramMaxWidth = 180;
        const diagramMaxHeight = 60;
        const scale = Math.min(diagramMaxWidth / ROLL_WIDTH_CM, diagramMaxHeight / result.printLength);
        
        const rollWidthMm = ROLL_WIDTH_CM * scale;
        const printWidthMm = result.printWidth * scale;
        const printLengthMm = result.printLength * scale;
        
        doc.setFillColor(220, 220, 220);
        doc.rect(margin, yPos, rollWidthMm, printLengthMm, 'F');
        doc.setFillColor(52, 152, 219);
        doc.rect(margin, yPos, printWidthMm, printLengthMm, 'F');
        doc.setDrawColor(231, 76, 60);
        doc.setLineWidth(0.5);
        doc.rect(margin, yPos, printWidthMm, printLengthMm, 'S');

        doc.setFontSize(8);
        doc.setTextColor(255, 255, 255);
        doc.text(`${result.printWidth.toFixed(1)} x ${result.printLength.toFixed(1)} cm`, margin + printWidthMm / 2, yPos + printLengthMm / 2, { align: 'center' });
        doc.setTextColor(0, 0, 0);

        yPos += printLengthMm + 10;
    };

    const addCostDetails = () => {
        let y = yPos;

        doc.setFontSize(14);
        doc.setFont(undefined, 'bold');
        doc.text('Cost Summary', margin, y);
        y += 8;

        doc.setFontSize(16);
        doc.setTextColor(16, 185, 129); // Emerald 500
        doc.text(`Total Cost: ${result.totalCost.toFixed(2)} NOK (ex. VAT)`, margin, y);
        doc.setTextColor(0, 0, 0);
        y += 10;

        (doc as any).autoTable({
            startY: y,
            head: [['Cost Component', 'Image Area', 'Waste Area', 'Total']],
            body: [
                ['Paper', `${result.imagePaperCost.toFixed(2)}`, `${result.whiteBorderPaperCost.toFixed(2)}`, `${(result.imagePaperCost + result.whiteBorderPaperCost).toFixed(2)}`],
                ['Ink', `${result.imageInkCost.toFixed(2)}`, '0.00', `${result.imageInkCost.toFixed(2)}`],
                ['Maintenance', `${result.imageMaintCost.toFixed(2)}`, `${result.whiteBorderMaintCost.toFixed(2)}`, `${(result.imageMaintCost + result.whiteBorderMaintCost).toFixed(2)}`],
            ],
            foot: [[
                { content: 'Subtotal', styles: { fontStyle: 'bold' } }, 
                `${result.imageTotalCost.toFixed(2)}`, 
                `${result.whiteBorderTotalCost.toFixed(2)}`, 
                { content: `${result.totalCost.toFixed(2)}`, styles: { fontStyle: 'bold' } }
            ]],
            theme: 'striped',
            headStyles: { fillColor: [37, 99, 235], fontStyle: 'bold' }, // Blue 600
            footStyles: { fillColor: [55, 65, 81], textColor: 255, fontStyle: 'bold' }, // Gray 700
            margin: { left: margin, right: margin }
        });

        y = (doc as any).lastAutoTable.finalY + 10;

        const printDetailsData = [
            ['Paper Type', PAPER_TYPE_NAMES[result.paperType] || result.paperType],
            ['Paper Size', result.paperSize.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())],
            ['Dimensions', `${result.printWidth.toFixed(1)} x ${result.printLength.toFixed(1)} cm`],
            ['Quality', QUALITY_NAMES[result.quality] || result.quality],
            ['Ink Volume', `${result.inkVolumeMl.toFixed(2)} ml`],
            ['Image Area', `${result.imageArea.toFixed(4)} m²`],
            ['Waste Area', `${result.whiteBorderArea.toFixed(4)} m²`],
        ];

        const colorAnalysisData = colorUsage ? [
            ['Cyan', `${(colorUsage.cyan * 100).toFixed(1)}%`],
            ['Magenta', `${(colorUsage.magenta * 100).toFixed(1)}%`],
            ['Yellow', `${(colorUsage.yellow * 100).toFixed(1)}%`],
            ['Black', `${(colorUsage.black * 100).toFixed(1)}%`],
        ] : [];
        
        const combinedBody = [];
        const numRows = Math.max(printDetailsData.length, colorAnalysisData.length);
        for (let i = 0; i < numRows; i++) {
            const pDetail = printDetailsData[i] || ['', ''];
            const cDetail = colorAnalysisData[i] || ['', ''];
            combinedBody.push([pDetail[0], pDetail[1], cDetail[0], cDetail[1]]);
        }

        (doc as any).autoTable({
            startY: y,
            head: [[
                { content: 'Print Details', colSpan: 2, styles: { halign: 'center' } },
                { content: 'Color Analysis', colSpan: 2, styles: { halign: 'center' } }
            ]],
            body: combinedBody,
            theme: 'grid',
            headStyles: {
                fillColor: [37, 99, 235],
                textColor: 255,
                fontStyle: 'bold',
            },
            columnStyles: {
                0: { fontStyle: 'bold' },
                2: { fontStyle: 'bold' }
            },
            margin: { left: margin, right: margin }
        });
    };
    
    addHeader();
    addVisualLayout();
    addCostDetails();

    doc.save(`PrintCostReport_${Date.now()}.pdf`);
};


// ===============================================================================================
// CONSOLIDATED FROM: hooks/useSettings.ts
// ===============================================================================================

const ROLL_WIDTH_M = ROLL_WIDTH_CM / 100;

const defaultSettings: Settings = {
    ink: { size: 700, price: 3000 },
    maint: 415,
    paper: {
        premium_luster: { rollPrice: 3327, rollLength: 30, pricePerM2: 3327 / (30 * ROLL_WIDTH_M) },
        enhanced_matte: { rollPrice: 1967, rollLength: 30, pricePerM2: 1967 / (30 * ROLL_WIDTH_M) },
        presentation: { rollPrice: 919, rollLength: 30, pricePerM2: 919 / (30 * ROLL_WIDTH_M) },
    },
    inkUsageFactor: 20,
    maintUsageFactor: 0.01,
};

interface SettingsContextType {
    settings: Settings;
    setSettings: React.Dispatch<React.SetStateAction<Settings>>;
    isLoading: boolean;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

const SettingsProvider = ({ children }: { children: ReactNode }) => {
    const [settings, setSettings] = useState<Settings>(defaultSettings);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        try {
            const storedSettings = localStorage.getItem('printCalculatorSettings');
            if (storedSettings) {
                setSettings(JSON.parse(storedSettings));
            }
        } catch (error) {
            console.error("Failed to load settings from localStorage", error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!isLoading) {
            try {
                localStorage.setItem('printCalculatorSettings', JSON.stringify(settings));
            } catch (error) {
                console.error("Failed to save settings to localStorage", error);
            }
        }
    }, [settings, isLoading]);

    return (
        <SettingsContext.Provider value={{ settings, setSettings, isLoading }}>
            {children}
        </SettingsContext.Provider>
    );
};

const useSettings = (): SettingsContextType => {
    const context = useContext(SettingsContext);
    if (context === undefined) {
        throw new Error('useSettings must be used within a SettingsProvider');
    }
    return context;
};

// ===============================================================================================
// CONSOLIDATED FROM: components/common/Card.tsx
// ===============================================================================================

interface CardProps {
    title: string;
    children: React.ReactNode;
    className?: string;
}

const Card: FC<CardProps> = ({ title, children, className = '' }) => {
    return (
        <div className={`bg-white p-6 rounded-lg shadow-sm border border-gray-200 ${className}`}>
            <h3 className="text-xl font-normal text-gray-800 mb-4 border-b border-gray-200 pb-3">{title}</h3>
            <div>{children}</div>
        </div>
    );
};

// ===============================================================================================
// CONSOLIDATED FROM: components/common/Tabs.tsx
// ===============================================================================================

type Tab = 'user' | 'admin';

interface TabsProps {
    activeTab: Tab;
    onTabChange: (tab: Tab) => void;
}

const Tabs: FC<TabsProps> = ({ activeTab, onTabChange }) => {
    const getTabClass = (tab: Tab) => {
        const baseClass = "px-6 py-3 font-normal focus:outline-none transition-colors duration-200";
        if (tab === activeTab) {
            return `${baseClass} text-gray-800 border-b-2 border-gray-800 font-semibold`;
        }
        return `${baseClass} text-gray-500 hover:text-gray-800`;
    };

    return (
        <div className="flex border-b border-gray-200 mb-8">
            <button className={getTabClass('user')} onClick={() => onTabChange('user')}>
                Kalkulator
            </button>
            <button className={getTabClass('admin')} onClick={() => onTabChange('admin')}>
                Admin
            </button>
        </div>
    );
};

// ===============================================================================================
// CONSOLIDATED FROM: components/user/LayoutVisualizer.tsx
// ===============================================================================================

interface LayoutVisualizerProps {
    printWidth: number;
    printLength: number;
}

const LayoutVisualizer: FC<LayoutVisualizerProps> = ({ printWidth, printLength }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);

        const canvasWidth = rect.width;
        const canvasHeight = rect.height;

        ctx.clearRect(0, 0, canvasWidth, canvasHeight);

        const margin = 20;
        const availableWidth = canvasWidth - 2 * margin;
        
        const scale = availableWidth / ROLL_WIDTH_CM;
        
        const rollWidthPx = ROLL_WIDTH_CM * scale;
        const printWidthPx = printWidth * scale;
        const printLengthPx = printLength * scale;

        const offsetX = (canvasWidth - rollWidthPx) / 2;
        const offsetY = (canvasHeight - printLengthPx) / 2;

        ctx.fillStyle = '#E5E7EB'; // gray-200
        ctx.fillRect(offsetX, offsetY, rollWidthPx, printLengthPx);
        
        ctx.fillStyle = '#60A5FA'; // blue-400
        ctx.fillRect(offsetX, offsetY, printWidthPx, printLengthPx);

        ctx.fillStyle = '#374151'; // gray-700
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';

        ctx.fillText(`${ROLL_WIDTH_CM.toFixed(1)} cm`, canvasWidth / 2, offsetY - 5);
        
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(`${printWidth.toFixed(1)} x ${printLength.toFixed(1)} cm`, offsetX + printWidthPx / 2, offsetY + printLengthPx / 2);
        
    }, [printWidth, printLength]);


    return (
        <div className="w-full bg-gray-50 rounded-lg p-4">
            <canvas ref={canvasRef} className="w-full h-48" />
             <div className="flex items-center justify-center space-x-4 mt-2 text-xs text-gray-500">
                <div className="flex items-center space-x-1">
                    <div className="w-3 h-3 rounded-sm bg-blue-400"></div>
                    <span>Bilde</span>
                </div>
                <div className="flex items-center space-x-1">
                    <div className="w-3 h-3 rounded-sm bg-gray-200 border border-gray-300"></div>
                    <span>Overflødig papir</span>
                </div>
            </div>
        </div>
    );
};

// ===============================================================================================
// CONSOLIDATED FROM: components/user/ResultDisplay.tsx
// ===============================================================================================

interface ResultDisplayProps {
    result: CalculationResult | { error: string };
    colorUsage: ColorUsage | null;
}

const AccordionItem: FC<{ title: string, subtitle: string, children: React.ReactNode, startOpen?: boolean }> = ({ title, subtitle, children, startOpen = false }) => {
    const [isOpen, setIsOpen] = useState(startOpen);
    return (
        <div className="border-b border-gray-200 last:border-b-0">
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="w-full flex justify-between items-center text-left py-4 px-2 hover:bg-gray-100/80 rounded-md"
            >
                <div>
                    <h4 className="font-normal text-gray-700">{title}</h4>
                    <span className="text-sm text-blue-600">{subtitle}</span>
                </div>
                <span className={`transform transition-transform duration-200 text-gray-500 ${isOpen ? 'rotate-180' : ''}`}>▼</span>
            </button>
            {isOpen && <div className="p-4 bg-gray-50 rounded-b-md">{children}</div>}
        </div>
    );
};

const ColorBar: FC<{ label: string; value: number; color: string }> = ({ label, value, color }) => (
    <div>
        <div className="flex justify-between mb-1 text-sm">
            <span className="font-medium text-gray-600">{label}</span>
            <span className="font-semibold text-gray-800">{value.toFixed(1)}%</span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2.5">
            <div className={color} style={{ width: `${value}%`, height: '100%', borderRadius: 'inherit' }}></div>
        </div>
    </div>
);


const ResultDisplay: FC<ResultDisplayProps> = ({ result, colorUsage }) => {
    if ('error' in result) {
        return (
            <div className="mt-8 p-6 bg-red-50 border border-red-300 text-red-700 rounded-lg">
                <h3 className="font-semibold text-lg mb-2">Beregningsfeil</h3>
                <p>{result.error}</p>
            </div>
        );
    }

    const handleGeneratePdf = () => {
        generatePdfReport(result, colorUsage);
    };

    return (
        <div className="mt-8 space-y-4">
            <div className="bg-white border border-gray-200 p-6 rounded-lg shadow-sm text-center">
                <p className="text-gray-500 text-sm uppercase tracking-wider font-light">Total kostnad (eks. MVA)</p>
                <p className="text-4xl font-bold text-emerald-600 my-2">{result.totalCost.toFixed(2)} NOK</p>
            </div>

            <div className="bg-white border border-gray-200 rounded-lg shadow-sm">
                <AccordionItem title="Kostnadsoversikt" subtitle="Detaljert visning av alle utgifter" startOpen={true}>
                    <div className="space-y-3 text-gray-600">
                        <h5 className="font-semibold text-lg text-gray-800 mt-2">Bildeområde: {result.imageTotalCost.toFixed(2)} NOK</h5>
                        <ul className="list-disc list-inside pl-4 space-y-1 text-sm">
                            <li>Papir: {result.imagePaperCost.toFixed(2)} NOK</li>
                            <li>Blekk: {result.imageInkCost.toFixed(2)} NOK ({result.inkVolumeMl.toFixed(2)} ml)</li>
                            <li>Vedlikehold: {result.imageMaintCost.toFixed(2)} NOK</li>
                        </ul>
                         <h5 className="font-semibold text-lg text-gray-800 mt-4">Overflødig papir: {result.whiteBorderTotalCost.toFixed(2)} NOK</h5>
                        <ul className="list-disc list-inside pl-4 space-y-1 text-sm">
                            <li>Papir: {result.whiteBorderPaperCost.toFixed(2)} NOK</li>
                            <li>Vedlikehold: {result.whiteBorderMaintCost.toFixed(2)} NOK</li>
                        </ul>
                    </div>
                </AccordionItem>
                
                <AccordionItem title="Visuell layout" subtitle="Hvordan utskriften passer på rullen">
                    <LayoutVisualizer printWidth={result.printWidth} printLength={result.printLength} />
                </AccordionItem>

                {colorUsage && (
                    <AccordionItem title="Fargeanalyse" subtitle="Estimert blekkmetning">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                           <ColorBar label="Cyan" value={colorUsage.cyan * 100} color="bg-cyan-400" />
                           <ColorBar label="Magenta" value={colorUsage.magenta * 100} color="bg-pink-500" />
                           <ColorBar label="Yellow" value={colorUsage.yellow * 100} color="bg-yellow-300" />
                           <ColorBar label="Black" value={colorUsage.black * 100} color="bg-gray-500" />
                        </div>
                    </AccordionItem>
                )}
            </div>

            <button
                onClick={handleGeneratePdf}
                className="w-full bg-emerald-600 text-white font-semibold py-3 px-4 rounded-lg hover:bg-emerald-700 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-opacity-50 flex items-center justify-center space-x-2 shadow-sm"
            >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M6 2a2 2 0 00-2 2v12a2 2 0 002 2h8a2 2 0 002-2V7.414A2 2 0 0015.414 6L12 2.586A2 2 0 0010.586 2H6zm5 6a1 1 0 10-2 0v3.586l-1.293-1.293a1 1 0 10-1.414 1.414l3 3a1 1 0 001.414 0l3-3a1 1 0 00-1.414-1.414L11 11.586V8z" clipRule="evenodd" />
                </svg>
                <span>Generer PDF-rapport</span>
            </button>
        </div>
    );
};

// ===============================================================================================
// CONSOLIDATED FROM: components/user/DropArea.tsx
// ===============================================================================================

interface DropAreaProps {
    onFileAnalyzed: (file: File) => void;
    isAnalyzing: boolean;
    analysisResult: { metadata: ImageMetadata | null } | null;
}

const DropArea: FC<DropAreaProps> = ({ onFileAnalyzed, isAnalyzing, analysisResult }) => {
    const [isDragOver, setIsDragOver] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleDrag = useCallback((e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
    }, []);

    const handleDragIn = useCallback((e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
            setIsDragOver(true);
        }
    }, []);

    const handleDragOut = useCallback((e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
    }, []);

    const handleDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            onFileAnalyzed(e.dataTransfer.files[0]);
            e.dataTransfer.clearData();
        }
    }, [onFileAnalyzed]);

    const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            onFileAnalyzed(e.target.files[0]);
        }
    };

    const handleClick = () => {
        fileInputRef.current?.click();
    };

    const baseClasses = "border-2 border-dashed rounded-xl p-8 text-center transition-all duration-300 cursor-pointer";
    const idleClasses = "border-gray-300 bg-gray-50 hover:border-blue-400";
    const dragOverClasses = "border-blue-500 bg-blue-50 scale-105 shadow-lg";
    const successClasses = "border-green-400 bg-green-50";

    const getClasses = () => {
        if (isDragOver) return `${baseClasses} ${dragOverClasses}`;
        if (analysisResult?.metadata || isAnalyzing) return `${baseClasses} ${successClasses}`;
        return `${baseClasses} ${idleClasses}`;
    }

    const renderContent = () => {
        if (isAnalyzing) {
            return (
                <div className="flex flex-col items-center justify-center text-blue-600">
                    <svg className="animate-spin h-10 w-10 mb-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <p className="font-semibold">Analyserer fil...</p>
                </div>
            );
        }
        if (analysisResult?.metadata) {
            return (
                <div className="text-green-700">
                    <p className="text-2xl mb-2">✅</p>
                    <p className="font-semibold text-lg">Fil analysert</p>
                    <p className="text-sm text-gray-600 truncate">{analysisResult.metadata.fileName}</p>
                    <button onClick={handleClick} className="mt-4 text-sm text-blue-600 hover:underline">Last opp en annen fil</button>
                </div>
            );
        }
        return (
            <div onClick={handleClick} className="text-gray-500">
                 <p className="text-3xl mb-2">📁</p>
                <p className="font-semibold text-lg text-gray-700">Dra og slipp en fil her</p>
                <p className="text-sm">JPG, TIFF, PDF</p>
                <p className="my-2 text-sm">eller</p>
                <span className="text-blue-600 font-semibold hover:underline">velg en fil fra maskinen</span>
            </div>
        );
    }

    return (
        <div 
            className={getClasses()}
            onDragEnter={handleDragIn}
            onDragLeave={handleDragOut}
            onDragOver={handleDrag}
            onDrop={handleDrop}
        >
            <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept=".jpg,.jpeg,.tif,.tiff,.pdf,image/*"
                onChange={handleFileSelect}
            />
            {renderContent()}
        </div>
    );
};

// ===============================================================================================
// CONSOLIDATED FROM: components/UserView.tsx
// ===============================================================================================

const UserView: FC = () => {
    const { settings, isLoading: settingsLoading } = useSettings();
    
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [paperType, setPaperType] = useState<PaperType>('premium_luster');
    const [paperSize, setPaperSize] = useState<PaperSize>('A4');
    const [quality, setQuality] = useState<Quality>('standard');
    const [manualWidth, setManualWidth] = useState<string>('');
    const [manualHeight, setManualHeight] = useState<string>('');
    
    const [analysisResult, setAnalysisResult] = useState<{ colorUsage: ColorUsage | null; metadata: ImageMetadata | null } | null>(null);
    const [calculationResult, setCalculationResult] = useState<CalculationResult | {error: string} | null>(null);

    const handleFileAnalyzed = useCallback(async (file: File) => {
        setIsAnalyzing(true);
        setError(null);
        setCalculationResult(null);
        try {
            const result = await analyzeFile(file);
            setAnalysisResult(result);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'An unknown error occurred during file analysis.');
            setAnalysisResult(null);
        } finally {
            setIsAnalyzing(false);
        }
    }, []);

    const handleCalculate = useCallback(() => {
        setError(null);
        if (settingsLoading) {
            setError("Settings are still loading, please wait.");
            return;
        }
        const result = calculateCost({
            settings,
            colorUsage: analysisResult?.colorUsage || null,
            imageMetadata: analysisResult?.metadata || null,
            paperType,
            paperSize,
            quality,
            manualWidth: parseFloat(manualWidth),
            manualHeight: parseFloat(manualHeight)
        });
        setCalculationResult(result);
    }, [settings, analysisResult, paperType, paperSize, quality, manualWidth, manualHeight, settingsLoading]);

    const actualSizeText = useMemo(() => {
        if (paperSize !== 'actual_size') return null;
        if (!analysisResult?.metadata) return <p className="text-sm text-yellow-600">Last opp et bilde for å bestemme faktisk størrelse.</p>;
        
        const widthCm = (analysisResult.metadata.dimensions.width / DPI) * 2.54;
        const heightCm = (analysisResult.metadata.dimensions.height / DPI) * 2.54;
        return <p className="text-sm text-green-600">{`Beregnet størrelse: ${widthCm.toFixed(1)} x ${heightCm.toFixed(1)} cm (ved ${DPI} DPI)`}</p>;
    }, [paperSize, analysisResult]);
    

    return (
        <div className="space-y-6">
            <Card title="1. Last opp bilde">
                <DropArea onFileAnalyzed={handleFileAnalyzed} isAnalyzing={isAnalyzing} analysisResult={analysisResult} />
                {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            </Card>

            <Card title="2. Velg utskriftsinnstillinger">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="paperType" className="block text-sm font-medium text-gray-600 mb-1">Papirtype</label>
                        <select id="paperType" value={paperType} onChange={e => setPaperType(e.target.value as PaperType)} className="w-full bg-white border-gray-300 rounded-md shadow-sm p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500">
                            {Object.entries(PAPER_TYPE_NAMES).map(([key, name]) => (
                                <option key={key} value={key}>{name}</option>
                            ))}
                        </select>
                    </div>
                     <div>
                        <label htmlFor="paperSize" className="block text-sm font-medium text-gray-600 mb-1">Papirstørrelse</label>
                        <select id="paperSize" value={paperSize} onChange={e => setPaperSize(e.target.value as PaperSize)} className="w-full bg-white border-gray-300 rounded-md shadow-sm p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500">
                           {(Object.keys(PAPER_SIZES) as Array<keyof typeof PAPER_SIZES>).map(size => (
                                <option key={size} value={size}>{`${size} (${PAPER_SIZES[size].width} x ${PAPER_SIZES[size].height} cm)`}</option>
                            ))}
                            <option value="actual_size">Faktisk størrelse (fra bilde)</option>
                            <option value="manual_size">Manuell størrelse</option>
                        </select>
                    </div>
                </div>

                {paperSize === 'actual_size' && <div className="mt-3 p-3 bg-gray-100 rounded-md">{actualSizeText}</div>}
                
                {paperSize === 'manual_size' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                        <div>
                            <label htmlFor="manualWidth" className="block text-sm font-medium text-gray-600 mb-1">Bredde (cm)</label>
                            <input type="number" id="manualWidth" value={manualWidth} onChange={e => setManualWidth(e.target.value)} placeholder="f.eks. 42.0" className="w-full bg-white border-gray-300 rounded-md shadow-sm p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500" />
                        </div>
                        <div>
                            <label htmlFor="manualHeight" className="block text-sm font-medium text-gray-600 mb-1">Høyde (cm)</label>
                            <input type="number" id="manualHeight" value={manualHeight} onChange={e => setManualHeight(e.target.value)} placeholder="f.eks. 59.4" className="w-full bg-white border-gray-300 rounded-md shadow-sm p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500" />
                        </div>
                    </div>
                )}
                
                <div className="mt-4">
                    <label htmlFor="quality" className="block text-sm font-medium text-gray-600 mb-1">Kvalitet</label>
                    <select id="quality" value={quality} onChange={e => setQuality(e.target.value as Quality)} className="w-full bg-white border-gray-300 rounded-md shadow-sm p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500">
                        <option value="standard">Standard</option>
                        <option value="draft">Draft</option>
                        <option value="kvalitet">Kvalitet</option>
                    </select>
                </div>
            </Card>

            <div className="flex flex-col items-center pt-4">
                 <button 
                    onClick={handleCalculate}
                    disabled={isAnalyzing || settingsLoading}
                    className="w-full max-w-md bg-gray-800 text-white font-semibold py-3 px-6 rounded-lg hover:bg-gray-700 transition-colors duration-200 disabled:bg-gray-400 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-gray-800 focus:ring-opacity-50 flex items-center justify-center space-x-2 shadow-sm"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                    </svg>
                    <span>Beregn kostnad</span>
                </button>
                {settingsLoading && <p className="text-sm text-yellow-600 mt-2">Laster innstillinger...</p>}
            </div>

            {calculationResult && <ResultDisplay result={calculationResult} colorUsage={analysisResult?.colorUsage || null} />}
        </div>
    );
};

// ===============================================================================================
// CONSOLIDATED FROM: components/AdminView.tsx
// ===============================================================================================

const AdminView: FC = () => {
    const { settings, setSettings, isLoading } = useSettings();
    const [localSettings, setLocalSettings] = useState<Settings | null>(null);
    const [showSuccess, setShowSuccess] = useState(false);

    useEffect(() => {
        if (settings) {
            setLocalSettings(JSON.parse(JSON.stringify(settings)));
        }
    }, [settings]);

    const handleInputChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        const [section, key] = name.split('.');
        
        if (!localSettings) return;

        let newSettings = { ...localSettings };

        if (section === 'ink') {
            (newSettings.ink as any)[key] = parseFloat(value);
        } else if (section === 'paper') {
            const [type, prop] = key.split('_');
            const paperType = type as PaperType;
            (newSettings.paper[paperType] as any)[prop] = parseFloat(value);
            
            const rollPrice = newSettings.paper[paperType].rollPrice;
            const rollLength = newSettings.paper[paperType].rollLength;
            if (rollPrice > 0 && rollLength > 0) {
                 newSettings.paper[paperType].pricePerM2 = rollPrice / (rollLength * (ROLL_WIDTH_CM / 100));
            }

        } else {
            (newSettings as any)[section] = parseFloat(value);
        }
        setLocalSettings(newSettings);
    };

    const handleSave = () => {
        if (localSettings) {
            setSettings(localSettings);
            setShowSuccess(true);
            setTimeout(() => setShowSuccess(false), 3000);
        }
    };

    if (isLoading || !localSettings) {
        return <p>Laster innstillinger...</p>;
    }

    return (
        <div className="space-y-6">
            <Card title="Priser for blekk og vedlikehold">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div>
                        <label className="block text-sm font-medium text-gray-600 mb-1">Patronstørrelse</label>
                        <select name="ink.size" value={localSettings.ink.size} onChange={handleInputChange} className="w-full bg-white border-gray-300 rounded-md shadow-sm p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500">
                           <option value="350">350ml</option>
                           <option value="700">700ml</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-600 mb-1">Blekkpris (NOK, eks. MVA)</label>
                        <input type="number" name="ink.price" value={localSettings.ink.price} onChange={handleInputChange} className="w-full bg-white border-gray-300 rounded-md shadow-sm p-2 text-gray-900" />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-600 mb-1">Vedlikeholdstank (NOK, eks. MVA)</label>
                        <input type="number" name="maint" value={localSettings.maint} onChange={handleInputChange} className="w-full bg-white border-gray-300 rounded-md shadow-sm p-2 text-gray-900" />
                    </div>
                </div>
            </Card>

             <Card title="Papirpriser">
                 <div className="space-y-6">
                    {(Object.keys(localSettings.paper) as PaperType[]).map(type => (
                        <div key={type} className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                            <h3 className="font-semibold text-lg text-gray-800 mb-2">{PAPER_TYPE_NAMES[type]}</h3>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-600 mb-1">Rullpris (NOK)</label>
                                    <input type="number" name={`paper.${type}_rollPrice`} value={localSettings.paper[type].rollPrice} onChange={handleInputChange} className="w-full bg-white border-gray-300 rounded-md shadow-sm p-2 text-gray-900" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-600 mb-1">Rullengde (m)</label>
                                    <input type="number" name={`paper.${type}_rollLength`} value={localSettings.paper[type].rollLength} onChange={handleInputChange} className="w-full bg-white border-gray-300 rounded-md shadow-sm p-2 text-gray-900" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-500 mb-1">Pris per m²</label>
                                    <input type="text" value={`${localSettings.paper[type].pricePerM2.toFixed(2)} NOK`} readOnly className="w-full bg-gray-100 border-gray-300 rounded-md p-2 text-gray-500 cursor-not-allowed" />
                                </div>
                            </div>
                        </div>
                    ))}
                 </div>
            </Card>

            <Card title="Forbruksfaktorer">
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-600 mb-1">Blekkforbruk (ml per m²)</label>
                        <input type="number" step="0.1" name="inkUsageFactor" value={localSettings.inkUsageFactor} onChange={handleInputChange} className="w-full bg-white border-gray-300 rounded-md shadow-sm p-2 text-gray-900" />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-600 mb-1">Vedlikeholdsfaktor</label>
                        <input type="number" step="0.01" name="maintUsageFactor" value={localSettings.maintUsageFactor} onChange={handleInputChange} className="w-full bg-white border-gray-300 rounded-md shadow-sm p-2 text-gray-900" />
                    </div>
                </div>
            </Card>
            
            <div className="flex justify-end items-center mt-6">
                {showSuccess && <p className="text-green-600 mr-4 transition-opacity duration-300">Innstillinger lagret!</p>}
                <button onClick={handleSave} className="bg-gray-800 text-white font-semibold py-2 px-6 rounded-lg hover:bg-gray-700 transition-colors shadow-sm">
                    Lagre alle innstillinger
                </button>
            </div>
        </div>
    );
};

// ===============================================================================================
// CONSOLIDATED FROM: App.tsx
// ===============================================================================================

const AdminLogin: FC<{ onLoginSuccess: () => void }> = ({ onLoginSuccess }) => {
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (password === 'admin') {
            onLoginSuccess();
        } else {
            setError('Feil passord.');
            setPassword('');
        }
    };

    return (
        <div className="flex justify-center items-center mt-10">
            <Card title="Admin-innlogging" className="w-full max-w-md">
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label htmlFor="password-input" className="block text-sm font-medium text-gray-600 mb-1">Passord</label>
                        <input
                            id="password-input"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full bg-white border-gray-300 rounded-md shadow-sm p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500"
                        />
                    </div>
                    {error && <p className="text-sm text-red-600">{error}</p>}
                    <button type="submit" className="w-full bg-gray-800 text-white font-semibold py-2 px-4 rounded-lg hover:bg-gray-700 transition-colors shadow-sm">
                        Logg inn
                    </button>
                </form>
            </Card>
        </div>
    );
};


const App: FC = () => {
    const [activeTab, setActiveTab] = useState<Tab>('user');
    const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);

    const handleTabChange = useCallback((tab: Tab) => {
        setActiveTab(tab);
    }, []);

    const handleLoginSuccess = () => {
        setIsAdminAuthenticated(true);
    };

    const renderContent = () => {
        if (activeTab === 'user') {
            return <UserView />;
        }
        if (activeTab === 'admin') {
            if (isAdminAuthenticated) {
                return <AdminView />;
            }
            return <AdminLogin onLoginSuccess={handleLoginSuccess} />;
        }
        return null;
    };

    return (
        <SettingsProvider>
            <div className="header bg-white border-b border-gray-200 py-8 mb-6 sm:mb-12">
                <div className="header-content container mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
                    <h1 className="text-4xl font-normal text-gray-900 tracking-tight">
                        Utskriftskalkulator
                    </h1>
                    <p className="subtitle text-lg text-gray-500 font-light mt-1">Epson SC P-9500</p>
                </div>
            </div>
            
            <div className="container mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 pb-12">
                <Tabs activeTab={activeTab} onTabChange={handleTabChange} />
                <main>
                   {renderContent()}
                </main>
            </div>
        </SettingsProvider>
    );
};

// ===============================================================================================
// RENDER THE APPLICATION
// ===============================================================================================

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
