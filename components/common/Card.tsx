
import React from 'react';

interface CardProps {
    title: string;
    children: React.ReactNode;
    className?: string;
}

const Card: React.FC<CardProps> = ({ title, children, className = '' }) => {
    return (
        <div className={`bg-gray-800 p-6 rounded-lg shadow-lg border border-gray-700 ${className}`}>
            <h2 className="text-xl font-bold text-white mb-4 border-b border-gray-600 pb-2">{title}</h2>
            <div>{children}</div>
        </div>
    );
};

export default Card;
