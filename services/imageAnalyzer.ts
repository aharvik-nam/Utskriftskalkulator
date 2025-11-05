
import { ColorUsage, ImageMetadata } from '../types';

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
    const sampleRate = 20; // Analyze every 20th pixel to speed up

    for (let i = 0; i < pixels.length; i += 4 * sampleRate) {
        const a = pixels[i + 3];
        if (a < 128) continue; // Skip transparent pixels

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

    if (pixelCount === 0) return { cyan: 0.25, magenta: 0.25, yellow: 0.25, black: 0.25 }; // Default for empty images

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

                // For TIFF, we can use the full data as it's already decoded.
                // But sampling is still good for performance.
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
                 // Fallback for complex PDFs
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


export const analyzeFile = (file: File): Promise<{ colorUsage: ColorUsage; metadata: ImageMetadata }> => {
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
