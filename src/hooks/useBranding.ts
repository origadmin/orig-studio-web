import {useEffect, useMemo} from 'react';
import {useModuleConfig} from '@/hooks/useModuleConfig';

export interface BrandingConfig {
    siteName: string;
    siteDescription: string;
    siteLogoUrl: string;
    siteFaviconUrl: string;
    siteTagline: string;
    siteCopyright: string;
    footerGroups: { title: string; links: { label: string; url: string }[] }[];
    footerSocial: { label: string; url: string; icon: string }[];
    aboutTitle: string;
    aboutDescription: string;
    legalTerms: string;
    legalPrivacy: string;
    legalCookies: string;
    year: number;
}

export function useBranding(): BrandingConfig {
    const {data} = useModuleConfig();
    const site = data?.site;

    const branding = useMemo<BrandingConfig>(() => ({
        siteName: site?.site_name ?? '',
        siteDescription: site?.site_description ?? '',
        siteLogoUrl: site?.site_logo_url ?? '',
        siteFaviconUrl: site?.site_favicon_url ?? '',
        siteTagline: site?.site_tagline ?? '',
        siteCopyright: site?.site_copyright ?? '',
        footerGroups: site?.footer_groups ?? [],
        footerSocial: site?.footer_social ?? [],
        aboutTitle: site?.about_title ?? '',
        aboutDescription: site?.about_description ?? '',
        legalTerms: site?.legal_terms_content ?? '',
        legalPrivacy: site?.legal_privacy_content ?? '',
        legalCookies: site?.legal_cookies_content ?? '',
        year: new Date().getFullYear(),
    }), [site]);

    useEffect(() => {
        if (branding.siteName) {
            document.title = branding.siteName;
        }
        if (branding.siteFaviconUrl) {
            let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
            if (!link) {
                link = document.createElement('link');
                link.rel = 'icon';
                document.head.appendChild(link);
            }
            link.href = branding.siteFaviconUrl;
        }
    }, [branding.siteName, branding.siteFaviconUrl]);

    return branding;
}
