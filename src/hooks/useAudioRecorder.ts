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

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const chunksRef = useRef<BlobPart[]>([]);
  const cancelledRef = useRef<boolean>(false);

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
    setWaveformBars(IDLE_BARS);
  }, []);

  useEffect(() => {
    return () => {
      cleanupMediaResources();
    };
  }, [cleanupMediaResources]);

  const startVisualizerLoop = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;

    const freqData = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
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
          const shaped = Math.min(1, Math.max(0.12, Math.pow(raw, 0.85) * (1.08 - distFromCenter * 0.28)));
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

    cleanupMediaResources();
    cancelledRef.current = false;
    chunksRef.current = [];
    setDurationMs(0);
    setRecorderState('requesting_permission');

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
      setRecorderState('idle');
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
    let recorder: MediaRecorder;
    try {
      recorder = detectedMime
        ? new MediaRecorder(stream, { mimeType: detectedMime })
        : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }

    const resolvedMime = recorder.mimeType || detectedMime || 'audio/webm';
    setActiveMimeType(resolvedMime);

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    mediaRecorderRef.current = recorder;
    startTimeRef.current = performance.now();
    recorder.start(100);
    setRecorderState('recording');
    startVisualizerLoop();
  }, [cleanupMediaResources, startVisualizerLoop]);

  const stopRecording = useCallback((): Promise<RecordedClip> => {
    return new Promise((resolve, reject) => {
      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        cleanupMediaResources();
        setRecorderState('idle');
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
      const recordedMime = recorder.mimeType || activeMimeType || 'audio/webm';

      recorder.onstop = () => {
        const chunks = chunksRef.current;
        chunksRef.current = [];
        cleanupMediaResources();
        setRecorderState('idle');
        setDurationMs(0);

        if (cancelledRef.current) {
          cancelledRef.current = false;
          reject(new DOMException('Recording cancelled', 'AbortError'));
          return;
        }

        const blob = new Blob(chunks, { type: recordedMime });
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
          mimeType: recordedMime,
          durationMs: Math.round(finalElapsed),
        });
      };

      try {
        recorder.stop();
      } catch {
        cleanupMediaResources();
        setRecorderState('idle');
        reject(
          new FlowVoiceException({
            code: 'TOO_SHORT',
            title: 'Recording Interrupted',
            message: 'Audio capture ended unexpectedly. Please try again.',
          })
        );
      }
    });
  }, [activeMimeType, cleanupMediaResources]);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        cleanupMediaResources();
        setRecorderState('idle');
        setDurationMs(0);
      }
    } else {
      cleanupMediaResources();
      setRecorderState('idle');
      setDurationMs(0);
    }
  }, [cleanupMediaResources]);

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
