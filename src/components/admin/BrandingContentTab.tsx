import React, {useMemo, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
    Globe2,
    Type,
    PanelBottom,
    FileText,
    Scale,
    Plus,
    Trash2,
    ArrowUp,
    ArrowDown,
    RotateCcw,
} from 'lucide-react';
import {Card, CardHeader, CardTitle, CardDescription, CardContent} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Textarea} from '@/components/ui/textarea';
import {Button} from '@/components/ui/button';
import {Tabs, TabsList, TabsTrigger, TabsContent} from '@/components/ui/tabs';
import {ImageUploadField} from '@/components/upload/ImageUploadField';
import {DEFAULT_BRANDING} from '@/config/brandingDefaults';

/** BR-7 / 14-DESIGN + BUG-489: site identity (name/description/logo) and the
 *  10 branding fields are ALL owned here (Portal > Site Content). The settings
 *  page no longer edits site_name/site_description/site_logo_url.
 *  Structured fields stay as JSON strings in FormData; this component edits
 *  them structurally and never exposes a raw JSON textarea. */
export interface BrandingFormValues {
    site_name: string;
    site_description: string;
    site_logo_url: string;
    site_favicon_url: string;
    site_tagline: string;
    site_copyright: string;
    footer_groups: string;
    footer_social: string;
    about_title: string;
    about_description: string;
    legal_terms_content: string;
    legal_privacy_content: string;
    legal_cookies_content: string;
}

/** BUG-483: a section may be owned by a different admin tab (footer nav lives
 * in Portal > Navigation); the editor only renders the sections it owns. */
export type BrandingSection = 'identity' | 'tagline' | 'footer' | 'about' | 'legal';

export interface BrandingContentTabProps {
    values: BrandingFormValues;
    onChange: (field: keyof BrandingFormValues, value: string) => void;
    sections?: BrandingSection[];
}

interface FooterLink {
    label: string;
    url: string;
}
interface FooterGroup {
    title: string;
    links: FooterLink[];
}
interface SocialEntry {
    label: string;
    url: string;
    icon: string;
}

function safeParseArray<T>(raw: string): T[] {
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
        return [];
    }
}

/** Defensive parse (GOV §5.4): malformed JSON never reaches the save payload. */
function toJsonOrFallback(value: unknown, fallback: string): string {
    try {
        return JSON.stringify(value);
    } catch {
        return fallback;
    }
}

/**
 * 14-DESIGN §2 — five configuration groups mapping BR-7's 11 keys.
 * Save stays in the page-level header (BUG-363): this component only edits
 * FormData via props; it never owns a save button.
 */
