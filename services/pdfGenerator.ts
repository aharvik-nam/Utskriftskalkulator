import { CalculationResult, ColorUsage } from '../types';
import { PAPER_TYPE_NAMES, QUALITY_NAMES, ROLL_WIDTH_CM } from '../constants';

declare const jspdf: any;

export const generatePdfReport = (result: CalculationResult, colorUsage: ColorUsage | null) => {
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
        
        doc.setFillColor(220, 220, 220); // Gray for waste
        doc.rect(margin, yPos, rollWidthMm, printLengthMm, 'F');
        doc.setFillColor(52, 152, 219); // Blue for print
        doc.rect(margin, yPos, printWidthMm, printLengthMm, 'F');
        doc.setDrawColor(231, 76, 60); // Red border for print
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
        doc.setTextColor(34, 197, 94); // Tailwind's green-500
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
            headStyles: { fillColor: [41, 128, 185], fontStyle: 'bold' },
            footStyles: { fillColor: [80, 80, 80], textColor: 255, fontStyle: 'bold' },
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

        // Combine the data for a side-by-side table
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
                { content: 'Print Details', colSpan: 2 },
                { content: 'Color Analysis', colSpan: 2 }
            ]],
            body: combinedBody,
            theme: 'grid',
            headStyles: {
                fillColor: [41, 128, 185],
                textColor: 255,
                fontStyle: 'bold',
                halign: 'center'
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
