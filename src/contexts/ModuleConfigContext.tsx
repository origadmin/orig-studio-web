import React, {createContext, useContext, useMemo} from 'react';
import {useModuleConfig, type ModulePortalConfig} from '@/hooks/useModuleConfig';
import {DEFAULT_PORTAL_SITE} from '@/config/brandingDefaults';

const DEFAULT_CONFIG: ModulePortalConfig = {
    modules: {articles: false, videos: true, music: false},
    layout: 'video',
    site: DEFAULT_PORTAL_SITE,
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
