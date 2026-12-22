import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { copy, GREEN } from '../copy';
import type { Language } from '../types';
import { useModalOverlay } from '../utils/modalOverlay';
import { isAndroidDevice } from '../utils/platform';
import {
  isNativeCameraAvailable,
  openNativeCamera,
  updateNativeDetectionState,
  dismissNativeCamera,
} from '../services/nativeCamera';

type Props = {
  open: boolean;
  language: Language;
  onClose: () => void;
  onCaptured: (result: { score: number; photoDataUrl?: string; detections: Array<{ label: string; confidence: number; box: number[] }> }) => void;
};

export function CameraModal({ open, language, onClose, onCaptured }: Props) {
  useModalOverlay(open);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasCameraStream, setHasCameraStream] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [usingNative, setUsingNative] = useState(false);
  const onCloseRef = useRef(onClose);
  const onCapturedRef = useRef(onCaptured);
  onCloseRef.current = onClose;
  onCapturedRef.current = onCaptured;
  const t = copy[language];

  useEffect(() => {
    if (!open) return;

    // On iOS/Android Capacitor builds, launch the native full-screen AVFoundation / CameraX modal
    // so the camera surface is never obscured by the WebView and CoreHaptics / Vibrator haptics run natively.
    if (isNativeCameraAvailable()) {
      let cancelled = false;
      let frameBusy = false;
      let finishedNormally = false;
      const isAndroid = isAndroidDevice();
      setUsingNative(true);
      setAnalyzing(false);

      void (async () => {
        try {
          const { runWasteDetection } = await import('../services/wasteDetection');
          const result = await openNativeCamera(
            {
              captureLabel: t.capture,
              closeLabel: t.close,
              permissionDeniedText: t.noCamera,
              openSettingsLabel: language === 'ro' ? 'Deschide Setările' : 'Open Settings',
              detectionIntervalMs: isAndroid ? 450 : 160,
            },
            (frame) => {
              if (cancelled || finishedNormally || frameBusy) return;
              frameBusy = true;
              void runWasteDetection(frame.image)
                .then((res) => {
                  if (cancelled || finishedNormally) return;
                  const maxConf = res.detections.reduce(
                    (acc, d) => Math.max(acc, d.confidence),
                    0
                  );
                  const isLocked = maxConf >= 0.85 || res.detections.some((d) => d.confidence >= 0.85);
                  void updateNativeDetectionState(maxConf, isLocked);
                })
                .catch(() => {
                  // Silently ignore per-frame inference hiccups during live preview
                })
                .finally(() => {
                  frameBusy = false;
                });
            }
          );

          finishedNormally = true;
          if (cancelled) return;
          if (result.cancelled) {
            onCloseRef.current();
            return;
          }

          setAnalyzing(true);
          try {
            const detection = await runWasteDetection(result.image, true);
            if (!cancelled) {
              onCapturedRef.current({
                score: detection.score,
                photoDataUrl: result.image,
                detections: detection.detections,
              });
            }
          } catch (err) {
            console.error('Waste model inference failed:', err);
            if (!cancelled) {
              window.alert(
                language === 'ro'
                  ? 'Analiza nu a reușit. Verifică dacă serviciul modelului este configurat și încearcă din nou.'
                  : 'Analysis failed. Check that the model service is configured and try again.'
              );
              onCloseRef.current();
            }
          } finally {
            if (!cancelled) setAnalyzing(false);
          }
        } catch (err) {
          finishedNormally = true;
          console.error('Native camera failed:', err);
          if (!cancelled) {
            setUsingNative(false);
            setCameraError(true);
            onCloseRef.current();
          }
        }
      })();

      return () => {
        cancelled = true;
        setUsingNative(false);
        if (!finishedNormally) {
          void dismissNativeCamera();
        }
      };
    }

    setUsingNative(false);
    let active = true;
    let mediaStream: MediaStream | null = null;
    setCameraError(false);
    setHasCameraStream(false);
    setAnalyzing(false);

    if (navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
        .then((stream) => {
          if (!active) {
            stream.getTracks().forEach((track) => track.stop());
            return;
          }
          mediaStream = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
          }
          setHasCameraStream(true);
        })
        .catch(() => {
          if (active) setCameraError(true);
        });
    } else {
      setCameraError(true);
    }

    return () => {
      active = false;
      if (mediaStream) {
        mediaStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [open, language]);

  if (!open) return null;
  if (usingNative) return null;

  const completeScan = (photoDataUrl?: string) => {
    setAnalyzing(true);
    // Capacitor camera frames currently use the shared browser inference path; never
    // fabricate a score when the native runtime has not been installed.
    void (async () => {
      try {
        if (!photoDataUrl) throw new Error('No image available for inference');
        const { runWasteDetection } = await import('../services/wasteDetection');
        const result = await runWasteDetection(photoDataUrl, true);
        onCaptured({ score: result.score, photoDataUrl, detections: result.detections });
      } catch (error) {
        console.error('Waste model inference failed:', error);
        setCameraError(true);
        window.alert(language === 'ro'
          ? 'Analiza nu a reușit. Verifică dacă serviciul modelului este configurat și încearcă din nou.'
          : 'Analysis failed. Check that the model service is configured and try again.');
      } finally {
        setAnalyzing(false);
      }
    })();
  };

  const captureVideoFrame = () => {
    if (analyzing) return;
    if (hasCameraStream && videoRef.current && videoRef.current.videoWidth > 0) {
      const canvas = document.createElement('canvas');
      const w = Math.min(640, videoRef.current.videoWidth);
      const h = Math.round((videoRef.current.videoHeight / videoRef.current.videoWidth) * w);
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, w, h);
        completeScan(canvas.toDataURL('image/jpeg', 0.72));
        return;
      }
    }
    completeScan(undefined);
  };

  return (
    <div className="fixed inset-0 z-[1200] flex flex-col justify-between bg-black text-white">
      {hasCameraStream ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#101210] px-8 text-center">
          <p className="max-w-[270px] text-[14.5px] leading-relaxed text-white/75">
            {analyzing ? t.scanning : cameraError ? t.noCamera : t.capture}
          </p>
        </div>
      )}

      {/* Subtle analyzing scan beam only when processing a capture */}
      {analyzing && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className="scan-beam absolute right-6 left-6 h-[2.5px] rounded-full"
            style={{ backgroundColor: GREEN, boxShadow: `0 0 14px ${GREEN}` }}
          />
        </div>
      )}

      {/* Top Controls */}
      <div
        className="relative z-10 flex items-center justify-end px-[20px]"
        style={{ paddingTop: 'calc(18px + env(safe-area-inset-top, 0px))' }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          className="flex h-[44px] w-[44px] items-center justify-center rounded-full bg-black/40 backdrop-blur-md transition-opacity active:opacity-75"
        >
          <X size={21} color="#FFFFFF" />
        </button>
      </div>

      {/* Bottom Shutter Bar */}
      <div
        className="relative z-10 flex flex-col items-center"
        style={{ paddingBottom: 'calc(34px + env(safe-area-inset-bottom, 0px))' }}
      >
        <button
          type="button"
          onClick={captureVideoFrame}
          disabled={analyzing}
          aria-label={t.capture}
          className="flex h-[80px] w-[80px] items-center justify-center rounded-full border-[4px] border-white transition-transform active:scale-90 disabled:opacity-60"
        >
          <span
            className="h-[64px] w-[64px] rounded-full transition-colors"
            style={{ backgroundColor: analyzing ? GREEN : '#FFFFFF' }}
          />
        </button>
        <span className="mt-[12px] text-[14px] font-medium text-white/90">
          {analyzing ? t.scanning : t.capture}
        </span>
      </div>
    </div>
  );
}
