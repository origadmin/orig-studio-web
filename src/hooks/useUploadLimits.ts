/*
 * BUG-472 / G2: single source of truth for upload size limits.
 *
 * Before this hook, UploadDialog hardcoded 5GB while UploadComponent had no
 * size check at all — two UIs, two promises, neither matched system_settings.
 * Backend `max_upload_size_video` is stored in BYTES (seed 5368709120 = 5GB,
 * internal/features/media/biz/upload.go parseSize). This hook reads that value
 * through settingsApi (React Query cached), falls back to 5GB only while the
 * settings request is in flight or if it is unavailable.
 */
import {useQuery} from '@tanstack/react-query';
import {settingsApi} from '@/lib/api/system';

export const DEFAULT_MAX_UPLOAD_BYTES = 5 * 1024 * 1024 * 1024; // 5GB fallback

export interface UploadLimits {
    maxSizeBytes: number;
    isLoading: boolean;
}

function parseBytes(raw: unknown, fallback: number): number {
    if (typeof raw !== 'string' && typeof raw !== 'number') return fallback;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

/**
 * Reads system_settings.max_upload_size_video (bytes) once per session window
 * and shares it across every upload surface. All upload UIs must consume this
 * hook so the client-side hint and the backend gate cannot drift apart.
 */
export function useUploadLimits(): UploadLimits {
    const {data, isLoading} = useQuery({
        queryKey: ['system', 'settings', 'upload-limits'],
        queryFn: () => settingsApi.get(),
        staleTime: 5 * 60 * 1000,
        select: (resp) => parseBytes(resp.settings?.max_upload_size_video, DEFAULT_MAX_UPLOAD_BYTES),
    });

    return {
        maxSizeBytes: data ?? DEFAULT_MAX_UPLOAD_BYTES,
        isLoading,
    };
}
