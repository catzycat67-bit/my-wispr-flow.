const RECORDER_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/aac',
] as const;

/**
 * Detects the best supported MediaRecorder MIME type across Android Chrome,
 * desktop browsers, and iOS Safari.
 */
export function detectSupportedRecorderMime(): string {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return '';
  }

  for (const candidate of RECORDER_MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore browser quirks on unsupported codec strings
    }
  }

  return '';
}

/**
 * Normalizes browser MediaRecorder MIME strings (such as Chrome's
 * "audio/webm;codecs=opus" or iOS Safari's "audio/mp4") to clean base
 * MIME types ("audio/webm", "audio/mp4", etc.) accepted by Gemini inlineData.
 */
export function normalizeGeminiAudioMime(rawMime: string): string {
  const base = (rawMime || '').split(';')[0].trim().toLowerCase();

  if (
    base === 'audio/x-m4a' ||
    base === 'audio/m4a' ||
    base === 'audio/mp4a-latm' ||
    base === 'video/mp4'
  ) {
    return 'audio/mp4';
  }
  if (base === 'video/webm') {
    return 'audio/webm';
  }
  if (base === 'audio/x-wav' || base === 'audio/wave') {
    return 'audio/wav';
  }
  if (base === 'audio/mpeg3' || base === 'audio/x-mpeg-3') {
    return 'audio/mp3';
  }

  return base || 'audio/webm';
}

/**
 * Encodes a recorded audio Blob into a raw Base64 payload (without the
 * data:...;base64, prefix) using the browser's native FileReader (with an
 * ArrayBuffer fallback for Worker/Node runtimes lacking FileReader).
 */
export async function blobToBase64(blob: Blob): Promise<string> {
  if (typeof FileReader === 'undefined') {
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Failed to encode audio blob.'));
        return;
      }
      const commaIndex = reader.result.indexOf(',');
      resolve(commaIndex >= 0 ? reader.result.slice(commaIndex + 1) : reader.result);
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('Failed to read recorded audio.'));
    };
    reader.readAsDataURL(blob);
  });
}
