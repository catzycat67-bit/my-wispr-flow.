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

const INTERACTIONS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1/interactions';
const API_REVISION = '2026-05-20';

interface InteractionContentPart {
  type?: string;
  text?: string;
}

interface InteractionStep {
  type?: string;
  content?: InteractionContentPart[];
}

interface InteractionResponsePayload {
  id?: string;
  status?: string;
  output_text?: string | null;
  steps?: InteractionStep[];
  error?: {
    code?: number | string;
    message?: string;
    status?: string;
  };
}

function extractInteractionText(payload: InteractionResponsePayload): string {
  if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
    return payload.output_text.trim();
  }

  const steps = Array.isArray(payload.steps) ? payload.steps : [];
  const trailingTextParts: string[] = [];

  for (let i = steps.length - 1; i >= 0; i -= 1) {
    const step = steps[i];
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      const stepTexts = step.content
        .filter((part) => part?.type === 'text' && typeof part.text === 'string')
        .map((part) => part.text as string);
      if (stepTexts.length > 0) {
        trailingTextParts.unshift(stepTexts.join(''));
      }
      break;
    }
  }

  return trailingTextParts.join('\n').trim();
}

export async function transcribeAndCleanAudio(params: {
  audioBlob: Blob;
  rawMimeType: string;
  mode: OutputMode;
  settings: AppSettings;
  signal?: AbortSignal;
}): Promise<string> {
  const { audioBlob, rawMimeType, mode, settings, signal } = params;
  const apiKey = settings.apiKey.trim();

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
      title: 'You’re Offline',
      message: 'Check your internet connection and try dictating again.',
    });
  }

  const base64Audio = await blobToBase64(audioBlob);
  const normalizedMime = normalizeGeminiAudioMime(rawMimeType || audioBlob.type);

  const thinkingLevel =
    settings.model === 'gemini-helium' || settings.model === 'gemini-3.5-flash-lite'
      ? 'minimal'
      : 'low';

  let response: Response;
  try {
    response = await fetch(INTERACTIONS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
        'Api-Revision': API_REVISION,
      },
      body: JSON.stringify({
        model: settings.model,
        store: false,
        system_instruction: buildSystemInstruction(mode, settings),
        generation_config: {
          thinking_level: thinkingLevel,
        },
        input: [
          {
            type: 'audio',
            data: base64Audio,
            mime_type: normalizedMime,
          },
          {
            type: 'text',
            text: buildUserTurnDirective(mode, settings.targetLanguage),
          },
        ],
      }),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new FlowVoiceException({
      code: 'NETWORK_ERROR',
      title: 'Network Request Failed',
      message:
        'Could not reach the Gemini API. Please check your connection or firewall and try again.',
    });
  }

  let data: InteractionResponsePayload = {};
  try {
    data = (await response.json()) as InteractionResponsePayload;
  } catch {
    // Handle non-JSON error bodies gracefully below
  }

  if (!response.ok) {
    const serverMessage = data?.error?.message || `HTTP ${response.status}`;
    const lowerMsg = serverMessage.toLowerCase();

    if (
      response.status === 401 ||
      response.status === 403 ||
      lowerMsg.includes('api key') ||
      lowerMsg.includes('api_key') ||
      lowerMsg.includes('unauthenticated') ||
      lowerMsg.includes('permission denied')
    ) {
      throw new FlowVoiceException({
        code: 'INVALID_API_KEY',
        title: 'Invalid or Restricted API Key',
        message: `${serverMessage}. Verify your Google AI Studio key (or model tier access) in Settings.`,
        action: 'open_settings',
      });
    }

    if (response.status === 429 || lowerMsg.includes('quota') || lowerMsg.includes('rate')) {
      throw new FlowVoiceException({
        code: 'RATE_LIMITED',
        title: 'Rate Limit or Quota Reached',
        message:
          'Your Gemini API key hit a rate or quota limit. Wait a few seconds or switch to Gemini 3.5 Flash-Lite in Settings.',
        action: 'open_settings',
      });
    }

    throw new FlowVoiceException({
      code: 'API_ERROR',
      title: 'Transcription Error',
      message: serverMessage,
    });
  }

  const cleanedText = extractInteractionText(data);

  if (!cleanedText || cleanedText === NO_SPEECH_SENTINEL || cleanedText.includes(NO_SPEECH_SENTINEL)) {
    throw new FlowVoiceException({
      code: 'NO_SPEECH',
      title: 'No Speech Detected',
      message: 'We couldn’t hear clear speech in that clip. Speak closer to the mic and try again.',
    });
  }

  return cleanedText;
}
