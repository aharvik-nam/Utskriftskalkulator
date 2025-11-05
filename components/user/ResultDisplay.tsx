
import React, { useState } from 'react';
import { CalculationResult, ColorUsage } from '../../types';
import { generatePdfReport } from '../../services/pdfGenerator';
import LayoutVisualizer from './LayoutVisualizer';

interface ResultDisplayProps {
    result: CalculationResult | { error: string };
    colorUsage: ColorUsage | null;
}

const AccordionItem: React.FC<{ title: string, subtitle: string, children: React.ReactNode }> = ({ title, subtitle, children }) => {
    const [isOpen, setIsOpen] = useState(false);
    return (
        <div className="border-b border-gray-700">
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="w-full flex justify-between items-center text-left py-4 px-2 hover:bg-gray-700/50 rounded-md"
            >
                <div>
                    <h4 className="font-semibold text-gray-200">{title}</h4>
                    <span className="text-sm text-blue-400">{subtitle}</span>
                </div>
                <span className={`transform transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}>▼</span>
            </button>
            {isOpen && <div className="p-4 bg-gray-900/50 rounded-b-md">{children}</div>}
        </div>
    );
};

const ColorBar: React.FC<{ label: string; value: number; color: string }> = ({ label, value, color }) => (
    <div>
        <div className="flex justify-between mb-1 text-sm">
            <span className="font-medium text-gray-300">{label}</span>
            <span className="font-semibold text-white">{value.toFixed(1)}%</span>
        </div>
        <div className="w-full bg-gray-600 rounded-full h-2.5">
            <div className={color} style={{ width: `${value}%`, height: '100%', borderRadius: 'inherit' }}></div>
        </div>
    </div>
);


const ResultDisplay: React.FC<ResultDisplayProps> = ({ result, colorUsage }) => {
    if ('error' in result) {
        return (
            <div className="mt-8 p-6 bg-red-900/30 border border-red-500 text-red-300 rounded-lg">
                <h3 className="font-bold text-lg mb-2">Calculation Error</h3>
                <p>{result.error}</p>
            </div>
        );
    }

    const handleGeneratePdf = () => {
        generatePdfReport(result, colorUsage);
    };

    return (
        <div className="mt-8 space-y-4">
            <div className="bg-gray-800 p-6 rounded-lg shadow-lg border border-gray-700 text-center">
                <p className="text-gray-400 text-sm uppercase tracking-wider">Total Cost (ex. VAT)</p>
                <p className="text-4xl font-bold text-green-400 my-2">{result.totalCost.toFixed(2)} NOK</p>
            </div>

            <AccordionItem title="Cost Breakdown" subtitle="Detailed view of all expenses">
                <div className="space-y-3 text-gray-300">
                    <h5 className="font-bold text-lg text-white mt-2">Image Area Cost: {result.imageTotalCost.toFixed(2)} NOK</h5>
                    <ul className="list-disc list-inside pl-4 space-y-1 text-sm">
                        <li>Paper: {result.imagePaperCost.toFixed(2)} NOK</li>
                        <li>Ink: {result.imageInkCost.toFixed(2)} NOK ({result.inkVolumeMl.toFixed(2)} ml)</li>
                        <li>Maintenance: {result.imageMaintCost.toFixed(2)} NOK</li>
                    </ul>
                     <h5 className="font-bold text-lg text-white mt-4">Waste Area Cost: {result.whiteBorderTotalCost.toFixed(2)} NOK</h5>
                    <ul className="list-disc list-inside pl-4 space-y-1 text-sm">
                        <li>Paper: {result.whiteBorderPaperCost.toFixed(2)} NOK</li>
                        <li>Maintenance: {result.whiteBorderMaintCost.toFixed(2)} NOK</li>
                    </ul>
                </div>
            </AccordionItem>
            
            <AccordionItem title="Visual Layout" subtitle="How the print fits on the roll">
                <LayoutVisualizer printWidth={result.printWidth} printLength={result.printLength} />
            </AccordionItem>

            {colorUsage && (
                <AccordionItem title="Color Analysis" subtitle="Estimated ink saturation levels">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                       <ColorBar label="Cyan" value={colorUsage.cyan * 100} color="bg-cyan-400" />
                       <ColorBar label="Magenta" value={colorUsage.magenta * 100} color="bg-pink-500" />
                       <ColorBar label="Yellow" value={colorUsage.yellow * 100} color="bg-yellow-300" />
                       <ColorBar label="Black" value={colorUsage.black * 100} color="bg-gray-400" />
                    </div>
                </AccordionItem>
            )}

            <button
                onClick={handleGeneratePdf}
                className="w-full bg-green-600 text-white font-bold py-3 px-4 rounded-lg hover:bg-green-700 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-opacity-50 flex items-center justify-center space-x-2"
            >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M6 2a2 2 0 00-2 2v12a2 2 0 002 2h8a2 2 0 002-2V7.414A2 2 0 0015.414 6L12 2.586A2 2 0 0010.586 2H6zm5 6a1 1 0 10-2 0v3.586l-1.293-1.293a1 1 0 10-1.414 1.414l3 3a1 1 0 001.414 0l3-3a1 1 0 00-1.414-1.414L11 11.586V8z" clipRule="evenodd" />
                </svg>
                <span>Generate PDF Report</span>
            </button>
        </div>
    );
};

export default ResultDisplay;
