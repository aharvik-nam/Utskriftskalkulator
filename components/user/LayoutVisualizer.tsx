
import React, { useRef, useEffect } from 'react';
import { ROLL_WIDTH_CM } from '../../constants';

interface LayoutVisualizerProps {
    printWidth: number;
    printLength: number;
}

const LayoutVisualizer: React.FC<LayoutVisualizerProps> = ({ printWidth, printLength }) => {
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
        const availableHeight = canvasHeight - 2 * margin;
        
        // Use a fixed scale for consistency, based on roll width
        const scale = availableWidth / ROLL_WIDTH_CM;
        
        const rollWidthPx = ROLL_WIDTH_CM * scale;
        const printWidthPx = printWidth * scale;
        const printLengthPx = printLength * scale;

        // Center the drawing
        const offsetX = (canvasWidth - rollWidthPx) / 2;
        const offsetY = (canvasHeight - printLengthPx) / 2;

        // Draw Roll/Waste Area
        ctx.fillStyle = '#4A5568'; // gray-600
        ctx.fillRect(offsetX, offsetY, rollWidthPx, printLengthPx);
        
        // Draw Print Area
        ctx.fillStyle = '#3B82F6'; // blue-500
        ctx.fillRect(offsetX, offsetY, printWidthPx, printLengthPx);

        // Draw labels
        ctx.fillStyle = '#E2E8F0'; // gray-200
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';

        // Roll width label
        ctx.fillText(`${ROLL_WIDTH_CM.toFixed(1)} cm`, canvasWidth / 2, offsetY - 5);
        
        // Print area label
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(`${printWidth.toFixed(1)} x ${printLength.toFixed(1)} cm`, offsetX + printWidthPx / 2, offsetY + printLengthPx / 2);
        
    }, [printWidth, printLength]);


    return (
        <div className="w-full bg-gray-900 rounded-lg p-4">
            <canvas ref={canvasRef} className="w-full h-48" />
             <div className="flex items-center justify-center space-x-4 mt-2 text-xs text-gray-400">
                <div className="flex items-center space-x-1">
                    <div className="w-3 h-3 rounded-sm bg-blue-500"></div>
                    <span>Image Area</span>
                </div>
                <div className="flex items-center space-x-1">
                    <div className="w-3 h-3 rounded-sm bg-gray-600"></div>
                    <span>Waste Paper</span>
                </div>
            </div>
        </div>
    );
};

export default LayoutVisualizer;
