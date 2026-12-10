import React from 'react';
import {Info} from 'lucide-react';
import {useBranding} from '@/hooks/useBranding';

const AboutPage = () => {
    const b = useBranding();
    return (
        <div className="space-y-8">
            <div className="flex items-center gap-3">
                <Info size={24} className="text-primary"/>
                <h1 className="text-2xl font-bold text-foreground">{b.aboutTitle || b.siteName}</h1>
            </div>
            <div className="bg-card rounded-lg border border-border p-8">
                {b.aboutDescription ? (
                    <p className="text-gray-600 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">{b.aboutDescription}</p>
                ) : (
                    <p className="text-muted-foreground">No about content configured.</p>
                )}
            </div>
        </div>
    );
};

export default AboutPage;
