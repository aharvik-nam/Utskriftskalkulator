import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Settings } from '../types';

const ROLL_WIDTH_M = 111.8 / 100;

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

// FIX: The SettingsProvider component was defined in a .ts file but contained JSX,
// which caused parsing errors. It has been updated to use React.createElement
// instead of JSX syntax, and its return type is now React.ReactElement. This
// makes it a valid TypeScript component without needing a .tsx file extension.
export const SettingsProvider = ({ children }: { children: ReactNode }): React.ReactElement => {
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

    return React.createElement(
        SettingsContext.Provider,
        { value: { settings, setSettings, isLoading } },
        children
    );
};

export const useSettings = (): SettingsContextType => {
    const context = useContext(SettingsContext);
    if (context === undefined) {
        throw new Error('useSettings must be used within a SettingsProvider');
    }
    return context;
};
