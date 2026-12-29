import {
  type AppSettings,
  FlowVoiceException,
  type OutputMode,
} from '../types/flowvoice';
import { blobToBase64, normalizeGeminiAudioMime } from './audioMime';
import {
  buildSystemInstruction,
  buildUserTurnDirective,
  NO_SPEECH_SENTINEL,
} from './prompts';
import { cleanApiKey, sanitizeModel } from './storage';

interface GenerateContentPart {
  text?: string;
  thought?: boolean;
}

interface GenerateContentCandidate {
  content?: {
    parts?: GenerateContentPart[];
  };
  finishReason?: string;
  finishMessage?: string;
}

interface GenerateContentResponsePayload {
  candidates?: GenerateContentCandidate[];
  promptFeedback?: {
    blockReason?: string;
    blockReasonMessage?: string;
  };
  error?: {
    code?: number | string;
    message?: string;
    status?: string;
  };
}

const MAX_INLINE_AUDIO_BYTES = 15 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 60_000;

export interface ConnectionTestResult {
  ok: boolean;
  status?: number;
  model: AppSettings['model'];
  latencyMs: number;
  message: string;
}

function redactKeyFromText(text: string, rawApiKey?: string): string {
  let redacted = text.replace(/([?&]key=)[^&\s"'<>]+/gi, '$1[REDACTED]');
  if (rawApiKey && rawApiKey.length >= 6) {
    const encoded = encodeURIComponent(rawApiKey);
    redacted = redacted.split(rawApiKey).join('[REDACTED]');
    if (encoded !== rawApiKey) {
      redacted = redacted.split(encoded).join('[REDACTED]');
    }
  }
  return redacted;
}

function extractErrorStatusCode(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const record = err as Record<string, unknown>;
  for (const key of ['status', 'statusCode']) {
    const val = record[key];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      return val;
    }
  }
  const resp = record.response;
  if (resp && typeof resp === 'object') {
    const status = (resp as Record<string, unknown>).status;
    if (typeof status === 'number' && Number.isFinite(status) && status > 0) {
      return status;
    }
  }
  return undefined;
}

function formatCaughtError(
  err: unknown,
  apiKey?: string,
  fallbackStatus?: number
): { name: string; status?: number; formatted: string } {
  const name =
    err instanceof Error && err.name
      ? err.name
      : err && typeof err === 'object' && 'name' in err && typeof (err as { name: unknown }).name === 'string'
        ? (err as { name: string }).name
        : 'Error';
  const rawMessage =
    err instanceof Error
      ? err.message
      : err && typeof err === 'object' && 'message' in err && typeof (err as { message: unknown }).message === 'string'
        ? (err as { message: string }).message
        : String(err);
  const status = extractErrorStatusCode(err) ?? fallbackStatus;
  const safeMessage = redactKeyFromText(rawMessage || '(no error message)', apiKey);
  const prefix = status ? `[HTTP ${status}] ` : '';
  return {
    name,
    status,
    formatted: `${prefix}${name}: ${safeMessage}`,
  };
}

async function fetchTextWithTimeout(
  url: string,
  init: Omit<RequestInit, 'signal'>,
  externalSignal?: AbortSignal,
  timeoutMs = FETCH_TIMEOUT_MS
): Promise<{ response: Response; rawBody: string }> {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timerId = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    const rawBody = await response.text();
    return { response, rawBody };
  } catch (err) {
    if (timedOut) {
      const timeoutErr = new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`);
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timerId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

function isNoSpeechSentinel(text: string): boolean {
  const normalized = text.trim().replace(/^["'`]+|["'`.!]+$/g, '').trim();
  return normalized === NO_SPEECH_SENTINEL;
}

function extractGenerateContentText(payload: GenerateContentResponsePayload): string {
  const candidates = Array.isArray(payload.candidates) ? payload.candidates : [];
  for (const candidate of candidates) {
    const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    const textChunks = parts
      .filter((part) => !part?.thought && typeof part?.text === 'string')
      .map((part) => part.text as string);
    if (textChunks.length > 0) {
      return textChunks.join('').trim();
    }
  }
  return '';
}

export async function testGeminiConnection(params: {
  apiKey: string;
  model: AppSettings['model'];
  signal?: AbortSignal;
}): Promise<ConnectionTestResult> {
  const apiKey = cleanApiKey(params.apiKey).trim();
  const model = sanitizeModel(params.model);
  const startedAt = performance.now();

  if (!apiKey) {
    return {
      ok: false,
      model,
      latencyMs: 0,
      message: 'Please paste your Gemini API key above before testing.',
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      model,
      latencyMs: Math.round(performance.now() - startedAt),
      message: 'OfflineError: Device reports navigator.onLine === false.',
    };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const { response, rawBody } = await fetchTextWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: 'Reply with OK' }],
            },
          ],
        }),
      },
      params.signal,
      FETCH_TIMEOUT_MS
    );

    const latencyMs = Math.round(performance.now() - startedAt);
    let data: GenerateContentResponsePayload = {};
    let parsedJsonOk = false;
    if (rawBody) {
      try {
        data = JSON.parse(rawBody) as GenerateContentResponsePayload;
        parsedJsonOk = true;
      } catch {
        // Non-JSON response body
      }
    }

    if (!response.ok) {
      const httpStatusLabel = `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`;
      const apiErrorStatus = data?.error?.status ? ` [${data.error.status}]` : '';
      const rawDetail = data?.error?.message
        ? redactKeyFromText(data.error.message, apiKey)
        : rawBody
          ? redactKeyFromText(rawBody.trim().slice(0, 320), apiKey)
          : 'Empty error response body';
      return {
        ok: false,
        status: response.status,
        model,
        latencyMs,
        message: `${httpStatusLabel}${apiErrorStatus}: ${rawDetail}`,
      };
    }

    if (!rawBody || !parsedJsonOk) {
      return {
        ok: false,
        status: response.status,
        model,
        latencyMs,
        message: `HTTP ${response.status}: Invalid or empty JSON body (${redactKeyFromText(rawBody.trim().slice(0, 200), apiKey) || 'empty'})`,
      };
    }

    const reply = extractGenerateContentText(data);
    return {
      ok: true,
      status: response.status,
      model,
      latencyMs,
      message: reply ? `Reply: "${reply}"` : 'Connected (HTTP 200, empty text part)',
    };
  } catch (err) {
    if (params.signal?.aborted) {
      throw err;
    }
    const latencyMs = Math.round(performance.now() - startedAt);
    const { status, formatted } = formatCaughtError(err, apiKey);
    return {
      ok: false,
      status,
      model,
      latencyMs,
      message: formatted,
    };
  }
}

