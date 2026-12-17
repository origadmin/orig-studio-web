import React from 'react';
import {FileText} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {useBranding} from '@/hooks/useBranding';

export type LegalKind = 'terms' | 'privacy' | 'cookies';

const TITLES: Record<LegalKind, string> = {
    terms: 'Terms of Service',
    privacy: 'Privacy Policy',
    cookies: 'Cookie Policy',
};

export default function LegalPage({kind}: { kind: LegalKind }) {
    const b = useBranding();
    const {t} = useTranslation();
    const content =
        kind === 'terms' ? b.legalTerms :
        kind === 'privacy' ? b.legalPrivacy : b.legalCookies;

    return (
        <div className="space-y-8">
            <div className="flex items-center gap-3">
                <FileText size={24} className="text-primary"/>
                <h1 className="text-2xl font-bold text-foreground">{TITLES[kind]}</h1>
            </div>
            <div className="bg-card rounded-lg border border-border p-8">
                {content ? (
                    <div className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed whitespace-pre-wrap" data-testid="legal-content">{content}</div>
                ) : (
                    <div className="text-sm text-muted-foreground" data-testid="legal-not-configured">
                        {t('common.notConfigured', '尚未配置内容')}
                    </div>
                )}
            </div>
        </div>
    );
}
