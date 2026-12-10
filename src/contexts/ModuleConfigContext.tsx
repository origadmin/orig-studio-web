import React, {createContext, useContext, useMemo} from 'react';
import {useModuleConfig, type ModulePortalConfig} from '@/hooks/useModuleConfig';

const DEFAULT_CONFIG: ModulePortalConfig = {
    modules: {articles: false, videos: true, music: false},
    layout: 'video',
    site: {
        site_name: '',
        site_description: '',
        site_logo_url: '',
        site_favicon_url: '',
        site_tagline: '',
        site_copyright: '',
        footer_groups: [],
        footer_social: [],
        about_title: '',
        about_description: '',
        legal_terms_content: '',
        legal_privacy_content: '',
        legal_cookies_content: '',
        allow_registration: true,
        allow_upload: true,
    },
};

const ModuleConfigContext = createContext<ModulePortalConfig>(DEFAULT_CONFIG);

export function ModuleConfigProvider({children}: { children: React.ReactNode }) {
    const {data} = useModuleConfig();
    const value = useMemo(() => data ?? DEFAULT_CONFIG, [data]);
    return (
        <ModuleConfigContext.Provider value={value}>
            {children}
        </ModuleConfigContext.Provider>
    );
}

export function useModuleState(): ModulePortalConfig {
    const ctx = useContext(ModuleConfigContext);
    return useMemo(() => ({
        modules: ctx?.modules ?? DEFAULT_CONFIG.modules,
        layout: ctx?.layout ?? DEFAULT_CONFIG.layout,
        site: ctx?.site ?? DEFAULT_CONFIG.site,
    }), [ctx?.modules, ctx?.layout, ctx?.site]);
}
