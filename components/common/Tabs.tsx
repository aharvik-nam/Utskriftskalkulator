
import React from 'react';

type Tab = 'user' | 'admin';

interface TabsProps {
    activeTab: Tab;
    onTabChange: (tab: Tab) => void;
}

const Tabs: React.FC<TabsProps> = ({ activeTab, onTabChange }) => {
    const getTabClass = (tab: Tab) => {
        const baseClass = "px-6 py-3 font-semibold rounded-t-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-50 transition-colors duration-200";
        if (tab === activeTab) {
            return `${baseClass} bg-gray-800 text-blue-400 border-b-2 border-blue-400`;
        }
        return `${baseClass} bg-gray-700 text-gray-300 hover:bg-gray-600`;
    };

    return (
        <div className="flex border-b border-gray-700 mb-6">
            <button className={getTabClass('user')} onClick={() => onTabChange('user')}>
                Calculator
            </button>
            <button className={getTabClass('admin')} onClick={() => onTabChange('admin')}>
                Admin
            </button>
        </div>
    );
};

export default Tabs;
