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

function redactKeyFromText(text: string): string {
  return text.replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED]');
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

  const base64Audio = await blobToBase64(audioBlob);
  const normalizedMime = normalizeGeminiAudioMime(rawMimeType || audioBlob.type);

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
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
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }

    const underlying = redactKeyFromText(
      err instanceof Error ? `${err.name}: ${err.message}` : String(err)
    );

    throw new FlowVoiceException({
      code: 'NETWORK_ERROR',
      title: 'Network / Fetch Error',
      message: underlying,
      details: `Model: ${model} · MIME: ${normalizedMime} (${Math.round(audioBlob.size / 1024)} KB)`,
    });
  }

  const rawBody = await response.text();
  let data: GenerateContentResponsePayload = {};
  if (rawBody) {
    try {
      data = JSON.parse(rawBody) as GenerateContentResponsePayload;
    } catch {
      // Non-JSON response body; rawBody will be surfaced below
    }
  }

  if (!response.ok) {
    const httpStatusLabel = `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`;
    const apiErrorStatus = data?.error?.status ? ` [${data.error.status}]` : '';
    const rawServerDetail =
      data?.error?.message ||
      (rawBody ? redactKeyFromText(rawBody.trim().slice(0, 320)) : 'Empty error response body');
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
        details: 'Tip: You can switch to Gemini 2.5 Flash-Lite in Settings for higher free-tier quota.',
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

  if (data.promptFeedback?.blockReason) {
    throw new FlowVoiceException({
      code: 'API_ERROR',
      title: `Blocked (${data.promptFeedback.blockReason})`,
      message:
        data.promptFeedback.blockReasonMessage ||
        `Gemini blocked the response with reason: ${data.promptFeedback.blockReason}`,
    });
  }

  const cleanedText = extractGenerateContentText(data);

  if (!cleanedText || cleanedText === NO_SPEECH_SENTINEL || cleanedText.includes(NO_SPEECH_SENTINEL)) {
    throw new FlowVoiceException({
      code: 'NO_SPEECH',
      title: 'No Speech Detected',
      message: 'We couldn’t hear clear speech in that clip. Speak closer to the mic and try again.',
    });
  }

  return cleanedText;
}
