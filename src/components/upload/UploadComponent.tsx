import React, {useState, useRef, useCallback, useEffect} from 'react';
import {
    Upload, X, File, Video, CheckCircle,
    AlertCircle, FileVideo, Pause, Play,
} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {cn} from '@/lib/utils';
import {formatFileSize} from '@/lib/format';
import {useTranslation} from 'react-i18next';
import {useUploadState} from '@/contexts/UploadContext';
import {useUploadLimits} from '@/hooks/useUploadLimits';
import type {UploadStatus} from '@/lib/upload';

/**
 * I8 (UPLOAD_PIPELINE_CONSISTENCY_CONTRACT §7.1): single task truth source.
 * This component no longer owns a local upload engine or local task state.
 * It submits files to the global UploadContext (same as UploadDialog) and
 * renders the resulting global tasks back. Consequence: uploads started here
 * (admin media dialog, /me/upload page) now appear in the header UploadCenter
 * badge and survive closing the dialog.
 *
 * The only local state kept is `rejected` — files refused at selection time
 * (non-video) must stay visible per BUG-459 C3; they never enter the engine.
 */
interface FileMeta {
    name: string;
    size: number;
    type: string;
}

interface UploadFileItem {
    id: string;
    file: FileMeta;
    progress: number;
    status: UploadStatus;
    error?: string;
    speed?: number;
}

export interface UploadComponentProps {
    onComplete?: (result: { successCount: number; errorCount: number }) => void;
    onCancel?: () => void;
}

// BUG-472 revisit: `ready` (playable) and `review_pending` (bytes landed,
// awaiting admin approval) are both settled for the UPLOAD flow — the dialog
// must close in manual mode instead of waiting forever for `ready`. `processing`
// (transcode still in flight) stays non-terminal so it resolves to one of them.
const TERMINAL: UploadStatus[] = ['success', 'ready', 'review_pending', 'error', 'aborted'];