const BrandingContentTab: React.FC<BrandingContentTabProps> = ({
    values,
    onChange,
    sections = ['identity', 'tagline', 'footer', 'about', 'legal'],
}) => {
    const {t} = useTranslation();
    const owns = (section: BrandingSection) => sections.includes(section);

    const groups = useMemo(() => safeParseArray<FooterGroup>(values.footer_groups), [values.footer_groups]);
    const social = useMemo(() => safeParseArray<SocialEntry>(values.footer_social), [values.footer_social]);

    const [groupDraft, setGroupDraft] = useState<FooterGroup[] | null>(null);
    const [socialDraft, setSocialDraft] = useState<SocialEntry[] | null>(null);

    // Draft overrides let the user edit structurally; on every change we also
    // write the JSON string back through props so the single page-level save
    // button sees the latest value.
    const activeGroups = groupDraft ?? groups;
    const activeSocial = socialDraft ?? social;

    const commitGroups = (next: FooterGroup[]) => {
        setGroupDraft(next);
        onChange('footer_groups', toJsonOrFallback(next, values.footer_groups));
    };
    const commitSocial = (next: SocialEntry[]) => {
        setSocialDraft(next);
        onChange('footer_social', toJsonOrFallback(next, values.footer_social));
    };

    const updateGroup = (gi: number, patch: Partial<FooterGroup>) => {
        commitGroups(activeGroups.map((g, i) => (i === gi ? {...g, ...patch} : g)));
    };
    const updateLink = (gi: number, li: number, patch: Partial<FooterLink>) => {
        commitGroups(
            activeGroups.map((g, i) =>
                i === gi ? {...g, links: g.links.map((l, j) => (j === li ? {...l, ...patch} : l))} : g,
            ),
        );
    };
    const addGroup = () => {
        commitGroups([...activeGroups, {title: 'New Group', links: []}]);
    };
    const removeGroup = (gi: number) => {
        commitGroups(activeGroups.filter((_, i) => i !== gi));
    };
    const moveGroup = (gi: number, dir: -1 | 1) => {
        const next = [...activeGroups];
        const j = gi + dir;
        if (j < 0 || j >= next.length) return;
        [next[gi], next[j]] = [next[j], next[gi]];
        commitGroups(next);
    };
    const addLink = (gi: number) => {
        commitGroups(
            activeGroups.map((g, i) =>
                i === gi ? {...g, links: [...g.links, {label: 'New Link', url: '/'}]} : g,
            ),
        );
    };
    const removeLink = (gi: number, li: number) => {
        commitGroups(
            activeGroups.map((g, i) =>
                i === gi ? {...g, links: g.links.filter((_, j) => j !== li)} : g,
            ),
        );
    };

    const updateSocial = (si: number, patch: Partial<SocialEntry>) => {
        commitSocial(activeSocial.map((s, i) => (i === si ? {...s, ...patch} : s)));
    };
    const addSocial = () => {
        commitSocial([...activeSocial, {label: 'New', url: '/', icon: 'globe'}]);
    };
    const removeSocial = (si: number) => {
        commitSocial(activeSocial.filter((_, i) => i !== si));
    };

    const restoreFooter = () => {
        commitGroups(DEFAULT_BRANDING.footerGroups);
        commitSocial(DEFAULT_BRANDING.footerSocial);
    };

    const inputCls = 'h-9';
    const grid2 = 'grid grid-cols-1 md:grid-cols-2 gap-4';

    return (
        <div className="space-y-6">
            {/* 1. Site identity — BUG-489: name/description/logo moved here from
                the settings page so Portal > Site Content is the single owner. */}
            {owns('identity') && (<Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Globe2 className="w-5 h-5 text-primary"/>
                        {t('settings.content.identity', 'Site Identity')}
                    </CardTitle>
                    <CardDescription>
                        {t('settings.content.identityDesc', 'Site name, description and logo are configured here.')}
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className={grid2}>
                        <div className="flex flex-col gap-1.5">
                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">
                                {t('settings.identity.appName', 'Site Name')}
                            </Label>
                            <Input
                                className={inputCls}
                                data-testid="site-name-input"
                                value={values.site_name}
                                onChange={(e) => onChange('site_name', e.target.value)}
                                placeholder={t('settings.identity.appNamePlaceholder', 'Enter site name')}
                            />
                        </div>
                        <div className="flex flex-col gap-1.5 max-w-sm">
                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">
                                {t('settings.content.logo', 'Site Logo')}
                            </Label>
                            <ImageUploadField
                                value={values.site_logo_url}
                                onChange={(url) => onChange('site_logo_url', url)}
                                kind="image"
                                aspect="square"
                            />
                        </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">
                            {t('settings.identity.sysDesc', 'Site Description')}
                        </Label>
                        <Textarea
                            value={values.site_description}
                            onChange={(e) => onChange('site_description', e.target.value)}
                            placeholder={t('settings.identity.sysDescPlaceholder', 'Enter site description')}
                            rows={3}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5 max-w-sm">
                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">
                            {t('settings.content.favicon', 'Site Favicon')}
                        </Label>
                        <ImageUploadField
                            value={values.site_favicon_url}
                            onChange={(url) => onChange('site_favicon_url', url)}
                            kind="image"
                            aspect="square"
                        />
                    </div>
                </CardContent>
            </Card>)}

            {/* 2. Tagline & copyright */}
            {owns('tagline') && (<Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Type className="w-5 h-5 text-primary"/>
                        {t('settings.content.taglineTitle', 'Tagline & Copyright')}
                    </CardTitle>
                </CardHeader>
                <CardContent className={grid2}>
                    <div className="flex flex-col gap-1.5">
                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">
                            {t('settings.content.tagline', 'Footer Tagline')}
                        </Label>
                        <Input
                            className={inputCls}
                            data-testid="site-tagline-input"
                            value={values.site_tagline}
                            onChange={(e) => onChange('site_tagline', e.target.value)}
                            placeholder={DEFAULT_BRANDING.siteTagline}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">
                            {t('settings.content.copyright', 'Copyright Text')}
                        </Label>
                        <Input
                            className={inputCls}
                            value={values.site_copyright}
                            onChange={(e) => onChange('site_copyright', e.target.value)}
                            placeholder={DEFAULT_BRANDING.siteCopyright}
                        />
                        <p className="text-xs text-muted-foreground">
                            {t('settings.content.copyrightHint', 'The current year is appended automatically.')}
                        </p>
                    </div>
                </CardContent>
            </Card>)}

            {/* 3. Footer navigation — structured, never raw JSON */}
            {owns('footer') && (<Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="flex items-center gap-2">
                            <PanelBottom className="w-5 h-5 text-primary"/>
                            {t('settings.content.footer', 'Footer Navigation')}
                        </CardTitle>
                        <CardDescription>
                            {t('settings.content.footerDesc', 'Groups and links shown in the site footer.')}
                        </CardDescription>
                    </div>
                    <Button variant="outline" size="sm" onClick={restoreFooter}>
                        <RotateCcw className="w-3.5 h-3.5 mr-1.5"/>
                        {t('settings.content.restoreDefault', 'Restore default')}
                    </Button>
                </CardHeader>
                <CardContent className="space-y-4">
                    {activeGroups.length === 0 && (
                        <p className="text-sm text-muted-foreground">
                            {t('settings.content.emptyFooter', 'No groups configured. The default footer is shown on the site.')}
                        </p>
                    )}
                    {activeGroups.map((g, gi) => (
                        <div key={gi} className="p-4 rounded-lg border bg-card space-y-3">
                            <div className="flex items-center gap-2">
                                <Input
                                    className={`${inputCls} font-semibold`}
                                    value={g.title}
                                    onChange={(e) => updateGroup(gi, {title: e.target.value})}
                                    placeholder={t('settings.content.groupTitle', 'Group title')}
                                />
                                <Button variant="ghost" size="icon-sm" disabled={gi === 0} onClick={() => moveGroup(gi, -1)} aria-label="move up">
                                    <ArrowUp className="w-4 h-4"/>
                                </Button>
                                <Button variant="ghost" size="icon-sm" disabled={gi === activeGroups.length - 1} onClick={() => moveGroup(gi, 1)} aria-label="move down">
                                    <ArrowDown className="w-4 h-4"/>
                                </Button>
                                <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-red-500" onClick={() => removeGroup(gi)} aria-label="remove group">
                                    <Trash2 className="w-4 h-4"/>
                                </Button>
                            </div>
                            <div className="space-y-2 pl-2">
                                {g.links.map((l, li) => (
                                    <div key={li} className="flex items-center gap-2">
                                        <Input
                                            className={inputCls}
                                            value={l.label}
                                            onChange={(e) => updateLink(gi, li, {label: e.target.value})}
                                            placeholder={t('settings.content.linkLabel', 'Label')}
                                        />
                                        <Input
                                            className={`${inputCls} font-mono text-xs`}
                                            value={l.url}
                                            onChange={(e) => updateLink(gi, li, {url: e.target.value})}
                                            placeholder="/path"
                                        />
                                        <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-red-500" onClick={() => removeLink(gi, li)} aria-label="remove link">
                                            <Trash2 className="w-4 h-4"/>
                                        </Button>
                                    </div>
                                ))}
                                <Button variant="ghost" size="sm" onClick={() => addLink(gi)}>
                                    <Plus className="w-3.5 h-3.5 mr-1.5"/>
                                    {t('settings.content.addLink', 'Add link')}
                                </Button>
                            </div>
                        </div>
                    ))}
                    <Button variant="outline" size="sm" onClick={addGroup}>
                        <Plus className="w-3.5 h-3.5 mr-1.5"/>
                        {t('settings.content.addGroup', 'Add group')}
                    </Button>

                    <div className="border-t pt-4 space-y-2">
                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">
                            {t('settings.content.social', 'Social Links')}
                        </Label>
                        {activeSocial.map((s, si) => (
                            <div key={si} className="flex items-center gap-2">
                                <Input className={inputCls} value={s.label} onChange={(e) => updateSocial(si, {label: e.target.value})} placeholder={t('settings.content.linkLabel', 'Label')}/>
                                <Input className={`${inputCls} font-mono text-xs`} value={s.url} onChange={(e) => updateSocial(si, {url: e.target.value})} placeholder="https://"/>
                                <Input className={`${inputCls} font-mono text-xs w-24`} value={s.icon} onChange={(e) => updateSocial(si, {icon: e.target.value})} placeholder="icon"/>
                                <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-red-500" onClick={() => removeSocial(si)} aria-label="remove social">
                                    <Trash2 className="w-4 h-4"/>
                                </Button>
                            </div>
                        ))}
                        <Button variant="ghost" size="sm" onClick={addSocial}>
                            <Plus className="w-3.5 h-3.5 mr-1.5"/>
                            {t('settings.content.addSocial', 'Add social link')}
                        </Button>
                    </div>
                </CardContent>
            </Card>)}

            {/* 4. About page */}
            {owns('about') && (<Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <FileText className="w-5 h-5 text-primary"/>
                        {t('settings.content.about', 'About Page')}
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex flex-col gap-1.5">
                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">
                            {t('settings.content.aboutTitle', 'Title')}
                        </Label>
                        <Input
                            className={inputCls}
                            value={values.about_title}
                            onChange={(e) => onChange('about_title', e.target.value)}
                            placeholder={DEFAULT_BRANDING.aboutTitle}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">
                            {t('settings.content.aboutBody', 'Body')}
                        </Label>
                        <Textarea
                            value={values.about_description}
                            onChange={(e) => onChange('about_description', e.target.value)}
                            placeholder={DEFAULT_BRANDING.aboutDescription}
                            rows={6}
                        />
                    </div>
                </CardContent>
            </Card>)}

            {/* 5. Legal pages — three tabs */}
            {owns('legal') && (<Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Scale className="w-5 h-5 text-primary"/>
                        {t('settings.content.legal', 'Legal Pages')}
                    </CardTitle>
                    <CardDescription>
                        {t('settings.content.legalDesc', 'Footer agreement links are kept; only the body text is replaceable.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Tabs defaultValue="terms">
                        <TabsList>
                            <TabsTrigger value="terms">{t('settings.content.terms', 'Terms')}</TabsTrigger>
                            <TabsTrigger value="privacy">{t('settings.content.privacy', 'Privacy')}</TabsTrigger>
                            <TabsTrigger value="cookies">{t('settings.content.cookies', 'Cookies')}</TabsTrigger>
                        </TabsList>
                        <TabsContent value="terms">
                            <Textarea
                                value={values.legal_terms_content}
                                onChange={(e) => onChange('legal_terms_content', e.target.value)}
                                placeholder={DEFAULT_BRANDING.legalTerms}
                                rows={12}
                            />
                        </TabsContent>
                        <TabsContent value="privacy">
                            <Textarea
                                value={values.legal_privacy_content}
                                onChange={(e) => onChange('legal_privacy_content', e.target.value)}
                                placeholder={DEFAULT_BRANDING.legalPrivacy}
                                rows={12}
                            />
                        </TabsContent>
                        <TabsContent value="cookies">
                            <Textarea
                                value={values.legal_cookies_content}
                                onChange={(e) => onChange('legal_cookies_content', e.target.value)}
                                placeholder={DEFAULT_BRANDING.legalCookies}
                                rows={12}
                            />
                        </TabsContent>
                    </Tabs>
                </CardContent>
            </Card>)}
        </div>
    );
};

export default BrandingContentTab;
