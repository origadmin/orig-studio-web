import React, {useState, useCallback, useRef, useEffect} from 'react';
import {useTranslation} from 'react-i18next';
import {useUploadState} from '@/contexts/UploadContext';
import {Button} from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {UploadCloud, X, FileVideo, FileUp} from 'lucide-react';
import {formatFileSize} from '@/lib/format';
import {useUploadLimits} from '@/hooks/useUploadLimits';
import {cn} from '@/lib/utils';

const getFileIcon = (type: string) => {
    if (type.startsWith('video/')) return FileVideo;
    return FileUp;
};

// CONSISTENCY P2: the media library only accepts video at complete time
// (biz/upload.go sniffRealMediaType rejects non-video). Align the picker with
// that contract instead of promising image/audio support that fails at the end.
const ACCEPTED_TYPES = 'video/*';
// BUG-472 / G2: size limit now comes from useUploadLimits (system_settings),
// not a hardcoded 5GB. The backend still re-validates on initiate.
// DC-UPLOAD-CHANNEL-TIMING: upload is now pure file intake. No channel query,
// no selector, no preset. Channel ownership is assigned later on the edit page
// (channel is kept as a content-organizing dimension, not removed).

export const UploadDialog: React.FC = () => {
    const {t} = useTranslation();
    const {addTask, isDialogOpen, closeDialog} = useUploadState();
    const {maxSizeBytes} = useUploadLimits();
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [isDragActive, setIsDragActive] = useState(false);
    const [fileWarning, setFileWarning] = useState<string>('');
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFiles = useCallback((files: FileList | File[]) => {
        const all = Array.from(files);
        // CONSISTENCY P2: pre-validate type at selection time. The media library
        // only accepts video at complete time; reject non-video and oversized
        // files here so the user does not upload hundreds of MB only to fail.
        const nonVideo = all.filter(file => !file.type.startsWith('video/'));
        const tooLarge = all.filter(file => file.type.startsWith('video/') && file.size > maxSizeBytes);
        const accepted = all.filter(file => file.type.startsWith('video/') && file.size <= maxSizeBytes);
        if (accepted.length) {
            setSelectedFiles(prev => [...prev, ...accepted]);
            setFileWarning('');
        }
        if (nonVideo.length || tooLarge.length) {
            const parts: string[] = [];
            if (nonVideo.length) {
                parts.push(t('upload.rejectNonVideo', '媒体库仅接受视频；图片/音频请到门户素材入口上传。'));
            }
            if (tooLarge.length) {
                parts.push(t('upload.rejectTooLarge', '文件超过 {{size}} 上限，已跳过（以服务端配置为准）。', {size: formatFileSize(maxSizeBytes)}));
            }
            setFileWarning(parts.join(' '));
        }
    }, [t, maxSizeBytes]);

    const removeFile = useCallback((index: number) => {
        setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    }, []);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragActive(false);
        handleFiles(e.dataTransfer.files);
    }, [handleFiles]);

    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragActive(true);
    }, []);

    const handleDragLeave = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragActive(false);
    }, []);

    const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            handleFiles(e.target.files);
        }
        e.target.value = '';
    }, [handleFiles]);

    const handleStartUpload = useCallback(() => {
        if (selectedFiles.length === 0) return;

        // DC-UPLOAD-CHANNEL-TIMING: no metadata, so initiate carries no
        // channel_id and the media lands unclassified. Ownership is set later
        // on the edit page via UpdateMediaChannel.
        selectedFiles.forEach(file => addTask(file));

        setSelectedFiles([]);
        setFileWarning('');
        closeDialog();
    }, [selectedFiles, addTask, closeDialog]);

    const handleOpenChange = useCallback((newOpen: boolean) => {
        if (!newOpen) {
            setSelectedFiles([]);
            setFileWarning('');
            closeDialog();
        }
    }, [closeDialog]);

    useEffect(() => {
        if (!isDialogOpen) {
            setSelectedFiles([]);
            setFileWarning('');
        }
    }, [isDialogOpen]);

    const canStart = selectedFiles.length > 0;

    return (
        <Dialog open={isDialogOpen} onOpenChange={handleOpenChange}>
            <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
                <DialogHeader>
                    <DialogTitle>{t('upload.uploadVideo', '上传视频')}</DialogTitle>
                    <DialogDescription>
                        {t('upload.uploadDescription', '选择要上传的视频文件，上传后可在编辑页设置标题与频道。')}
                    </DialogDescription>
                </DialogHeader>

                <div className="flex-1 overflow-y-auto space-y-4 py-2 px-6">
                    {fileWarning && (
                        <div className="rounded-lg bg-destructive/10 px-4 py-3 text-xs text-destructive">
                            {fileWarning}
                        </div>
                    )}
                    <>
                        <div
                            role="button"
                            tabIndex={0}
                            onDragEnter={handleDragOver}
                            onDragOver={handleDragOver}
                            onDragLeave={handleDragLeave}
                            onDrop={handleDrop}
                            onClick={() => fileInputRef.current?.click()}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    fileInputRef.current?.click();
                                }
                            }}
                            className={cn(
                                'border-2 border-dashed rounded-xl p-8 text-center cursor-pointer outline-none transition-colors',
                                'hover:border-primary/50',
                                'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                                isDragActive ? 'border-primary bg-primary/5' : 'border-border',
                            )}
                        >
                            <input
                                ref={fileInputRef}
                                type="file"
                                multiple
                                accept={ACCEPTED_TYPES}
                                onChange={handleFileInput}
                                className="hidden"
                            />
                            <UploadCloud className={cn(
                                'w-10 h-10 mx-auto mb-3 transition-colors',
                                isDragActive ? 'text-primary' : 'text-muted-foreground'
                            )}/>
                            <p className="text-sm font-medium">
                                {t('upload.dragOrClick', '点击选择或拖拽文件到此处')}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                                {t('upload.supportedFormats', '仅支持视频，最大 {{size}}，时长上限以服务端配置为准。', {size: formatFileSize(maxSizeBytes)})}
                            </p>
                        </div>

                        {selectedFiles.length > 0 && (
                            <div className="space-y-2">
                                <p className="text-sm font-medium">
                                    {t('upload.selectedFiles', '已选择 {{count}} 个文件', {count: selectedFiles.length})}
                                </p>
                                <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                                    {selectedFiles.map((file, index) => {
                                        const Icon = getFileIcon(file.type);
                                        return (
                                            <div key={`${file.name}-${index}`} className="flex items-center justify-between gap-2 py-2 px-3 bg-muted/50 rounded-lg">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <Icon className="w-4 h-4 text-muted-foreground flex-shrink-0"/>
                                                    <span className="text-sm truncate">{file.name}</span>
                                                    <span className="text-xs text-muted-foreground flex-shrink-0">
                                                        {formatFileSize(file.size)}
                                                    </span>
                                                </div>
                                                <button
                                                    onClick={() => removeFile(index)}
                                                    className="p-1 hover:bg-destructive/10 rounded text-muted-foreground hover:text-destructive transition-colors flex-shrink-0"
                                                >
                                                    <X className="w-4 h-4"/>
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </>
                </div>

                <DialogFooter className="flex items-center justify-end gap-2">
                    <Button variant="outline" onClick={() => handleOpenChange(false)}>
                        {t('common.cancel', '取消')}
                    </Button>
                    <Button
                        onClick={handleStartUpload}
                        disabled={!canStart}
                    >
                        <UploadCloud className="w-4 h-4 mr-2"/>
                        {t('upload.startUpload', '开始上传')}
                        {selectedFiles.length > 0 && ` (${selectedFiles.length})`}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

export default UploadDialog;