export async function transcribeAndCleanAudio(params: {
  audioBlob: Blob;
  rawMimeType: string;
  mode: OutputMode;
  settings: AppSettings;
  signal?: AbortSignal;
}): Promise<string> {
  const { audioBlob, rawMimeType, mode, settings, signal } = params;
  const apiKey = cleanApiKey(settings.apiKey).trim();
  const model = sanitizeModel(settings.model);

  if (!apiKey) {
    throw new FlowVoiceException({
      code: 'MISSING_API_KEY',
      title: 'Gemini API Key Required',
      message: 'Add your Google AI Studio API key in Settings to start dictating.',
      action: 'open_settings',
    });
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new FlowVoiceException({
      code: 'NETWORK_ERROR',
      title: 'Offline (navigator.onLine = false)',
      message: 'Your device reports no active internet connection. Reconnect and try again.',
    });
  }

  if (audioBlob.size > MAX_INLINE_AUDIO_BYTES) {
    throw new FlowVoiceException({
      code: 'API_ERROR',
      title: 'Audio Clip Too Large',
      message: `Recorded clip is ${(audioBlob.size / (1024 * 1024)).toFixed(1)} MB (max 15 MB per single request). Dictate shorter segments with Append mode enabled.`,
    });
  }

  let base64Audio: string;
  try {
    base64Audio = await blobToBase64(audioBlob);
  } catch (err) {
    throw new FlowVoiceException({
      code: 'API_ERROR',
      title: 'Audio Encoding Error',
      message:
        err instanceof Error
          ? `${err.name}: ${err.message}`
          : 'Failed to encode recorded audio clip.',
    });
  }

  const normalizedMime = normalizeGeminiAudioMime(rawMimeType || audioBlob.type);

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  let response: Response;
  let rawBody: string;
  try {
    const result = await fetchTextWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: buildSystemInstruction(mode, settings) }],
          },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType: normalizedMime,
                    data: base64Audio,
                  },
                },
                {
                  text: buildUserTurnDirective(mode, settings.targetLanguage),
                },
              ],
            },
          ],
        }),
      },
      signal,
      FETCH_TIMEOUT_MS
    );
    response = result.response;
    rawBody = result.rawBody;
  } catch (err) {
    if (signal?.aborted) {
      throw err;
    }

    const { name, status, formatted } = formatCaughtError(err, apiKey);

    throw new FlowVoiceException({
      code: 'NETWORK_ERROR',
      title: status ? `${name} (HTTP ${status})` : name,
      message: formatted,
      details: `Model: ${model} · MIME: ${normalizedMime} (${Math.round(audioBlob.size / 1024)} KB)`,
    });
  }

  let data: GenerateContentResponsePayload = {};
  let parsedJsonOk = false;
  if (rawBody) {
    try {
      data = JSON.parse(rawBody) as GenerateContentResponsePayload;
      parsedJsonOk = true;
    } catch {
      // Non-JSON response body; rawBody will be surfaced below
    }
  }

  if (!response.ok) {
    const httpStatusLabel = `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`;
    const apiErrorStatus = data?.error?.status ? ` [${data.error.status}]` : '';
    const rawServerDetail = data?.error?.message
      ? redactKeyFromText(data.error.message, apiKey)
      : rawBody
        ? redactKeyFromText(rawBody.trim().slice(0, 320), apiKey)
        : 'Empty error response body';
    const fullDiagnosticMessage = `${httpStatusLabel}${apiErrorStatus}: ${rawServerDetail}`;
    const lowerMsg = fullDiagnosticMessage.toLowerCase();

    if (
      response.status === 400 &&
      (lowerMsg.includes('api key') || lowerMsg.includes('api_key_invalid'))
    ) {
      throw new FlowVoiceException({
        code: 'INVALID_API_KEY',
        title: `Invalid API Key (${httpStatusLabel})`,
        message: fullDiagnosticMessage,
        action: 'open_settings',
      });
    }

    if (
      response.status === 401 ||
      response.status === 403 ||
      lowerMsg.includes('api key') ||
      lowerMsg.includes('api_key') ||
      lowerMsg.includes('unauthenticated') ||
      lowerMsg.includes('permission_denied')
    ) {
      throw new FlowVoiceException({
        code: 'INVALID_API_KEY',
        title: `Authentication Error (${httpStatusLabel})`,
        message: fullDiagnosticMessage,
        action: 'open_settings',
      });
    }

    if (response.status === 429 || lowerMsg.includes('quota') || lowerMsg.includes('resource_exhausted')) {
      throw new FlowVoiceException({
        code: 'RATE_LIMITED',
        title: `Quota / Rate Limit (${httpStatusLabel})`,
        message: fullDiagnosticMessage,
        details:
          model === 'gemini-3.5-flash-lite'
            ? 'Tip: Wait a moment and try again, or check your Google AI Studio quota.'
            : 'Tip: You can switch to Gemini 3.5 Flash-Lite in Settings for higher free-tier quota.',
        action: 'open_settings',
      });
    }

    throw new FlowVoiceException({
      code: 'API_ERROR',
      title: `Gemini API Error (${httpStatusLabel})`,
      message: fullDiagnosticMessage,
      details: `Model: ${model} · MIME: ${normalizedMime}`,
    });
  }

  if (!rawBody || !parsedJsonOk) {
    throw new FlowVoiceException({
      code: 'API_ERROR',
      title: `Invalid API Response (HTTP ${response.status})`,
      message: rawBody
        ? redactKeyFromText(rawBody.trim().slice(0, 320), apiKey)
        : 'Gemini returned an empty HTTP 200 response body.',
      details: `Model: ${model} · MIME: ${normalizedMime}`,
    });
  }

  if (data.promptFeedback?.blockReason) {
    throw new FlowVoiceException({
      code: 'API_ERROR',
      title: `Blocked (${data.promptFeedback.blockReason})`,
      message: redactKeyFromText(
        data.promptFeedback.blockReasonMessage ||
          `Gemini blocked the response with reason: ${data.promptFeedback.blockReason}`,
        apiKey
      ),
    });
  }

  const cleanedText = extractGenerateContentText(data);

  if (!cleanedText) {
    const candidates = Array.isArray(data.candidates) ? data.candidates : [];
    const primaryFinishReason = candidates.find((c) => Boolean(c?.finishReason))?.finishReason;
    const primaryFinishMessage = candidates.find((c) => Boolean(c?.finishMessage))?.finishMessage;

    if (
      primaryFinishReason &&
      primaryFinishReason !== 'STOP' &&
      primaryFinishReason !== 'FINISH_REASON_UNSPECIFIED'
    ) {
      throw new FlowVoiceException({
        code: 'API_ERROR',
        title: `Generation Stopped (${primaryFinishReason})`,
        message: redactKeyFromText(
          primaryFinishMessage ||
            `Gemini stopped generating output with finishReason: ${primaryFinishReason}.`,
          apiKey
        ),
        details: `Model: ${model} · MIME: ${normalizedMime}`,
      });
    }

    if (candidates.length === 0) {
      throw new FlowVoiceException({
        code: 'API_ERROR',
        title: `Empty API Response (HTTP ${response.status})`,
        message: 'Gemini returned HTTP 200 with zero candidates in the response payload.',
        details: `Model: ${model} · MIME: ${normalizedMime}`,
      });
    }

    throw new FlowVoiceException({
      code: 'NO_SPEECH',
      title: 'No Speech Detected',
      message: 'We couldn’t hear clear speech in that clip. Speak closer to the mic and try again.',
    });
  }

  if (isNoSpeechSentinel(cleanedText)) {
    throw new FlowVoiceException({
      code: 'NO_SPEECH',
      title: 'No Speech Detected',
      message: 'We couldn’t hear clear speech in that clip. Speak closer to the mic and try again.',
    });
  }

  return cleanedText;
}
