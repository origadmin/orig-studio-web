import {useQuery} from '@tanstack/react-query';
import {portalApi, type ModulePortalConfig} from '@/lib/api/portal';
import {DEFAULT_PORTAL_SITE, normalizePortalSite} from '@/config/brandingDefaults';

const FALLBACK_CONFIG: ModulePortalConfig = {
    modules: {articles: true, videos: true, music: false},
    layout: 'video',
    site: DEFAULT_PORTAL_SITE,
};

export function useModuleConfig() {
    return useQuery({
        queryKey: ['portal-config'],
        queryFn: async (): Promise<ModulePortalConfig> => {
            const res = await portalApi.getModuleConfig();
            return {
                modules: res?.modules ?? FALLBACK_CONFIG.modules,
                layout: res?.layout ?? FALLBACK_CONFIG.layout,
                site: normalizePortalSite(res?.site),
            } satisfies ModulePortalConfig;
        },
        staleTime: 5 * 60_000,
        gcTime: 30 * 60_000,
        retry: 1,
        refetchOnWindowFocus: false,
        placeholderData: FALLBACK_CONFIG,
    });
}

export type {ModulePortalConfig};