export function UploadComponent({onComplete}: UploadComponentProps) {
    const {t} = useTranslation();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const {tasks, addTask, removeTask, pauseTask, resumeTask} = useUploadState();
    const {maxSizeBytes} = useUploadLimits();

    // ids submitted during this component's lifetime; used to scope the global
    // task list to what this dialog/page uploaded (the badge shows all of them).
    const ownedIdsRef = useRef<Set<string>>(new Set());
    const reportedRef = useRef(false);
    const [rejected, setRejected] = useState<UploadFileItem[]>([]);
    const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
    const [isDragging, setIsDragging] = useState(false);

    const ownedTasks: UploadFileItem[] = tasks
        .filter((task) => ownedIdsRef.current.has(task.id))
        .map((task) => ({
            id: task.id,
            file: {name: task.file.name, size: task.file.size, type: task.file.type},
            progress: task.progress,
            status: task.status,
            error: task.error,
            speed: task.speed,
        }));

    const items: UploadFileItem[] = [...rejected, ...ownedTasks];

    // Fire onComplete exactly once, when every submitted task has reached a
    // terminal state. Guarded by reportedRef so re-renders (including a new
    // inline onComplete callback from the parent) cannot double-fire.
    useEffect(() => {
        const ids = ownedIdsRef.current;
        if (ids.size === 0 || reportedRef.current) return;
        const own = tasks.filter((task) => ids.has(task.id));
        if (own.length < ids.size) return;
        if (!own.every((task) => TERMINAL.includes(task.status))) return;
        reportedRef.current = true;
        onComplete?.({
            successCount: own.filter((task) => ['success', 'ready', 'review_pending'].includes(task.status)).length,
            errorCount: own.filter((task) => !['success', 'ready', 'review_pending'].includes(task.status)).length,
        });
    }, [tasks, onComplete]);

    const handleFiles = useCallback((newFiles: File[]) => {
        // CONSISTENCY P2: media library only accepts video at complete time.
        // BUG-472 / G2: size check now matches UploadDialog via the shared hook.
        const valid = newFiles.filter((f) => f.type.startsWith('video/') && f.size <= maxSizeBytes);
        const invalid = newFiles.filter((f) => !f.type.startsWith('video/'));
        const tooLarge = newFiles.filter((f) => f.type.startsWith('video/') && f.size > maxSizeBytes);

        // BUG-459 C3: rejected files stay visible with a clear reason.
        const invalidItems: UploadFileItem[] = [
            ...invalid.map((f) => ({
                id: Math.random().toString(36).substr(2, 9),
                file: {name: f.name, size: f.size, type: f.type},
                progress: 0,
                status: 'error' as const,
                error: t('upload.rejectNonVideo', '媒体库仅接受视频；图片/音频请到门户素材入口上传。'),
            })),
            ...tooLarge.map((f) => ({
                id: Math.random().toString(36).substr(2, 9),
                file: {name: f.name, size: f.size, type: f.type},
                progress: 0,
                status: 'error' as const,
                error: t('upload.rejectTooLarge', '文件超过 {{size}} 上限，已跳过（以服务端配置为准）。', {size: formatFileSize(maxSizeBytes)}),
            })),
        ];
        if (invalidItems.length) {
            setRejected((prev) => [...prev, ...invalidItems]);
        }

        if (valid.length) {
            // A new batch re-arms onComplete so repeated uploads in the same
            // mounted dialog still report completion to the parent.
            reportedRef.current = false;
        }
        valid.forEach((file) => {
            const id = addTask(file, {title: file.name.replace(/\.[^.]+$/, '')});
            ownedIdsRef.current.add(id);
            setSelectedFileId((cur) => cur || id);
        });
    }, [addTask, t, maxSizeBytes]);

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        handleFiles(Array.from(e.dataTransfer.files));
    };

    const removeFile = (fileItem: UploadFileItem) => {
        const wasRejected = rejected.some((r) => r.id === fileItem.id);
        if (wasRejected) {
            setRejected((prev) => prev.filter((r) => r.id !== fileItem.id));
        } else {
            ownedIdsRef.current.delete(fileItem.id);
            removeTask(fileItem.id);
        }
        setSelectedFileId((cur) => (cur === fileItem.id ? null : cur));
    };

    const getStatusIcon = (status: UploadStatus) => {
        switch (status) {
            case 'success':
                return <CheckCircle className="w-5 h-5 text-success"/>;
            case 'error':
                return <AlertCircle className="w-5 h-5 text-destructive"/>;
            case 'uploading':
            case 'initiating':
            case 'completing':
                return <span className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin"/>;
            default:
                return null;
        }
    };

    const isActive = (status: UploadStatus) => ['uploading', 'initiating', 'completing'].includes(status);
    const isPaused = (status: UploadStatus) => status === 'paused' || status === 'waiting';

    return (
        <div className="w-full space-y-6">
            <div
                className={cn(
                    'group border-2 border-dashed border-border rounded-xl p-8',
                    'text-center transition-colors cursor-pointer',
                    'hover:border-primary outline-none',
                    'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                    isDragging && 'border-primary bg-primary/5',
                )}
                onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                    }
                }}
            >
                <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="video/*"
                    onChange={(e) => {
                        if (e.target.files) handleFiles(Array.from(e.target.files));
                        e.target.value = '';
                    }}
                    className="hidden"
                />
                <div
                    className={cn(
                        'w-12 h-12 bg-primary/10 text-primary rounded-full',
                        'flex items-center justify-center mx-auto mb-3',
                        'group-hover:scale-110 transition-transform',
                    )}
                >
                    <Upload className="w-6 h-6"/>
                </div>
                <p className="text-sm font-semibold text-foreground">{t('upload.dropzoneTitle')}</p>
                <p className="text-xs text-muted-foreground mt-1">{t('upload.supportedFormats')}</p>
            </div>

            <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sticky top-0 bg-background/95 backdrop-blur py-2 z-10">
                    {t('upload.selectedFiles', {count: items.length})}
                </h3>
                {items.map((fileItem) => (
                    <div
                        key={fileItem.id}
                        onClick={() => setSelectedFileId(fileItem.id)}
                        className={cn(
                            'flex items-center gap-4 p-3 rounded-xl transition-all border cursor-pointer',
                            selectedFileId === fileItem.id
                                ? 'border-primary bg-primary/5 shadow-sm'
                                : 'border-border bg-card hover:bg-accent',
                        )}
                    >
                        <div className="w-12 h-12 bg-muted rounded-lg overflow-hidden flex-shrink-0">
                            <div className="w-full h-full flex items-center justify-center">
                                {fileItem.file.type.startsWith('video/') ?
                                    <Video className="w-6 h-6 text-primary"/> :
                                    <File className="w-6 h-6 text-muted-foreground"/>}
                            </div>
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-start">
                                <p className="font-medium text-sm text-foreground truncate">{fileItem.file.name}</p>
                                <span className="text-[10px] text-muted-foreground font-mono">{formatFileSize(fileItem.file.size)}</span>
                            </div>

                            {isActive(fileItem.status) ? (
                                <div className="mt-1.5 space-y-1">
                                    <div className="h-1 bg-muted rounded-full overflow-hidden">
                                        <div className="h-full bg-primary transition-all" style={{width: `${fileItem.progress}%`}}/>
                                    </div>
                                    <div className="flex justify-between text-[10px] text-muted-foreground">
                                        <span>{fileItem.status === 'completing' ? t('upload.statusCompleting') : `${fileItem.progress}%`}</span>
                                        {fileItem.speed && <span className="font-mono">{formatFileSize(fileItem.speed)}/s</span>}
                                    </div>
                                </div>
                            ) : (
                                <p className={cn(
                                    'text-[10px] mt-1 font-semibold uppercase tracking-wider',
                                    fileItem.status === 'success' && 'text-success',
                                    fileItem.status === 'error' && 'text-destructive',
                                    !['success', 'error'].includes(fileItem.status) && 'text-muted-foreground',
                                )}>
                                    {fileItem.status === 'error' && fileItem.error
                                        ? fileItem.error
                                        : t(`upload.status${fileItem.status.charAt(0).toUpperCase()}${fileItem.status.slice(1)}`)}
                                </p>
                            )}
                        </div>
                        <div className="flex items-center gap-1">
                            {isPaused(fileItem.status) && (
                                <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    className="text-muted-foreground hover:text-foreground"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        resumeTask(fileItem.id);
                                    }}
                                    title={t('common.resume', '继续')}
                                >
                                    <Play className="w-4 h-4"/>
                                </Button>
                            )}
                            {isActive(fileItem.status) && (
                                <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    className="text-muted-foreground hover:text-foreground"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        pauseTask(fileItem.id);
                                    }}
                                    title={t('common.pause', '暂停')}
                                >
                                    <Pause className="w-4 h-4"/>
                                </Button>
                            )}
                            {getStatusIcon(fileItem.status)}
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                className="text-muted-foreground hover:text-destructive"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    removeFile(fileItem);
                                }}
                            >
                                <X className="w-4 h-4"/>
                            </Button>
                        </div>
                    </div>
                ))}
                {items.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground text-sm">
                        <FileVideo className="w-8 h-8 mx-auto mb-2 opacity-40"/>
                        {t('upload.noFilesSelected', '未选择文件')}
                    </div>
                )}
            </div>
        </div>
    );
}
