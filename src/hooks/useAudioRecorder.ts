import { useCallback, useEffect, useRef, useState } from 'react';
import { detectSupportedRecorderMime } from '../lib/audioMime';
import { FlowVoiceException } from '../types/flowvoice';

export type RecorderState = 'idle' | 'requesting_permission' | 'recording';

export interface RecordedClip {
  blob: Blob;
  mimeType: string;
  durationMs: number;
}

const BAR_COUNT = 20;
const IDLE_BARS: number[] = Array.from({ length: BAR_COUNT }, () => 0.12);
const MIN_RECORDING_MS = 500;

export function useAudioRecorder() {
  const [recorderState, setRecorderState] = useState<RecorderState>('idle');
  const [durationMs, setDurationMs] = useState<number>(0);
  const [waveformBars, setWaveformBars] = useState<number[]>(IDLE_BARS);
  const [activeMimeType, setActiveMimeType] = useState<string>('');

  const isMountedRef = useRef<boolean>(true);
  const opIdRef = useRef<number>(0);
  const recorderStateRef = useRef<RecorderState>('idle');
  const stoppingPromiseRef = useRef<Promise<RecordedClip> | null>(null);
  const detectedMimeRef = useRef<string>('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const chunksRef = useRef<BlobPart[]>([]);
  const cancelledRef = useRef<boolean>(false);

  const updateRecorderState = useCallback((next: RecorderState) => {
    recorderStateRef.current = next;
    if (isMountedRef.current) {
      setRecorderState(next);
    }
  }, []);

  const cleanupMediaResources = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    analyserRef.current = null;
    mediaRecorderRef.current = null;
    if (isMountedRef.current) {
      setWaveformBars(IDLE_BARS);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      opIdRef.current += 1;
      cleanupMediaResources();
    };
  }, [cleanupMediaResources]);

  const startVisualizerLoop = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;

    const freqData = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (!isMountedRef.current) return;
      const elapsed = performance.now() - startTimeRef.current;
      setDurationMs(elapsed);

      if (analyserRef.current) {
        analyserRef.current.getByteFrequencyData(freqData);
        const usableBins = Math.min(freqData.length, 24);
        const nextBars: number[] = [];

        for (let i = 0; i < BAR_COUNT; i += 1) {
          // Mirror subtly toward center for a balanced acoustic waveform
          const distFromCenter = Math.abs(i - (BAR_COUNT - 1) / 2) / (BAR_COUNT / 2);
          const binIndex = Math.min(
            usableBins - 1,
            Math.floor(distFromCenter * (usableBins * 0.72)) + (i % 3)
          );
          const raw = freqData[binIndex] / 255;
          const shaped = Math.min(
            1,
            Math.max(0.12, Math.pow(raw, 0.85) * (1.08 - distFromCenter * 0.28))
          );
          nextBars.push(shaped);
        }

        setWaveformBars(nextBars);
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
  }, []);

  const startRecording = useCallback(async (): Promise<void> => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      throw new FlowVoiceException({
        code: 'UNSUPPORTED_BROWSER',
        title: 'Audio Recording Unsupported',
        message:
          'Your browser does not support MediaRecorder microphone capture. Try Chrome, Safari 14.5+, or Edge over HTTPS.',
      });
    }

    if (recorderStateRef.current !== 'idle' || stoppingPromiseRef.current !== null) {
      return;
    }

    opIdRef.current += 1;
    const opId = opIdRef.current;

    cleanupMediaResources();
    cancelledRef.current = false;
    chunksRef.current = [];
    if (isMountedRef.current) {
      setDurationMs(0);
    }
    updateRecorderState('requesting_permission');

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      if (opIdRef.current === opId) {
        updateRecorderState('idle');
      }
      if (!isMountedRef.current || opIdRef.current !== opId || cancelledRef.current) {
        return;
      }

      const domErr = err as DOMException | undefined;
      if (
        domErr?.name === 'NotAllowedError' ||
        domErr?.name === 'PermissionDeniedError' ||
        domErr?.name === 'SecurityError'
      ) {
        throw new FlowVoiceException({
          code: 'PERMISSION_DENIED',
          title: 'Microphone Permission Denied',
          message:
            'Microphone access was blocked. Allow microphone permission in your browser’s address bar or device Settings, then try again.',
        });
      }

      if (domErr?.name === 'NotFoundError' || domErr?.name === 'DevicesNotFoundError') {
        throw new FlowVoiceException({
          code: 'NO_MIC',
          title: 'No Microphone Found',
          message: 'Connect a microphone or headset and try recording again.',
        });
      }

      throw new FlowVoiceException({
        code: 'NO_MIC',
        title: 'Microphone Unavailable',
        message: domErr?.message || 'Could not access your microphone.',
      });
    }

    if (!isMountedRef.current || opIdRef.current !== opId || cancelledRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    streamRef.current = stream;

    // Set up Web Audio analyser for live waveform
    try {
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioContextCtor) {
        const ctx = new AudioContextCtor();
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        if (!isMountedRef.current || opIdRef.current !== opId || cancelledRef.current) {
          ctx.close().catch(() => {});
          stream.getTracks().forEach((track) => track.stop());
          if (streamRef.current === stream) {
            streamRef.current = null;
          }
          return;
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.76;
        source.connect(analyser);
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
      }
    } catch {
      // Visualizer is optional; recording still works if AudioContext fails
    }

    const detectedMime = detectSupportedRecorderMime();
    detectedMimeRef.current = detectedMime;

    const AUDIO_BITS_PER_SECOND = 32000;
    let recorder: MediaRecorder;
    try {
      const options: MediaRecorderOptions = detectedMime
        ? { mimeType: detectedMime, audioBitsPerSecond: AUDIO_BITS_PER_SECOND }
        : { audioBitsPerSecond: AUDIO_BITS_PER_SECOND };
      recorder = new MediaRecorder(stream, options);
    } catch {
      try {
        recorder = detectedMime
          ? new MediaRecorder(stream, { mimeType: detectedMime })
          : new MediaRecorder(stream);
      } catch {
        recorder = new MediaRecorder(stream);
      }
    }

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
        if (event.data.type && isMountedRef.current) {
          setActiveMimeType((prev) => prev || event.data.type);
        }
      }
    };

    // Default interruption cleanup if OS (e.g. incoming call / Siri) stops capture externally
    recorder.onstop = () => {
      if (stoppingPromiseRef.current !== null) return;
      chunksRef.current = [];
      cleanupMediaResources();
      updateRecorderState('idle');
      if (isMountedRef.current) {
        setDurationMs(0);
      }
    };

    recorder.onerror = () => {
      if (stoppingPromiseRef.current !== null) return;
      chunksRef.current = [];
      cleanupMediaResources();
      updateRecorderState('idle');
      if (isMountedRef.current) {
        setDurationMs(0);
      }
    };

    stream.getTracks().forEach((track) => {
      track.addEventListener('ended', () => {
        if (mediaRecorderRef.current === recorder && recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            cleanupMediaResources();
            updateRecorderState('idle');
          }
        }
      });
    });

    mediaRecorderRef.current = recorder;
    startTimeRef.current = performance.now();
    recorder.start(100);

    const resolvedMime = recorder.mimeType || detectedMime || 'audio/webm';
    if (isMountedRef.current) {
      setActiveMimeType(resolvedMime);
    }
    updateRecorderState('recording');
    startVisualizerLoop();
  }, [cleanupMediaResources, startVisualizerLoop, updateRecorderState]);

  const stopRecording = useCallback((): Promise<RecordedClip> => {
    if (stoppingPromiseRef.current !== null) {
      return stoppingPromiseRef.current;
    }

    // If stop is requested while getUserMedia is still awaiting OS permission, abort cleanly
    if (recorderStateRef.current === 'requesting_permission') {
      opIdRef.current += 1;
      cancelledRef.current = true;
      cleanupMediaResources();
      updateRecorderState('idle');
      return Promise.reject(new DOMException('Recording cancelled', 'AbortError'));
    }

    const stopPromise = new Promise<RecordedClip>((resolve, reject) => {
      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        cleanupMediaResources();
        updateRecorderState('idle');
        reject(
          new FlowVoiceException({
            code: 'TOO_SHORT',
            title: 'Recording Too Short',
            message: 'Speak for at least half a second (0.5s) before stopping.',
          })
        );
        return;
      }

      const finalElapsed = performance.now() - startTimeRef.current;

      recorder.onstop = () => {
        const chunks = chunksRef.current;
        chunksRef.current = [];
        const chunkMime =
          chunks.find((c): c is Blob => c instanceof Blob && Boolean(c.type))?.type || '';
        const finalMime =
          recorder.mimeType || chunkMime || detectedMimeRef.current || activeMimeType || 'audio/webm';

        cleanupMediaResources();
        updateRecorderState('idle');
        if (isMountedRef.current) {
          setDurationMs(0);
        }

        if (cancelledRef.current) {
          cancelledRef.current = false;
          reject(new DOMException('Recording cancelled', 'AbortError'));
          return;
        }

        const blob = new Blob(chunks, { type: finalMime });
        if (finalElapsed < MIN_RECORDING_MS || blob.size === 0) {
          reject(
            new FlowVoiceException({
              code: 'TOO_SHORT',
              title: 'Recording Too Short',
              message: 'Clip was under 0.5 seconds. Tap to start speaking, or hold while talking.',
            })
          );
          return;
        }

        resolve({
          blob,
          mimeType: finalMime,
          durationMs: Math.round(finalElapsed),
        });
      };

      try {
        recorder.stop();
      } catch {
        cleanupMediaResources();
        updateRecorderState('idle');
        reject(
          new FlowVoiceException({
            code: 'TOO_SHORT',
            title: 'Recording Interrupted',
            message: 'Audio capture ended unexpectedly. Please try again.',
          })
        );
      }
    }).finally(() => {
      stoppingPromiseRef.current = null;
    });

    stoppingPromiseRef.current = stopPromise;
    return stopPromise;
  }, [activeMimeType, cleanupMediaResources, updateRecorderState]);

  const cancelRecording = useCallback(() => {
    opIdRef.current += 1;
    cancelledRef.current = true;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        cleanupMediaResources();
        updateRecorderState('idle');
        if (isMountedRef.current) {
          setDurationMs(0);
        }
      }
    } else {
      cleanupMediaResources();
      updateRecorderState('idle');
      if (isMountedRef.current) {
        setDurationMs(0);
      }
    }
  }, [cleanupMediaResources, updateRecorderState]);

  return {
    recorderState,
    durationMs,
    waveformBars,
    activeMimeType,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
