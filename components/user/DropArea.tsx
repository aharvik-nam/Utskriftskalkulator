
import React, { useState, useCallback, useRef } from 'react';
import { ImageMetadata } from '../../types';

interface DropAreaProps {
    onFileAnalyzed: (file: File) => void;
    isAnalyzing: boolean;
    analysisResult: { metadata: ImageMetadata | null } | null;
}

const DropArea: React.FC<DropAreaProps> = ({ onFileAnalyzed, isAnalyzing, analysisResult }) => {
    const [isDragOver, setIsDragOver] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleDrag = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
    }, []);

    const handleDragIn = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
            setIsDragOver(true);
        }
    }, []);

    const handleDragOut = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
    }, []);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            onFileAnalyzed(e.dataTransfer.files[0]);
            e.dataTransfer.clearData();
        }
    }, [onFileAnalyzed]);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            onFileAnalyzed(e.target.files[0]);
        }
    };

    const handleClick = () => {
        fileInputRef.current?.click();
    };

    const baseClasses = "border-2 border-dashed rounded-xl p-8 text-center transition-all duration-300 cursor-pointer";
    const idleClasses = "border-gray-600 bg-gray-800 hover:border-blue-500 hover:bg-gray-700";
    const dragOverClasses = "border-blue-500 bg-blue-900/50 scale-105 shadow-lg";

    const getClasses = () => {
        if (isDragOver) return `${baseClasses} ${dragOverClasses}`;
        if (analysisResult?.metadata || isAnalyzing) return `${baseClasses} border-green-500 bg-green-900/30`;
        return `${baseClasses} ${idleClasses}`;
    }

    const renderContent = () => {
        if (isAnalyzing) {
            return (
                <div className="flex flex-col items-center justify-center text-yellow-400">
                    <svg className="animate-spin h-10 w-10 mb-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <p className="font-semibold">Analyzing File...</p>
                </div>
            );
        }
        if (analysisResult?.metadata) {
            return (
                <div className="text-green-400">
                    <p className="text-2xl mb-2">✅</p>
                    <p className="font-semibold text-lg">File Analyzed</p>
                    <p className="text-sm text-gray-300 truncate">{analysisResult.metadata.fileName}</p>
                    <button onClick={handleClick} className="mt-4 text-sm text-blue-400 hover:underline">Upload another file</button>
                </div>
            );
        }
        return (
            <div onClick={handleClick}>
                 <p className="text-2xl mb-2">📁</p>
                <p className="font-semibold text-lg text-gray-300">Drag & drop a file here</p>
                <p className="text-gray-500">JPG, TIFF, PDF</p>
                <p className="my-2 text-gray-500">or</p>
                <span className="text-blue-400 font-semibold hover:underline">Browse files</span>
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

export default DropArea;
