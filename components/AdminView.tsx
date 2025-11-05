
import React, { useState, useEffect } from 'react';
import Card from './common/Card';
import { useSettings } from '../hooks/useSettings';
import { Settings, PaperType } from '../types';
import { ROLL_WIDTH_CM, PAPER_TYPE_NAMES } from '../constants';

const AdminView: React.FC = () => {
    const { settings, setSettings, isLoading } = useSettings();
    const [localSettings, setLocalSettings] = useState<Settings | null>(null);
    const [showSuccess, setShowSuccess] = useState(false);

    useEffect(() => {
        if (settings) {
            setLocalSettings(JSON.parse(JSON.stringify(settings)));
        }
    }, [settings]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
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
        return <p>Loading settings...</p>;
    }

    return (
        <div className="space-y-6">
            <Card title="Ink & Maintenance Pricing">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">Cartridge Size</label>
                        <select name="ink.size" value={localSettings.ink.size} onChange={handleInputChange} className="w-full bg-gray-700 border-gray-600 rounded-md p-2 text-white focus:ring-blue-500 focus:border-blue-500">
                           <option value="350">350ml</option>
                           <option value="700">700ml</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">Ink Price (NOK, ex. VAT)</label>
                        <input type="number" name="ink.price" value={localSettings.ink.price} onChange={handleInputChange} className="w-full bg-gray-700 border-gray-600 rounded-md p-2 text-white" />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">Maintenance Tank (NOK, ex. VAT)</label>
                        <input type="number" name="maint" value={localSettings.maint} onChange={handleInputChange} className="w-full bg-gray-700 border-gray-600 rounded-md p-2 text-white" />
                    </div>
                </div>
            </Card>

             <Card title="Paper Pricing">
                 <div className="space-y-6">
                    {(Object.keys(localSettings.paper) as PaperType[]).map(type => (
                        <div key={type} className="p-4 bg-gray-700/50 rounded-lg">
                            <h3 className="font-semibold text-lg text-white mb-2">{PAPER_TYPE_NAMES[type]}</h3>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-300 mb-1">Roll Price (NOK)</label>
                                    <input type="number" name={`paper.${type}_rollPrice`} value={localSettings.paper[type].rollPrice} onChange={handleInputChange} className="w-full bg-gray-900/50 border-gray-600 rounded-md p-2 text-white" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-300 mb-1">Roll Length (m)</label>
                                    <input type="number" name={`paper.${type}_rollLength`} value={localSettings.paper[type].rollLength} onChange={handleInputChange} className="w-full bg-gray-900/50 border-gray-600 rounded-md p-2 text-white" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-400 mb-1">Price per m²</label>
                                    <input type="text" value={`${localSettings.paper[type].pricePerM2.toFixed(2)} NOK`} readOnly className="w-full bg-gray-800 border-gray-700 rounded-md p-2 text-gray-400 cursor-not-allowed" />
                                </div>
                            </div>
                        </div>
                    ))}
                 </div>
            </Card>

            <Card title="Usage Factors">
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">Ink Usage (ml per m²)</label>
                        <input type="number" step="0.1" name="inkUsageFactor" value={localSettings.inkUsageFactor} onChange={handleInputChange} className="w-full bg-gray-700 border-gray-600 rounded-md p-2 text-white" />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">Maintenance Factor</label>
                        <input type="number" step="0.01" name="maintUsageFactor" value={localSettings.maintUsageFactor} onChange={handleInputChange} className="w-full bg-gray-700 border-gray-600 rounded-md p-2 text-white" />
                    </div>
                </div>
            </Card>
            
            <div className="flex justify-end items-center mt-6">
                {showSuccess && <p className="text-green-400 mr-4 transition-opacity duration-300">Settings saved successfully!</p>}
                <button onClick={handleSave} className="bg-blue-600 text-white font-bold py-2 px-6 rounded-lg hover:bg-blue-700 transition-colors">
                    Save All Settings
                </button>
            </div>
        </div>
    );
};

export default AdminView;
