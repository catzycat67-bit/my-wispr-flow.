import { Loader2, Mic, Square, X } from 'lucide-react';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { RecorderState } from '../hooks/useAudioRecorder';

interface MicDockProps {
  recorderState: RecorderState;
  isProcessing: boolean;
  durationMs: number;
  waveformBars: number[];
  hasApiKey: boolean;
  onStart: () => void;
  onStop: () => void;
  onCancel: () => void;
  onRequireApiKey: () => void;
}

const HOLD_THRESHOLD_MS = 280;

function formatTimer(ms: number): string {
  const totalTenths = Math.floor(ms / 100);
  const tenths = totalTenths % 10;
  const totalSeconds = Math.floor(totalTenths / 10);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

export function MicDock({
  recorderState,
  isProcessing,
  durationMs,
  waveformBars,
  hasApiKey,
  onStart,
  onStop,
  onCancel,
  onRequireApiKey,
}: MicDockProps) {
  const [isHolding, setIsHolding] = useState(false);
  const pressActiveRef = useRef(false);
  const isHoldingRef = useRef(false);
  const holdTimerRef = useRef<number | null>(null);
  const lastPointerOrKeyTsRef = useRef<number>(0);

  const isRecording = recorderState === 'recording';
  const isRequesting = recorderState === 'requesting_permission';

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (isRecording) {
      // Only start push-to-hold timer once recording has actually begun AND finger is still pressed
      if (pressActiveRef.current) {
        clearHoldTimer();
        holdTimerRef.current = window.setTimeout(() => {
          if (pressActiveRef.current) {
            isHoldingRef.current = true;
            setIsHolding(true);
          }
        }, HOLD_THRESHOLD_MS);
      }
      return () => clearHoldTimer();
    }

    if (!isRequesting) {
      clearHoldTimer();
      pressActiveRef.current = false;
      isHoldingRef.current = false;
    }
  }, [isRecording, isRequesting]);

  const activeHolding = isRecording && isHolding;

  useEffect(() => {
    return () => clearHoldTimer();
  }, []);

  const handlePointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    lastPointerOrKeyTsRef.current = performance.now();
    e.preventDefault();

    if (isProcessing || isRequesting) return;

    if (!hasApiKey && !isRecording) {
      onRequireApiKey();
      return;
    }

    // If already latched in Tap-to-Dictate mode, pressing stops immediately
    if (isRecording) {
      clearHoldTimer();
      pressActiveRef.current = false;
      isHoldingRef.current = false;
      setIsHolding(false);
      onStop();
      return;
    }

    // Starting a new recording: track pointer down; hold timer begins once getUserMedia starts recording
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable on synthetic events
    }

    pressActiveRef.current = true;
    isHoldingRef.current = false;
    setIsHolding(false);
    clearHoldTimer();

    onStart();
  };

  const handlePointerUpOrCancel = (e: ReactPointerEvent<HTMLButtonElement>) => {
    lastPointerOrKeyTsRef.current = performance.now();
    clearHoldTimer();
    if (!pressActiveRef.current) return;
    pressActiveRef.current = false;

    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    if (isHoldingRef.current) {
      isHoldingRef.current = false;
      setIsHolding(false);
      onStop();
    }
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (e.repeat) return;
    lastPointerOrKeyTsRef.current = performance.now();
    if (isProcessing || isRequesting) return;
    if (!hasApiKey && !isRecording) {
      onRequireApiKey();
      return;
    }
    if (isRecording) {
      onStop();
    } else {
      onStart();
    }
  };

  const handleClick = () => {
    // Deduplicate browser-synthesized click following pointerdown/pointerup or Space/Enter keydown
    if (performance.now() - lastPointerOrKeyTsRef.current < 350) return;
    if (isProcessing || isRequesting) return;
    if (!hasApiKey && !isRecording) {
      onRequireApiKey();
      return;
    }
    if (isRecording) {
      onStop();
    } else {
      onStart();
    }
  };

  let statusLabel = 'Tap or hold to dictate';
  if (!hasApiKey) {
    statusLabel = 'Tap mic to set up Gemini key';
  } else if (isRequesting) {
    statusLabel = 'Allow microphone access...';
  } else if (isProcessing) {
    statusLabel = 'Cleaning & formatting speech...';
  } else if (isRecording) {
    statusLabel = activeHolding ? 'Release thumb to finish' : 'Listening · Tap mic to finish';
  }

  return (
    <div className="flex w-full flex-col items-center gap-2.5">
      {/* Live Audio Waveform & Timer Strip */}
      <div
        aria-live="polite"
        className={`flex h-10 w-full max-w-sm items-center justify-between gap-3 rounded-2xl border px-3.5 transition-all duration-200 ${
          isRecording
            ? 'border-signal-amber/45 bg-obsidian-900 opacity-100 shadow-sm'
            : isProcessing
              ? 'border-obsidian-700 bg-obsidian-900/90 opacity-100'
              : 'border-obsidian-800/70 bg-obsidian-900/45 opacity-85'
        }`}
      >
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              isRecording
                ? 'animate-pulse bg-signal-amber'
                : isProcessing
                  ? 'animate-pulse bg-ink-200'
                  : 'bg-ink-500'
            }`}
          />
          <span className="font-mono text-xs font-medium tabular-nums text-ink-200">
            {isRecording ? formatTimer(durationMs) : isProcessing ? 'AI...' : '00:00.0'}
          </span>
        </div>

        {/* 20-bar frequency waveform */}
        <div
          id="live-waveform"
          aria-hidden="true"
          className="flex h-6 flex-1 items-center justify-center gap-[3px]"
        >
          {waveformBars.map((amp, idx) => {
            const heightPx = isRecording
              ? Math.max(4, Math.round(amp * 22))
              : isProcessing
                ? 6 + ((idx * 5) % 8)
                : 4;

            return (
              <span
                key={idx}
                style={{ height: `${heightPx}px` }}
                className={`w-[3px] rounded-full transition-[height] duration-75 ${
                  isRecording
                    ? 'bg-signal-amber'
                    : isProcessing
                      ? 'animate-pulse bg-ink-400'
                      : 'bg-obsidian-700'
                }`}
              />
            );
          })}
        </div>

        <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-ink-400">
          {isRecording ? (activeHolding ? 'HOLD' : 'LIVE') : isProcessing ? 'CLEAN' : 'READY'}
        </span>
      </div>

      {/* Primary Thumb-Friendly Mic Control Row */}
      <div className="relative flex w-full items-center justify-center py-0.5">
        {isRecording && (
          <button
            id="cancel-recording-btn"
            type="button"
            onClick={onCancel}
            aria-label="Cancel recording"
            className="absolute left-4 inline-flex h-10 items-center gap-1 rounded-full border border-obsidian-700 bg-obsidian-900 px-3 text-xs font-medium text-ink-400 transition-colors hover:border-obsidian-600 hover:text-ink-100 active:scale-95 sm:left-12"
          >
            <X className="h-3.5 w-3.5" />
            Cancel
          </button>
        )}

        <button
          id="mic-record-btn"
          type="button"
          disabled={isProcessing}
          aria-disabled={isProcessing || isRequesting}
          aria-busy={isProcessing || isRequesting}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onKeyDown={handleKeyDown}
          onClick={handleClick}
          onContextMenu={(e) => e.preventDefault()}
          aria-label={
            isRecording
              ? 'Stop dictation'
              : isProcessing
                ? 'Processing dictation'
                : isRequesting
                  ? 'Requesting microphone permission'
                  : 'Tap or hold to dictate'
          }
          className={`group relative flex h-18 w-18 touch-none select-none items-center justify-center rounded-full border transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-200 ${
            isRecording
              ? 'scale-105 border-signal-amber bg-signal-amber text-obsidian-950 shadow-[0_0_28px_rgba(242,101,56,0.36)]'
              : isProcessing || isRequesting
                ? 'cursor-wait border-obsidian-700 bg-obsidian-850 text-ink-400'
                : 'border-obsidian-600/90 bg-ink-100 text-obsidian-950 shadow-[0_8px_24px_rgba(0,0,0,0.55)] hover:bg-white active:scale-95'
          }`}
        >
          {isProcessing || isRequesting ? (
            <Loader2 className="h-7 w-7 animate-spin" />
          ) : isRecording ? (
            <Square className="h-6 w-6 fill-current" />
          ) : (
            <Mic className="h-7 w-7 stroke-[2.2]" />
          )}
        </button>
      </div>

      <p className="text-center text-[11px] font-medium tracking-wide text-ink-400">
        {statusLabel}
      </p>
    </div>
  );
}
