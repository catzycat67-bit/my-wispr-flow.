import { useCallback, useRef, useState } from 'react';
import { ErrorBanner } from './components/ErrorBanner';
import { Header } from './components/Header';
import { HistoryDrawer } from './components/HistoryDrawer';
import { MicDock } from './components/MicDock';
import { ModeSelector } from './components/ModeSelector';
import { OnboardingBanner } from './components/OnboardingBanner';
import { OutputWorkspace } from './components/OutputWorkspace';
import { SettingsModal } from './components/SettingsModal';
import { Toast } from './components/Toast';
import { useAudioRecorder } from './hooks/useAudioRecorder';
import { transcribeAndCleanAudio } from './lib/gemini';
import {
  loadAppendMode,
  loadHistory,
  loadSettings,
  saveAppendMode,
  saveHistory,
  saveSettings,
} from './lib/storage';
import {
  type AppSettings,
  type FlowVoiceAppError,
  FlowVoiceException,
  type HistoryItem,
  type OutputMode,
} from './types/flowvoice';

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [appendMode, setAppendMode] = useState<boolean>(() => loadAppendMode());
  const [activeMode, setActiveMode] = useState<OutputMode>('clean');
  const [editorText, setEditorText] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [appError, setAppError] = useState<FlowVoiceAppError | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [needsManualCopyFallback, setNeedsManualCopyFallback] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);

  const toastTimerRef = useRef<number | null>(null);

  const {
    recorderState,
    durationMs,
    waveformBars,
    startRecording,
    stopRecording,
    cancelRecording,
  } = useAudioRecorder();

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMessage(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  const copyTextToClipboard = useCallback(
    async (value: string, toastLabel = 'Copied to clipboard'): Promise<boolean> => {
      if (!value.trim()) return false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(value);
          setNeedsManualCopyFallback(false);
          showToast(toastLabel);
          return true;
        }
      } catch {
        // Fallback for older browsers or mobile Safari async gesture restrictions
      }

      try {
        const temp = document.createElement('textarea');
        temp.value = value;
        temp.setAttribute('readonly', 'true');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        temp.style.pointerEvents = 'none';
        document.body.appendChild(temp);
        temp.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(temp);
        if (copied) {
          setNeedsManualCopyFallback(false);
          showToast(toastLabel);
          return true;
        }
      } catch {
        // Ignore fallback failure
      }

      return false;
    },
    [showToast]
  );

  const handleUpdateSettings = useCallback(
    (next: AppSettings) => {
      setSettings(next);
      saveSettings(next);
      if (next.apiKey.trim()) {
        setAppError((prev) =>
          prev?.code === 'MISSING_API_KEY' || prev?.code === 'INVALID_API_KEY' ? null : prev
        );
      }
      showToast('Settings saved locally');
    },
    [showToast]
  );

  const handleSaveOnboardingKey = useCallback(
    (apiKey: string) => {
      const next: AppSettings = { ...settings, apiKey };
      setSettings(next);
      saveSettings(next);
      setAppError(null);
      showToast('API key saved — ready to dictate');
    },
    [settings, showToast]
  );

  const handleToggleAppendMode = useCallback(() => {
    setAppendMode((prev) => {
      const next = !prev;
      saveAppendMode(next);
      return next;
    });
  }, []);

  const handleStartDictation = useCallback(async () => {
    setAppError(null);
    setNeedsManualCopyFallback(false);
    try {
      await startRecording();
    } catch (err) {
      if (err instanceof FlowVoiceException) {
        setAppError(err.appError);
      } else {
        setAppError({
          code: 'NO_MIC',
          title: 'Recording Failed',
          message: 'Unable to start audio capture on this device.',
        });
      }
    }
  }, [startRecording]);

  const handleStopDictation = useCallback(async () => {
    let recorded;
    try {
      recorded = await stopRecording();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (err instanceof FlowVoiceException) {
        setAppError(err.appError);
      }
      return;
    }

    setIsProcessing(true);
    setAppError(null);

    try {
      const cleaned = await transcribeAndCleanAudio({
        audioBlob: recorded.blob,
        rawMimeType: recorded.mimeType,
        mode: activeMode,
        settings,
      });

      const nextEditorText =
        appendMode && editorText.trim()
          ? `${editorText.trimEnd()}\n\n${cleaned}`
          : cleaned;

      setEditorText(nextEditorText);

      const newItem: HistoryItem = {
        id:
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        text: cleaned,
        mode: activeMode,
        targetLanguage: activeMode === 'translate' ? settings.targetLanguage : undefined,
        createdAt: Date.now(),
        durationMs: recorded.durationMs,
        model: settings.model,
      };

      setHistory((prev) => saveHistory([newItem, ...prev]));

      if (settings.autoCopy) {
        const copied = await copyTextToClipboard(nextEditorText, 'Copied!');
        if (!copied) {
          setNeedsManualCopyFallback(true);
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (err instanceof FlowVoiceException) {
        setAppError(err.appError);
      } else {
        setAppError({
          code: 'API_ERROR',
          title: 'Unexpected Error',
          message:
            err instanceof Error
              ? `${err.name}: ${err.message}`
              : String(err || 'Something went wrong while transcribing.'),
        });
      }
    } finally {
      setIsProcessing(false);
    }
  }, [
    stopRecording,
    activeMode,
    settings,
    appendMode,
    editorText,
    copyTextToClipboard,
  ]);

  const handleCancelDictation = useCallback(() => {
    cancelRecording();
    showToast('Recording discarded');
  }, [cancelRecording, showToast]);

  const handleDeleteHistoryItem = useCallback((id: string) => {
    setHistory((prev) => saveHistory(prev.filter((item) => item.id !== id)));
  }, []);

  const handleClearAllHistory = useCallback(() => {
    setHistory(saveHistory([]));
    showToast('History cleared');
  }, [showToast]);

  const handleLoadHistoryToEditor = useCallback((item: HistoryItem) => {
    setEditorText(item.text);
    setActiveMode(item.mode);
    setNeedsManualCopyFallback(false);
  }, []);

  const handleSaveEditorToHistory = useCallback(() => {
    const trimmed = editorText.trim();
    if (!trimmed) return;
    const item: HistoryItem = {
      id:
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      text: trimmed,
      mode: activeMode,
      targetLanguage: activeMode === 'translate' ? settings.targetLanguage : undefined,
      createdAt: Date.now(),
      durationMs: 0,
      model: settings.model,
    };
    setHistory((prev) => saveHistory([item, ...prev]));
    showToast('Saved to History');
  }, [editorText, activeMode, settings.targetLanguage, settings.model, showToast]);

  const hasApiKey = settings.apiKey.trim().length > 0;
  const isBusy = recorderState !== 'idle' || isProcessing;

  return (
    <div className="flex min-h-[100dvh] w-full flex-col bg-obsidian-950 text-ink-100">
      <Toast message={toastMessage} />

      <Header
        model={settings.model}
        hasApiKey={hasApiKey}
        historyCount={history.length}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {/* Main Content Shell */}
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 px-4 pt-3 pb-2">
        {!hasApiKey && (
          <OnboardingBanner
            onSaveApiKey={handleSaveOnboardingKey}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />
        )}

        <ErrorBanner
          error={appError}
          onDismiss={() => setAppError(null)}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />

        <OutputWorkspace
          text={editorText}
          activeMode={activeMode}
          targetLanguage={settings.targetLanguage}
          appendMode={appendMode}
          isProcessing={isProcessing}
          needsManualCopyFallback={needsManualCopyFallback}
          onChangeText={setEditorText}
          onToggleAppendMode={handleToggleAppendMode}
          onCopy={() => copyTextToClipboard(editorText, 'Copied!')}
          onSaveToHistory={handleSaveEditorToHistory}
          onClear={() => {
            setEditorText('');
            setNeedsManualCopyFallback(false);
          }}
        />
      </main>

      {/* Bottom Sticky Thumb Dock: Quick-Switch Mode Pills + Microphone */}
      <footer className="safe-bottom sticky bottom-0 z-10 w-full border-t border-obsidian-800/80 bg-obsidian-950/92 pt-2.5 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-3 px-3">
          <ModeSelector
            activeMode={activeMode}
            targetLanguage={settings.targetLanguage}
            disabled={isBusy}
            onSelectMode={setActiveMode}
          />

          <MicDock
            recorderState={recorderState}
            isProcessing={isProcessing}
            durationMs={durationMs}
            waveformBars={waveformBars}
            hasApiKey={hasApiKey}
            onStart={handleStartDictation}
            onStop={handleStopDictation}
            onCancel={handleCancelDictation}
            onRequireApiKey={() => {
              const onboardingInput = document.getElementById('onboarding-api-key-input');
              if (onboardingInput) {
                onboardingInput.focus();
              } else {
                setIsSettingsOpen(true);
              }
            }}
          />
        </div>
      </footer>

      <SettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        onClose={() => setIsSettingsOpen(false)}
        onSaveSettings={handleUpdateSettings}
      />

      <HistoryDrawer
        isOpen={isHistoryOpen}
        items={history}
        onClose={() => setIsHistoryOpen(false)}
        onCopyItem={(txt) => copyTextToClipboard(txt, 'Copied!')}
        onLoadToEditor={handleLoadHistoryToEditor}
        onDeleteItem={handleDeleteHistoryItem}
        onClearAll={handleClearAllHistory}
      />
    </div>
  );
}
