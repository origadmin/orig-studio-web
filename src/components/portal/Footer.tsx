import React from 'react';
import {Link} from '@tanstack/react-router';
import {Globe, Mail, Video, MessageCircle} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {useBranding} from '@/hooks/useBranding';

const SOCIAL_ICONS: Record<string, React.ReactNode> = {
    globe: <Globe size={16}/>,
    mail: <Mail size={16}/>,
    video: <Video size={16}/>,
    message: <MessageCircle size={16}/>,
};

const Footer = () => {
    const b = useBranding();
    const {t} = useTranslation();
    return (
        <footer className="border-t border-border py-8">
            <div className="mx-auto max-w-[1440px] px-4 md:px-6">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-6">
                    <div className="space-y-3">
                        <Link to="/" className="flex items-center space-x-2">
                            <img src={b.siteLogoUrl || '/logo.svg'} alt={b.siteName} className="h-7 w-7"/>
                            <span className="text-base font-bold text-foreground tracking-tight">{b.siteName}</span>
                        </Link>
                        {b.siteTagline && (
                            <p className="text-xs text-muted-foreground leading-relaxed">{b.siteTagline}</p>
                        )}
                        {!b.configured && (
                            <p className="text-xs text-muted-foreground" data-testid="footer-not-configured">
                                {t('common.notConfigured', '尚未配置内容')}
                            </p>
                        )}
                        {b.footerSocial.length > 0 && (
                            <div className="flex items-center space-x-3">
                                {b.footerSocial.map((s, i) => (
                                    <a key={i} href={s.url} target="_blank" rel="noreferrer" title={s.label}
                                       className="w-8 h-8 bg-card border border-border rounded-lg flex items-center justify-center text-muted-foreground hover:text-info hover:border-primary/30 hover:bg-primary/5 transition-all shadow-sm">
                                        {SOCIAL_ICONS[s.icon] ?? <Globe size={16}/>}
                                    </a>
                                ))}
                            </div>
                        )}
                    </div>

                    {b.footerGroups.map((g, i) => (
                        <FooterSection key={i} title={g.title} links={g.links}/>
                    ))}
                </div>

                <div
                    className="pt-4 border-t border-border flex flex-col md:flex-row justify-between items-center gap-2 text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                    <div className="flex items-center gap-4">
                        <Link to="/privacy" className="hover:text-info transition-colors">Privacy Policy</Link>
                        <Link to="/terms" className="hover:text-info transition-colors">Terms of Service</Link>
                        <Link to="/cookies" className="hover:text-info transition-colors">Cookie Policy</Link>
                    </div>
                    {b.siteCopyright && (
                        <p>© {b.year} {b.siteCopyright}</p>
                    )}
                </div>
            </div>
        </footer>
    );
};

const FooterSection = ({title, links}: {
    title: string;
    links: { label: string; url: string }[]
}) => (
    <div className="space-y-2">
        <h4 className="text-xs font-bold text-foreground uppercase tracking-widest">{title}</h4>
        <ul className="space-y-1.5">
            {links.map((link) => (
                <li key={link.label}>
                    {/^https?:\/\//.test(link.url) ? (
                        <a href={link.url} target="_blank" rel="noreferrer"
                           className="text-xs text-muted-foreground font-medium hover:text-info transition-all inline-block">
                            {link.label}
                        </a>
                    ) : (
                        <Link to={link.url} className="text-xs text-muted-foreground font-medium hover:text-info transition-all hover:translate-x-0.5 inline-block">
                            {link.label}
                        </Link>
                    )}
                </li>
            ))}
        </ul>
    </div>
);

export default Footer;
