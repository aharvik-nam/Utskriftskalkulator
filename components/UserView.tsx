
import React, { useState, useCallback, useMemo } from 'react';
import Card from './common/Card';
import DropArea from './user/DropArea';
import ResultDisplay from './user/ResultDisplay';
import { useSettings } from '../hooks/useSettings';
import { analyzeFile } from '../services/imageAnalyzer';
import { calculateCost } from '../services/costCalculator';
import { PAPER_SIZES, PAPER_TYPE_NAMES, DPI } from '../constants';
import type { PaperType, PaperSize, Quality, ColorUsage, ImageMetadata, CalculationResult } from '../types';

const UserView: React.FC = () => {
    const { settings, isLoading: settingsLoading } = useSettings();
    
    // UI State
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Form State
    const [paperType, setPaperType] = useState<PaperType>('premium_luster');
    const [paperSize, setPaperSize] = useState<PaperSize>('A4');
    const [quality, setQuality] = useState<Quality>('standard');
    const [manualWidth, setManualWidth] = useState<string>('');
    const [manualHeight, setManualHeight] = useState<string>('');
    
    // Analysis & Calculation State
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
        if (!analysisResult?.metadata) return <p className="text-sm text-yellow-400">Upload an image to determine its actual size.</p>;
        
        const widthCm = (analysisResult.metadata.dimensions.width / DPI) * 2.54;
        const heightCm = (analysisResult.metadata.dimensions.height / DPI) * 2.54;
        return <p className="text-sm text-green-400">{`Calculated size: ${widthCm.toFixed(1)} x ${heightCm.toFixed(1)} cm (at ${DPI} DPI)`}</p>;
    }, [paperSize, analysisResult]);
    

    return (
        <div className="space-y-6">
            <Card title="1. Upload Image">
                <DropArea onFileAnalyzed={handleFileAnalyzed} isAnalyzing={isAnalyzing} analysisResult={analysisResult} />
                {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
            </Card>

            <Card title="2. Configure Print Settings">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="paperType" className="block text-sm font-medium text-gray-300 mb-1">Paper Type</label>
                        <select id="paperType" value={paperType} onChange={e => setPaperType(e.target.value as PaperType)} className="w-full bg-gray-700 border-gray-600 rounded-md p-2 text-white focus:ring-blue-500 focus:border-blue-500">
                            {Object.entries(PAPER_TYPE_NAMES).map(([key, name]) => (
                                <option key={key} value={key}>{name}</option>
                            ))}
                        </select>
                    </div>
                     <div>
                        <label htmlFor="paperSize" className="block text-sm font-medium text-gray-300 mb-1">Paper Size</label>
                        <select id="paperSize" value={paperSize} onChange={e => setPaperSize(e.target.value as PaperSize)} className="w-full bg-gray-700 border-gray-600 rounded-md p-2 text-white focus:ring-blue-500 focus:border-blue-500">
                           {Object.keys(PAPER_SIZES).map(size => (
                                <option key={size} value={size}>{`${size} (${PAPER_SIZES[size as keyof typeof PAPER_SIZES].width} x ${PAPER_SIZES[size as keyof typeof PAPER_SIZES].height} cm)`}</option>
                            ))}
                            <option value="actual_size">Actual Size (from image)</option>
                            <option value="manual_size">Manual Size</option>
                        </select>
                    </div>
                </div>

                {paperSize === 'actual_size' && <div className="mt-3 p-3 bg-gray-700/50 rounded-md">{actualSizeText}</div>}
                
                {paperSize === 'manual_size' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                        <div>
                            <label htmlFor="manualWidth" className="block text-sm font-medium text-gray-300 mb-1">Width (cm)</label>
                            <input type="number" id="manualWidth" value={manualWidth} onChange={e => setManualWidth(e.target.value)} placeholder="e.g., 42.0" className="w-full bg-gray-700 border-gray-600 rounded-md p-2 text-white focus:ring-blue-500 focus:border-blue-500" />
                        </div>
                        <div>
                            <label htmlFor="manualHeight" className="block text-sm font-medium text-gray-300 mb-1">Height (cm)</label>
                            <input type="number" id="manualHeight" value={manualHeight} onChange={e => setManualHeight(e.target.value)} placeholder="e.g., 59.4" className="w-full bg-gray-700 border-gray-600 rounded-md p-2 text-white focus:ring-blue-500 focus:border-blue-500" />
                        </div>
                    </div>
                )}
                
                <div className="mt-4">
                    <label htmlFor="quality" className="block text-sm font-medium text-gray-300 mb-1">Quality</label>
                    <select id="quality" value={quality} onChange={e => setQuality(e.target.value as Quality)} className="w-full bg-gray-700 border-gray-600 rounded-md p-2 text-white focus:ring-blue-500 focus:border-blue-500">
                        <option value="standard">Standard</option>
                        <option value="draft">Draft</option>
                        <option value="kvalitet">Quality</option>
                    </select>
                </div>
            </Card>

            <div className="flex flex-col items-center">
                 <button 
                    onClick={handleCalculate}
                    disabled={isAnalyzing || settingsLoading}
                    className="w-full max-w-md bg-blue-600 text-white font-bold py-3 px-6 rounded-lg hover:bg-blue-700 transition-colors duration-200 disabled:bg-gray-500 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-50 flex items-center justify-center space-x-2"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                    </svg>
                    <span>Calculate Cost</span>
                </button>
                {settingsLoading && <p className="text-sm text-yellow-400 mt-2">Loading settings...</p>}
            </div>

            {calculationResult && <ResultDisplay result={calculationResult} colorUsage={analysisResult?.colorUsage || null} />}
        </div>
    );
};

export default UserView;
