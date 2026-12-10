/**
 * Single source of truth for replaceable portal content.
 * Contract: docs/modules/content/portal_config/01-DATA_MODEL.md §5.4 (BR-7).
 *
 * Defaults are complete and intentionally neutral: no upstream branding
 * literals. Empty settings values mean "not configured" and fall back here,
 * never to an empty string or an empty array.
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
}

export const DEFAULT_BRANDING: Omit<BrandingConfig, 'year'> = {
  siteName: 'Media Portal',
  siteDescription: 'A modern media content platform',
  siteLogoUrl: '',
  siteFaviconUrl: '',
  siteTagline: 'Manage, organize and share your media content.',
  siteCopyright: 'Media Portal. All rights reserved.',
  footerGroups: [
    {
      title: 'Explore',
      links: [
        {label: 'Home', url: '/'},
        {label: 'Trending', url: '/trending'},
        {label: 'Browse', url: '/browse'},
        {label: 'Channels', url: '/c/1'},
      ],
    },
    {
      title: 'Create',
      links: [
        {label: 'Upload Video', url: '/me/videos'},
        {label: 'Live Rooms', url: '/live'},
      ],
    },
    {
      title: 'Account',
      links: [
        {label: 'My Profile', url: '/me'},
        {label: 'Favorites', url: '/me/favorites'},
        {label: 'Notifications', url: '/notifications'},
        {label: 'Sign In', url: '/auth/signin'},
      ],
    },
  ],
  footerSocial: [
    {label: 'Website', url: '/', icon: 'globe'},
    {label: 'Email', url: 'mailto:admin@example.com', icon: 'mail'},
    {label: 'Videos', url: '/browse', icon: 'video'},
    {label: 'Community', url: '/me', icon: 'message'},
  ],
  aboutTitle: 'About Media Portal',
  aboutDescription:
    '本站是媒体内容管理平台，支持视频内容的上传、分类、检索与播放列表管理。',
  legalTerms:
    '欢迎使用本站服务。\n\n1. 本站内容由站点管理员维护，仅供用户浏览与检索。\n2. 用户应遵守适用法律法规，不得利用本站发布违法或侵权内容。\n3. 本站保留根据运营需要调整功能与内容的权利。\n\n具体服务条款以站点管理员公布为准。',
  legalPrivacy:
    '本站尊重并保护用户隐私。\n\n1. 我们仅收集完成注册、登录与内容管理所必需的信息。\n2. 用户信息不会出售给第三方；法律要求披露的除外。\n3. 用户可通过个人设置管理自己的资料。\n\n具体隐私政策以站点管理员公布为准。',
  legalCookies:
    '本站使用必要的浏览器存储以维持登录状态与偏好设置。\n\n1. 登录凭据保存在本地浏览器中，用于保持会话。\n2. 主题与界面偏好保存在本地浏览器中。\n3. 用户可随时清除浏览器数据以移除上述信息。\n\n具体 Cookie 政策以站点管理员公布为准。',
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
};

function text(value: string | undefined | null, fallback: string): string {
  return typeof value === 'string' && value.trim() !== '' ? value : fallback;
}

function list<T>(value: T[] | undefined | null, fallback: T[]): T[] {
  return Array.isArray(value) && value.length > 0 ? value : fallback;
}

/** Normalize a portal `site` payload: empty values fall back to built-in content. */
export function normalizePortalSite(site?: Partial<PortalSiteConfig> | null): PortalSiteConfig {
  const s = site ?? {};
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
  };
}
