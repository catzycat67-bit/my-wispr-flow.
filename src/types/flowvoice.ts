export type OutputMode = 'clean' | 'message' | 'email' | 'bullets' | 'translate';

export type GeminiModelId =
  | 'gemini-helium'
  | 'gemini-3.5-flash-lite'
  | 'gemini-4-neon'
  | 'gemini-4-carbon';

export interface OutputModeMeta {
  id: OutputMode;
  label: string;
  description: string;
  placeholder: string;
}

export const OUTPUT_MODES: OutputModeMeta[] = [
  {
    id: 'clean',
    label: 'Clean',
    description: 'Polished dictation with filler words and self-corrections removed',
    placeholder: 'Tap or hold the mic below to dictate clean, ready-to-paste text...',
  },
  {
    id: 'message',
    label: 'Message',
    description: 'Casual, concise phrasing for WhatsApp, SMS, Slack, and DMs',
    placeholder: 'Speak naturally — FlowVoice will turn it into a crisp, casual message...',
  },
  {
    id: 'email',
    label: 'Email',
    description: 'Structured professional email with greeting and sign-off',
    placeholder: 'Ramble your thoughts — FlowVoice will format a clean, professional email...',
  },
  {
    id: 'bullets',
    label: 'Bullets',
    description: 'Distills spoken thoughts into crisp, scannable bullet points',
    placeholder: 'Brain-dump ideas — FlowVoice will organize them into sharp bullet points...',
  },
  {
    id: 'translate',
    label: 'Translate',
    description: 'Speak in any language and output clean text in your target language',
    placeholder: 'Speak in any language — FlowVoice will translate and polish in one step...',
  },
];

export interface GeminiModelOption {
  id: GeminiModelId;
  label: string;
  badge: string;
  description: string;
}

export const GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    badge: 'Default · Fast',
    description: 'Fast, high-accuracy daily driver with minimal-thinking low latency.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    badge: 'Ultra-Light',
    description: 'Lowest cost and fastest throughput for quick short voice notes.',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    badge: 'Frontier · Paid',
    description: 'Frontier intelligence for nuanced professional writing and translation.',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    badge: 'Deepest · Paid',
    description: 'Maximum reasoning accuracy for dense technical dictation.',
  },
];

export const TARGET_LANGUAGES: string[] = [
  'English',
  'Spanish',
  'French',
  'German',
  'Portuguese',
  'Arabic',
  'Hindi',
  'Japanese',
  'Chinese (Simplified)',
  'Korean',
  'Italian',
  'Dutch',
  'Yoruba',
  'Hausa',
  'Igbo',
];

export interface AppSettings {
  apiKey: string;
  model: GeminiModelId;
  autoCopy: boolean;
  customDictionary: string;
  targetLanguage: string;
}

export interface HistoryItem {
  id: string;
  text: string;
  mode: OutputMode;
  targetLanguage?: string;
  createdAt: number;
  durationMs: number;
  model: GeminiModelId;
}

export type FlowVoiceErrorCode =
  | 'PERMISSION_DENIED'
  | 'NO_MIC'
  | 'UNSUPPORTED_BROWSER'
  | 'TOO_SHORT'
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'NO_SPEECH'
  | 'API_ERROR';

export interface FlowVoiceAppError {
  code: FlowVoiceErrorCode;
  title: string;
  message: string;
  action?: 'open_settings';
}

export class FlowVoiceException extends Error {
  public readonly appError: FlowVoiceAppError;

  constructor(appError: FlowVoiceAppError) {
    super(appError.message);
    this.name = 'FlowVoiceException';
    this.appError = appError;
  }
}
