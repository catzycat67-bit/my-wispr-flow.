import {
  type AppSettings,
  GEMINI_MODELS,
  type GeminiModelId,
  type HistoryItem,
} from '../types/flowvoice';

const SETTINGS_KEY = 'flowvoice_settings_v1';
const HISTORY_KEY = 'flowvoice_history_v1';
const APPEND_MODE_KEY = 'flowvoice_append_mode_v1';
const MAX_HISTORY_ITEMS = 200;

export const DEFAULT_SETTINGS: AppSettings = {
  apiKey: '',
  model: 'gemini-3.5-flash-lite',
  autoCopy: true,
  customDictionary: '',
  targetLanguage: 'English',
};

const VALID_MODELS = new Set<string>(GEMINI_MODELS.map((m) => m.id));

export function cleanApiKey(rawKey: string): string {
  return rawKey.replace(/[\r\n]+/g, '').trim();
}

/**
 * Returns a supported model ID. Any legacy saved value (e.g. `gemini-2.5-flash`,
 * `gemini-2.5-flash-lite`) or unknown value resets to `gemini-3.5-flash-lite`.
 */
export function sanitizeModel(rawModel: unknown): GeminiModelId {
  if (typeof rawModel === 'string' && VALID_MODELS.has(rawModel)) {
    return rawModel as GeminiModelId;
  }
  return 'gemini-3.5-flash-lite';
}

export function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const sanitizedModel = sanitizeModel(parsed.model);

    const resolved: AppSettings = {
      apiKey:
        typeof parsed.apiKey === 'string'
          ? cleanApiKey(parsed.apiKey)
          : DEFAULT_SETTINGS.apiKey,
      model: sanitizedModel,
      autoCopy:
        typeof parsed.autoCopy === 'boolean' ? parsed.autoCopy : DEFAULT_SETTINGS.autoCopy,
      customDictionary:
        typeof parsed.customDictionary === 'string'
          ? parsed.customDictionary
          : DEFAULT_SETTINGS.customDictionary,
      targetLanguage:
        typeof parsed.targetLanguage === 'string' && parsed.targetLanguage.trim()
          ? parsed.targetLanguage.trim()
          : DEFAULT_SETTINGS.targetLanguage,
    };

    if (parsed.model !== sanitizedModel) {
      saveSettings(resolved);
    }

    return resolved;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    const sanitized: AppSettings = {
      ...settings,
      apiKey: cleanApiKey(settings.apiKey),
      model: sanitizeModel(settings.model),
    };
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors in private browsing modes
  }
}

export function loadHistory(): HistoryItem[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is HistoryItem =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.text === 'string' &&
        typeof item.createdAt === 'number'
    );
  } catch {
    return [];
  }
}

export function saveHistory(items: HistoryItem[]): HistoryItem[] {
  const trimmed = items.slice(0, MAX_HISTORY_ITEMS);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
  return trimmed;
}

export function loadAppendMode(): boolean {
  try {
    return window.localStorage.getItem(APPEND_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveAppendMode(append: boolean): void {
  try {
    window.localStorage.setItem(APPEND_MODE_KEY, append ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors
  }
}
