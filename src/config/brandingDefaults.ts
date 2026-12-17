/**
 * Replaceable portal content (BR-7). BUG-484: the old "neutral" defaults were
 * in fact fabricated site identity / legal text. Empty settings now stay
 * empty; consumers render an explicit "not configured" state via `configured`.
 * Contract: FEATURE_DOSSIER site-presentation + portal_config/01-DATA_MODEL.md §5.4.
 */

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
  /** BUG-484: false when no real site content was configured. */
  configured: boolean;
}

export interface PortalSiteConfig {
  site_name: string;
  site_description: string;
  site_logo_url: string;
  site_favicon_url: string;
  site_tagline: string;
  site_copyright: string;
  footer_groups: { title: string; links: { label: string; url: string }[] }[];
  footer_social: { label: string; url: string; icon: string }[];
  about_title: string;
  about_description: string;
  legal_terms_content: string;
  legal_privacy_content: string;
  legal_cookies_content: string;
  allow_registration: boolean;
  allow_upload: boolean;
  primary_url?: string;
  allowed_urls?: string[];
  configured: boolean;
}

export const DEFAULT_BRANDING: Omit<BrandingConfig, 'year'> = {
  siteName: '',
  siteDescription: '',
  siteLogoUrl: '',
  siteFaviconUrl: '',
  siteTagline: '',
  siteCopyright: '',
  footerGroups: [],
  footerSocial: [],
  aboutTitle: '',
  aboutDescription: '',
  legalTerms: '',
  legalPrivacy: '',
  legalCookies: '',
  configured: false,
};

export const DEFAULT_PORTAL_SITE: PortalSiteConfig = {
  site_name: DEFAULT_BRANDING.siteName,
  site_description: DEFAULT_BRANDING.siteDescription,
  site_logo_url: DEFAULT_BRANDING.siteLogoUrl,
  site_favicon_url: DEFAULT_BRANDING.siteFaviconUrl,
  site_tagline: DEFAULT_BRANDING.siteTagline,
  site_copyright: DEFAULT_BRANDING.siteCopyright,
  footer_groups: DEFAULT_BRANDING.footerGroups,
  footer_social: DEFAULT_BRANDING.footerSocial,
  about_title: DEFAULT_BRANDING.aboutTitle,
  about_description: DEFAULT_BRANDING.aboutDescription,
  legal_terms_content: DEFAULT_BRANDING.legalTerms,
  legal_privacy_content: DEFAULT_BRANDING.legalPrivacy,
  legal_cookies_content: DEFAULT_BRANDING.legalCookies,
  allow_registration: true,
  allow_upload: true,
  configured: false,
};

function text(value: string | undefined | null, fallback: string): string {
  return typeof value === 'string' && value.trim() !== '' ? value : fallback;
}

function list<T>(value: T[] | undefined | null, fallback: T[]): T[] {
  return Array.isArray(value) && value.length > 0 ? value : fallback;
}

/** Normalize a portal `site` payload. BUG-484: no content fallback — keep empty
 * values empty and report whether any real site content was configured. */
export function normalizePortalSite(site?: Partial<PortalSiteConfig> | null): PortalSiteConfig {
  const s = site ?? {};
  const configured = Boolean(
    s.site_name || s.site_description || s.site_logo_url || s.site_favicon_url ||
    s.site_tagline || s.site_copyright || s.about_title || s.about_description ||
    s.legal_terms_content || s.legal_privacy_content || s.legal_cookies_content ||
    (s.footer_groups && s.footer_groups.length > 0) ||
    (s.footer_social && s.footer_social.length > 0),
  );
  return {
    site_name: text(s.site_name, DEFAULT_PORTAL_SITE.site_name),
    site_description: text(s.site_description, DEFAULT_PORTAL_SITE.site_description),
    site_logo_url: s.site_logo_url ?? DEFAULT_PORTAL_SITE.site_logo_url,
    site_favicon_url: s.site_favicon_url ?? DEFAULT_PORTAL_SITE.site_favicon_url,
    site_tagline: text(s.site_tagline, DEFAULT_PORTAL_SITE.site_tagline),
    site_copyright: text(s.site_copyright, DEFAULT_PORTAL_SITE.site_copyright),
    footer_groups: list(s.footer_groups, DEFAULT_PORTAL_SITE.footer_groups),
    footer_social: list(s.footer_social, DEFAULT_PORTAL_SITE.footer_social),
    about_title: text(s.about_title, DEFAULT_PORTAL_SITE.about_title),
    about_description: text(s.about_description, DEFAULT_PORTAL_SITE.about_description),
    legal_terms_content: text(s.legal_terms_content, DEFAULT_PORTAL_SITE.legal_terms_content),
    legal_privacy_content: text(s.legal_privacy_content, DEFAULT_PORTAL_SITE.legal_privacy_content),
    legal_cookies_content: text(s.legal_cookies_content, DEFAULT_PORTAL_SITE.legal_cookies_content),
    allow_registration: s.allow_registration ?? DEFAULT_PORTAL_SITE.allow_registration,
    allow_upload: s.allow_upload ?? DEFAULT_PORTAL_SITE.allow_upload,
    primary_url: s.primary_url,
    allowed_urls: s.allowed_urls,
    configured,
  };
}
