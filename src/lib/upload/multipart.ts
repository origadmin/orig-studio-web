import {api, getAccessToken, API_BASE_URL} from "../request";

export const DEFAULT_CHUNK_SIZE = 5 * 1024 * 1024; // 5 MB fallback
export const MAX_CONCURRENT_CHUNKS = 3; // 并发上传数
export const MAX_RETRIES = 3; // 每个分片最大重试次数
export const RETRY_DELAY_BASE = 1000; // 重试延迟基数 (ms)
export const RATE_LIMIT_RETRY_DELAY = 2000; // 429 专用重试初始延迟 (ms)
export const RATE_LIMIT_MAX_RETRIES = 5; // 429 最大重试次数

// --- Types ---

export interface PartInfo {
    part_number: number;
    etag: string;
    size: number;
}

export type UploadStatus =
    | 'waiting'
    | 'initiating'
    | 'uploading'
    | 'paused'
    | 'completing'
    | 'success'
    // BUG-472 / G1: bytes landed (complete returned 200), but media is not yet
    // playable. `processing` = transcoding in flight; `ready` = visibility
    // four-condition gate satisfied. `success` is kept as the legacy terminal
    // for already-finished/persisted tasks restored from sessionStorage.
    | 'processing'
    // BUG-472 revisit: manual review (default) puts the media in
    // review_status=pending_review. That is a stable waiting state, NOT a
    // transcoding phase and NOT a failure — the owner waits for an admin approve.
    | 'review_pending'
    | 'ready'
    | 'error'
    | 'aborted';

export interface UploadTask {
    id: string;
    file: File;
    progress: number;
    status: UploadStatus;
    error?: string;
    uploadId?: string;
    parts: PartInfo[];
    // Metadata
    title?: string;
    description?: string;
    categoryId?: number;
    tags?: string[];
    thumbnail?: string;
    channelId?: string;
    // BUG-473: carried from the persisted GlobalUploadTask on resume so a
    // completed session can restart visibility polling even if an older
    // backend does not echo short_token in listParts.
    shortToken?: string;
    // Timing
    startedAt?: number;
    completedAt?: number;
    speed?: number; // bytes/s
}

export interface UploadCallbacks {
    onProgress: (taskId: string, progress: number, speed?: number) => void;
    onStatusChange: (taskId: string, status: UploadStatus) => void;
    onSuccess: (taskId: string, media?: {short_token?: string; id?: string}) => void;
    onError: (taskId: string, error: string) => void;
    onUploadId?: (taskId: string, uploadId: string) => void;
}

// --- API layer ---

const getToken = () => getAccessToken();

interface InitiateResponse {
    upload_id: string;
    total_parts: number;
    chunk_size: number;
}

interface UploadPartResponse {
    etag: string;
    size: number;
}

interface ListPartsResponse {
    parts: PartInfo[];
    total_parts: number;
    chunk_size: number;
    uploaded_size: number;
    total_size: number;
    status: string;
    // BUG-473: the backend resolves the media created by a completed session
    // from its stored source SHA256, so a resumed client can recover the
    // short_token it never received (dropped `complete` response / refresh).
    media_id?: string;
    short_token?: string;
}

// 初始化分片上传
async function initiateMultipartUpload(task: UploadTask): Promise<InitiateResponse> {
    return api.post<InitiateResponse>('/uploads/multipart', {
        filename: task.file.name,
        file_size: task.file.size,
        content_type: task.file.type || 'application/octet-stream',
        title: task.title || task.file.name.replace(/\.[^.]+$/, ''),
        description: task.description || '',
        category_id: task.categoryId || null,
        tags: task.tags || [],
        thumbnail: task.thumbnail || '',
        channel_id: task.channelId || '',
    });
}

export class RateLimitError extends Error {
    retryAfter: number;
    constructor(retryAfter: number) {
        super('rate limit exceeded');
        this.name = 'RateLimitError';
        this.retryAfter = retryAfter;
    }
}

