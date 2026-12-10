// SignUp 注册页面 - 使用 shadcn/ui 组件
import {useState} from "react";
import {useNavigate, Link} from "@tanstack/react-router";
import {useTranslation} from 'react-i18next';
import {api, setAuth} from "@/lib/request";
import {useAuth} from "@/hooks/useAuth";
import {useBranding} from "@/hooks/useBranding";
import {resolveUserRoles} from "@/lib/role-utils";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle} from "@/components/ui/card";

interface AuthResponse {
    access_token: string;
    refresh_token?: string;
    token_type?: string;
    expires_in?: number;
    expires_at?: string;
    user: {
        id: string;
        username: string;
        nickname?: string;
        role?: string;
        is_superuser?: boolean;
        is_staff?: boolean;
    };
}

export default function SignUpPage() {
    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const {login} = useAuth();
    const {t} = useTranslation();
    const b = useBranding();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");

        if (password !== confirmPassword) {
            setError("Passwords do not match");
            return;
        }
        if (password.length < 6) {
            setError("Password must be at least 6 characters");
            return;
        }

        setLoading(true);
        try {
            const res = await api.post<AuthResponse>("/auth/signup", {username, email, password});
            setAuth(res);
            const {roles, isSuperuser} = resolveUserRoles(res.user || {});
            login(res.access_token, res.refresh_token || '', {
                id: res.user.id,
                username: res.user.username,
                displayName: res.user.nickname || res.user.username,
                roles,
                isSuperuser,
            });
            navigate({to: "/"});
        } catch (err) {
            setError(err instanceof Error ? err.message : "Registration failed");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex">
            {/* 左侧背景 */}
            <div
                className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-500 flex-col justify-between p-12">
                <div className="flex items-center gap-2 text-white">
                    <img src={b.siteLogoUrl || "/logo.svg"} alt={b.siteName} className="h-8 w-8"/>
                    <span className="text-2xl font-bold">{b.siteName}</span>
                </div>
                <blockquote className="text-white/90 text-xl italic">
                    {b.siteTagline ? `"${b.siteTagline}"` : ''}
                </blockquote>
                <div className="text-white/40 text-sm">{b.siteCopyright ? `© ${b.year} ${b.siteCopyright}` : ''}</div>
            </div>

            {/* 右侧表单 */}
            <div className="flex-1 flex items-center justify-center p-8 bg-gray-50">
                <Card className="w-full max-w-md">
                    <CardHeader>
                        <CardTitle>{t('auth.signUp.title')}</CardTitle>
                        <CardDescription>{t('auth.signUp.desc')}</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {error && (
                            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-destructive text-sm">
                                {error}
                            </div>
                        )}
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="space-y-2">
                                <label htmlFor="username" className="text-sm font-medium">{t('auth.signUp.usernameLabel')}</label>
                                <Input
                                    id="username"
                                    type="text"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    placeholder={t('auth.signUp.usernamePlaceholder')}
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <label htmlFor="email" className="text-sm font-medium">{t('auth.signUp.emailLabel')}</label>
                                <Input
                                    id="email"
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder={t('auth.signUp.emailPlaceholder')}
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <label htmlFor="password" className="text-sm font-medium">{t('auth.signUp.passwordLabel')}</label>
                                <Input
                                    id="password"
                                    type="password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder={t('auth.signUp.passwordPlaceholder')}
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <label htmlFor="confirmPassword" className="text-sm font-medium">{t('auth.signUp.confirmPasswordLabel')}</label>
                                <Input
                                    id="confirmPassword"
                                    type="password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder={t('auth.signUp.confirmPasswordPlaceholder')}
                                    required
                                />
                            </div>
                            <Button type="submit" className="w-full" disabled={loading}>
                                {loading ? t('auth.signUp.submitting') : t('auth.signUp.submit')}
                            </Button>
                        </form>
                    </CardContent>
                    <CardFooter className="justify-center">
                        <p className="text-sm text-muted-foreground">
                            {t('auth.signUp.hasAccount')}{" "}
                            <Link to="/auth/signin" className="text-primary hover:underline">{t('auth.signUp.signIn')}</Link>
                        </p>
                    </CardFooter>
                </Card>
            </div>
        </div>
    );
}