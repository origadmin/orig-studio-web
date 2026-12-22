/**
 * BUG-493: OAuth 2.0 client management (admin). Single management surface for
 * registering third-party clients (redirect_uri whitelist + scope). All dialogs
 * use the DS primitives (BUG-321/363/367 geometry guard).
 */
import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {SettingsPageHeader, SettingsTabsNav} from './SettingsShell';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle, CardDescription} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Label} from '@/components/ui/label';
import {Badge} from '@/components/ui/badge';
import {Checkbox} from '@/components/ui/checkbox';
import {
    Dialog, DialogContent, DialogHeader, DialogBody, DialogFooter, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import {toast} from 'sonner';
import {oauthApi, type OAuthClient} from '@/lib/api/oauth';

const ALL_SCOPES = ['media.upload', 'media.read'];

export default function OAuthClients() {
    const {t} = useTranslation();
    const qc = useQueryClient();
    const [open, setOpen] = useState(false);
    const [clientId, setClientId] = useState('');
    const [name, setName] = useState('');
    const [uris, setUris] = useState('http://127.0.0.1:');
    const [scopes, setScopes] = useState<string[]>(['media.upload']);

    const {data, isLoading} = useQuery({
        queryKey: ['oauth-clients'], // BUG-368: dedicated prefix, no sharing
        queryFn: () => oauthApi.listClients(),
    });

    const register = useMutation({
        mutationFn: () => oauthApi.registerClient({
            client_id: clientId,
            name,
            redirect_uris: uris.split('\n').map((s) => s.trim()).filter(Boolean),
            scopes,
        }),
        onSuccess: () => {
            toast.success('客户端已注册');
            setOpen(false);
            qc.invalidateQueries({queryKey: ['oauth-clients']});
        },
        onError: (e: Error) => toast.error(e.message || '注册失败'),
    });

    const toggleScope = (s: string) => setScopes((prev) => prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]);

    return (
        <div className="p-8">
            {/* BUG-502: same page shell and 9-item TAB bar as /admin/settings */}
            <SettingsPageHeader
                title="OAuth 客户端管理"
                description="注册可访问你账户的第三方应用（如 orig-hub）"
                currentCrumb={t('admin.oauthClients', 'OAuth 客户端')}
                actions={<Button onClick={() => setOpen(true)}>注册客户端</Button>}
            />
            <SettingsTabsNav active="oauth"/>

            <div className="space-y-6 mt-6">
            <Card>
                <CardContent>
                    {isLoading ? <p>加载中…</p> : (
                        <div className="space-y-3">
                            {(data?.clients || []).length === 0 && <p className="text-sm text-muted-foreground">尚无已注册客户端</p>}
                            {data?.clients.map((c: OAuthClient) => (
                                <div key={c.client_id} className="rounded-md border p-3 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <span className="font-medium">{c.name}</span>
                                        <Badge variant={c.enabled ? 'default' : 'secondary'}>{c.enabled ? '启用' : '停用'}</Badge>
                                    </div>
                                    <p className="text-xs text-muted-foreground">client_id: {c.client_id}</p>
                                    <div className="flex flex-wrap gap-1">
                                        {c.redirect_uris.map((u) => <Badge key={u} variant="outline" className="text-xs">{u}</Badge>)}
                                    </div>
                                    <div className="flex flex-wrap gap-1">
                                        {c.scopes.map((s) => <Badge key={s} variant="secondary" className="text-xs">{s}</Badge>)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>授权入口</CardTitle>
                    <CardDescription>第三方应用通过以下端点发起授权</CardDescription>
                </CardHeader>
                <CardContent>
                    <code className="text-xs break-all">GET /oauth/authorize?client_id=...&redirect_uri=...&code_challenge=...&code_challenge_method=S256&scope=media.upload</code>
                </CardContent>
            </Card>
            </div>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>注册 OAuth 客户端</DialogTitle>
                        <DialogDescription>配置第三方应用的标识、回调白名单与权限范围</DialogDescription>
                    </DialogHeader>
                    <DialogBody className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="client-id">Client ID</Label>
                            <Input id="client-id" value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="hub-desktop" />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="client-name">名称</Label>
                            <Input id="client-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="orig-hub" />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="redirect-uris">回调地址白名单（每行一个，支持前缀）</Label>
                            <Textarea id="redirect-uris" rows={3} value={uris} onChange={(e) => setUris(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label>权限范围</Label>
                            {ALL_SCOPES.map((s) => (
                                <label key={s} className="flex items-center gap-2 text-sm">
                                    <Checkbox checked={scopes.includes(s)} onCheckedChange={() => toggleScope(s)} />
                                    {s}
                                </label>
                            ))}
                        </div>
                    </DialogBody>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setOpen(false)}>取消</Button>
                        <Button onClick={() => register.mutate()} disabled={register.isPending || !clientId || !name}>
                            {register.isPending ? '保存中…' : '保存'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
