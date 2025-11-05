
import React, { useState, useCallback } from 'react';
import UserView from './components/UserView';
import AdminView from './components/AdminView';
import { SettingsProvider } from './hooks/useSettings';
import Tabs from './components/common/Tabs';

type Tab = 'user' | 'admin';

const App: React.FC = () => {
    const [activeTab, setActiveTab] = useState<Tab>('user');
    const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);

    const handleTabChange = useCallback((tab: Tab) => {
        if (tab === 'admin' && !isAdminAuthenticated) {
            const password = prompt('Enter admin password:');
            if (password === 'admin') {
                setIsAdminAuthenticated(true);
                setActiveTab('admin');
            } else {
                alert('Incorrect password.');
            }
        } else {
            setActiveTab(tab);
        }
    }, [isAdminAuthenticated]);

    return (
        <SettingsProvider>
            <div className="min-h-screen bg-gray-900 text-gray-200 font-sans p-4 sm:p-6 lg:p-8">
                <div className="container mx-auto max-w-5xl">
                    <header className="text-center mb-8">
                        <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
                            Print Cost Calculator
                        </h1>
                        <p className="text-gray-400 mt-2">Epson SC P-9500</p>
                    </header>
                    
                    <Tabs activeTab={activeTab} onTabChange={handleTabChange} />

                    <main>
                        {activeTab === 'user' && <UserView />}
                        {activeTab === 'admin' && isAdminAuthenticated && <AdminView />}
                    </main>
                </div>
            </div>
        </SettingsProvider>
    );
};

export default App;