// 上传单个分片
async function uploadPart(
    uploadId: string,
    partNumber: number,
    data: Blob,
    signal?: AbortSignal,
): Promise<UploadPartResponse> {
    // 直接发送二进制数据，不使用 FormData
    // 后端使用 c.GetRawData() 读取原始请求体
    const response = await fetch(`${API_BASE_URL}/api/v1/uploads/${uploadId}/parts/${partNumber}`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${getToken()}`,
            'Content-Type': 'application/octet-stream',
        },
        body: data,
        signal,
    });

    if (!response.ok) {
        if (response.status === 429) {
            const retryAfter = parseInt(response.headers.get('Retry-After') || '0', 10) * 1000;
            throw new RateLimitError(retryAfter);
        }
        throw new Error(`Upload part failed: ${response.statusText}`);
    }

    const json = await response.json();
    // Unwrap unified response format {code, message, data} from C016
    // Raw fetch doesn't go through the axios interceptor that unwraps this
    if (json && typeof json === 'object' && 'code' in json && 'data' in json) {
        return json.data as UploadPartResponse;
    }
    return json as UploadPartResponse;
}

// 查询已上传分片 (断点续传)
async function listParts(uploadId: string): Promise<ListPartsResponse> {
    return api.get<ListPartsResponse>(`/uploads/${uploadId}/parts`);
}

// 更新元数据
// NOTE: Backend does not have a metadata update endpoint yet.
// This function silently handles failure to avoid blocking the upload flow.
export async function updateUploadMetadataApi(task: UploadTask): Promise<void> {
    if (!task.uploadId) return;
    try {
        await api.patch(`/uploads/${task.uploadId}/metadata`, {
            title: task.title,
            description: task.description,
            category_id: task.categoryId,
            tags: task.tags,
            thumbnail: task.thumbnail,
            channel_id: task.channelId,
        });
    } catch {
        // Silently ignore - metadata is also sent at completion
    }
}

// I12: backend complete returns a FLAT payload {media_id, state, encoding_status, ...}
// (upload_handler.go:216/401), never a nested `media` object. The previous
// declaration expected `media:{...}` so onSuccess always received undefined and
// the progress center's view/edit entry never appeared. Parse the real shape.
export interface CompleteUploadResponse {
    media_id?: string;
    short_token?: string;
    state?: string;
    encoding_status?: string;
    url?: string;
    thumbnail?: string;
    title?: string;
    type?: string;
    size?: string;
    mime_type?: string;
}

async function completeMultipartUpload(
    task: UploadTask,
    parts: PartInfo[],
    sha256?: string,
): Promise<CompleteUploadResponse> {
    return api.post<CompleteUploadResponse>(`/uploads/${task.uploadId}/complete`, {
        upload_id: task.uploadId,
        parts: parts.sort((a, b) => a.part_number - b.part_number),
        sha256: sha256 || '',
        // Include latest metadata at completion
        title: task.title,
        description: task.description,
        category_id: task.categoryId,
        tags: task.tags,
        thumbnail: task.thumbnail,
        channel_id: task.channelId,
    });
}

// 取消上传
async function abortMultipartUpload(uploadId: string): Promise<void> {
    await api.post(`/uploads/${uploadId}/abort`);
}

// 计算 SHA-256 (备用)
async function calculateSHA256(file: File): Promise<string> {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

// --- Core upload engine ---

const activeTasks = new Map<string, AbortController>();

// 启动分片上传
export async function startMultipartUpload(
    task: UploadTask,
    callbacks: UploadCallbacks,
): Promise<void> {
    const abortController = new AbortController();
    activeTasks.set(task.id, abortController);
    task.startedAt = Date.now();

    try {
        callbacks.onStatusChange(task.id, 'initiating');
        let uploadId = task.uploadId;
        let actualChunkSize = DEFAULT_CHUNK_SIZE;
        const partsMap = new Map<number, PartInfo>();

        if (uploadId) {
            // Resume: fetch existing parts
            try {
                const syncResp = await listParts(uploadId);
                actualChunkSize = syncResp.chunk_size || DEFAULT_CHUNK_SIZE;
                if (syncResp.parts) {
                    syncResp.parts.forEach((p) => partsMap.set(p.part_number, p));
                    const progress = Math.round(
                        (partsMap.size / Math.ceil(task.file.size / actualChunkSize)) * 100,
                    );
                    callbacks.onProgress(task.id, progress);
                }
                if (syncResp.status === 'completed') {
                    callbacks.onStatusChange(task.id, 'success');
                    callbacks.onProgress(task.id, 100);
                    // BUG-473: never call onSuccess without media identity.
                    // handleUploadSuccess early-returns when short_token is
                    // missing, leaving the task frozen at `processing`.
                    // Prefer the backend-resolved token, fall back to the
                    // token persisted in sessionStorage before this resume.
                    const token = syncResp.short_token || task.shortToken;
                    const mediaId = syncResp.media_id;
                    callbacks.onSuccess(
                        task.id,
                        token || mediaId ? {id: mediaId, short_token: token} : undefined,
                    );
                    return;
                }
                if (syncResp.status === 'aborted') {
                    uploadId = undefined;
                }
            } catch {
                uploadId = undefined;
            }
        }

        if (!uploadId) {
            const resp = await initiateMultipartUpload(task);
            uploadId = resp.upload_id;
            task.uploadId = uploadId;
            actualChunkSize = resp.chunk_size || DEFAULT_CHUNK_SIZE;
            if (callbacks.onUploadId) {
                callbacks.onUploadId(task.id, uploadId);
            }
        }

        // 2. Calculate pending parts
        const totalChunks = Math.ceil(task.file.size / actualChunkSize);
        const pending: number[] = [];
        for (let i = 0; i < totalChunks; i++) {
            if (!partsMap.has(i + 1)) {
                pending.push(i);
            }
        }

        // 3. Upload parts concurrently
        callbacks.onStatusChange(task.id, 'uploading');
        const {signal} = abortController;

        // Worker function
        const worker = async () => {
            while (pending.length > 0 && !signal?.aborted) {
                const idx = pending.shift();
                if (idx === undefined) break;

                const partNum = idx + 1;
                const chunk = task.file.slice(
                    idx * actualChunkSize,
                    Math.min((idx + 1) * actualChunkSize, task.file.size),
                );

                let retry = 0;
                let rateLimitRetry = 0;
                let etag: string | null = null;

                while ((retry < MAX_RETRIES || rateLimitRetry < RATE_LIMIT_MAX_RETRIES) && !etag && !signal?.aborted) {
                    try {
                        const resp = await uploadPart(uploadId!, partNum, chunk, signal);
                        etag = resp.etag;
                        partsMap.set(partNum, {
                            part_number: partNum,
                            etag: resp.etag,
                            size: resp.size,
                        });
                    } catch (e) {
                        if (signal?.aborted) throw e;
                        if (e instanceof RateLimitError) {
                            rateLimitRetry++;
                            if (rateLimitRetry >= RATE_LIMIT_MAX_RETRIES) {
                                pending.unshift(idx);
                                throw e;
                            }
                            const delay = Math.min(e.retryAfter, RATE_LIMIT_RETRY_DELAY * Math.pow(2, rateLimitRetry - 1));
                            await new Promise((r) => setTimeout(r, delay));
                        } else {
                            retry++;
                            if (retry >= MAX_RETRIES) {
                                pending.unshift(idx);
                                throw e;
                            }
                            await new Promise((r) => setTimeout(r, RETRY_DELAY_BASE * retry));
                        }
                    }
                }

                if (etag) {
                    const progress = Math.round((partsMap.size / totalChunks) * 100);
                    const elapsed = (Date.now() - (task.startedAt || Date.now())) / 1000;
                    const speed = elapsed > 0 ? (task.file.size * (progress / 100)) / elapsed : 0;
                    task.speed = speed;
                    callbacks.onProgress(task.id, progress, speed);
                }
            }
        };

        // Launch workers
        const workerCount = Math.min(MAX_CONCURRENT_CHUNKS, pending.length);
        await Promise.all(
            Array.from({length: workerCount}, () => worker()),
        );

        if (signal?.aborted) {
            callbacks.onStatusChange(task.id, 'aborted');
            return;
        }

        // 4. Complete upload
        if (partsMap.size === totalChunks) {
            callbacks.onStatusChange(task.id, 'completing');
            callbacks.onProgress(task.id, 100);

            // Calculate file SHA256 for integrity verification
            const fileSha256 = await calculateSHA256(task.file);
            const finalParts = Array.from(partsMap.values());

            const result = await completeMultipartUpload(task, finalParts, fileSha256);

            task.completedAt = Date.now();
            callbacks.onStatusChange(task.id, 'success');
            // I12: map the flat response to the onSuccess media shape. Both
            // media_id and short_token are returned by complete (upload_handler.go),
            // so the progress center can deep-link by short_token (see UploadCenter).
            callbacks.onSuccess(task.id, result?.media_id
                ? {id: result.media_id, short_token: result.short_token}
                : undefined);
        } else {
            throw new Error(`Upload incomplete: ${partsMap.size}/${totalChunks} parts finished`);
        }
    } catch (e) {
        abortController.abort();
        if (abortController.signal.aborted && e instanceof DOMException && e.name === 'AbortError') {
            callbacks.onStatusChange(task.id, 'aborted');
        } else {
            const message = e instanceof Error ? e.message : 'Upload failed';
            callbacks.onError(task.id, message);
            callbacks.onStatusChange(task.id, 'error');
        }
    } finally {
        activeTasks.delete(task.id);
    }
}

// 取消上传
export function cancelUpload(taskId: string): void {
    const controller = activeTasks.get(taskId);
    if (controller) {
        controller.abort();
    }
}

// 暂停上传
export function pauseUpload(taskId: string): void {
    cancelUpload(taskId);
}

// 检查是否使用分片上传
export function shouldUseChunkedUpload(fileSize: number): boolean {
    return fileSize > DEFAULT_CHUNK_SIZE;
}
