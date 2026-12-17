/*
 * Replaceable About page. Structure is fixed by BR-7 (docs/modules/content/
 * portal_config/01-DATA_MODEL.md); text is supplied by portal `site` settings
 * with built-in neutral defaults.
 */
import React from 'react';
import {Code, Layers, Users} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {useBranding} from '@/hooks/useBranding';

const AboutPage = () => {
    const b = useBranding();
    const {t} = useTranslation();

    const highlights = [
        {icon: <Code size={28} className="mx-auto text-emerald-500 mb-2"/>, title: t('about.modernStack'), desc: t('about.goReact')},
        {icon: <Layers size={28} className="mx-auto text-info mb-2"/>, title: t('about.features'), desc: t('about.feature1')},
        {icon: <Users size={28} className="mx-auto text-primary mb-2"/>, title: t('about.communityDriven'), desc: t('about.welcomeContrib')},
    ];

    const features = [1, 2, 3, 4, 5, 6].map((n) => t(`about.feature${n}`));

    return (
        <div className="space-y-8">
            <div className="flex items-center gap-3">
                <Layers size={24} className="text-primary"/>
                <h1 className="text-2xl font-bold text-foreground" data-testid="about-title">
                    {b.aboutTitle || b.siteName || t('common.notConfigured', '尚未配置内容')}
                </h1>
            </div>

            <div className="bg-card rounded-lg border border-border p-8 space-y-6">
                <div>
                    <h2 className="text-xl font-bold text-foreground mb-3">{t('about.whatIs', {siteName: b.siteName})}</h2>
                    <p className="text-gray-600 dark:text-gray-300 leading-relaxed whitespace-pre-wrap" data-testid="about-description">
                        {b.aboutDescription || t('common.notConfigured', '尚未配置内容')}
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {highlights.map((h, i) => (
                        <div key={i} className="text-center p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                            {h.icon}
                            <p className="text-sm font-medium text-foreground">{h.title}</p>
                            <p className="text-xs text-gray-500 mt-1">{h.desc}</p>
                        </div>
                    ))}
                </div>

                <div>
                    <h2 className="text-lg font-semibold text-foreground mb-3">{t('about.features')}</h2>
                    <ul className="space-y-2 text-sm text-gray-600 dark:text-gray-300">
                        {features.map((f, i) => (
                            <li key={i} className="flex items-start gap-2">
                                <span className="text-emerald-500 mt-1">✓</span>
                                {f}
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="text-center pt-4 border-t border-border">
                    <p className="text-sm text-muted-foreground">
                        © {b.year} {b.siteName}
                    </p>
                </div>
            </div>
        </div>
    );
};

export default AboutPage;
