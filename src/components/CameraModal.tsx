import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { copy, GREEN } from '../copy';
import type { Language } from '../types';
import { EcoHaptics } from '../utils/haptics';
import { useScanRateLimiter } from '../utils/scanRateLimiter';
import { analyzeWasteImage, type MLAnalysisResult } from '../utils/wasteAnalyzer';
import { ViewfinderIcon } from './BlobIcons';

type Props = {
  open: boolean;
  language: Language;
  onClose: () => void;
  onScanResult: (result: MLAnalysisResult, photoDataUrl?: string) => void;
};

export function CameraModal({ open, language, onClose, onScanResult }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [hasCameraStream, setHasCameraStream] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const { isLocked, formattedRemainingTime } = useScanRateLimiter();
  const t = copy[language];

  useEffect(() => {
    if (!open) return;

    let active = true;
    let mediaStream: MediaStream | null = null;
    setCameraError(false);
    setHasCameraStream(false);
    setIsProcessing(false);

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (active) setCameraError(true);
        return;
      }

      try {
        // Mirror AVFoundation wide-angle back camera + continuous autofocus/exposure
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        mediaStream = stream;
        streamRef.current = stream;

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.applyConstraints === 'function') {
          try {
            await videoTrack.applyConstraints({
              advanced: [
                { focusMode: 'continuous' } as MediaTrackConstraintSet,
                { exposureMode: 'continuous' } as MediaTrackConstraintSet,
              ],
            });
          } catch {
            // Device/browser does not expose advanced focus/exposure constraints
          }
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setHasCameraStream(true);
      } catch {
        if (active) setCameraError(true);
      }
    };

    void startCamera();

    return () => {
      active = false;
      if (mediaStream) {
        mediaStream.getTracks().forEach((track) => track.stop());
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [open]);

  if (!open) return null;

  const processCapturedDataUrl = async (photoDataUrl?: string) => {
    try {
      const mlResult = await analyzeWasteImage(photoDataUrl, language);
      onScanResult(mlResult, photoDataUrl);
    } finally {
      setIsProcessing(false);
    }
  };

  const captureFrameFromVideo = async (): Promise<string | undefined> => {
    const video = videoRef.current;
    if (!hasCameraStream || !video || video.videoWidth <= 0 || video.videoHeight <= 0) {
      return undefined;
    }

    const maxSide = 1280;
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.max(1, Math.round(video.videoWidth * scale));
    const h = Math.max(1, Math.round(video.videoHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    ctx.drawImage(video, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.82);
  };

  const handleShutterPress = async () => {
    if (isProcessing || isLocked) return;

    // Immediate CoreHaptics / Android VibrationEffect ramping crescendo matching ScanView.swift
    EcoHaptics.startRamping(3.0);
    setIsProcessing(true);

    if (hasCameraStream) {
      const photoDataUrl = await captureFrameFromVideo();
      await processCapturedDataUrl(photoDataUrl);
      return;
    }

    // Fallback when running without live camera stream (e.g. desktop without webcam)
    if (cameraError) {
      EcoHaptics.stopRamping();
      setIsProcessing(false);
      fileInputRef.current?.click();
      return;
    }

    await processCapturedDataUrl(undefined);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isProcessing || isLocked) return;

    EcoHaptics.startRamping(3.0);
    setIsProcessing(true);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          void processCapturedDataUrl(canvas.toDataURL('image/jpeg', 0.82));
        } else {
          void processCapturedDataUrl(undefined);
        }
      };
      img.onerror = () => {
        EcoHaptics.stopRamping();
        setIsProcessing(false);
      };
      img.src = String(reader.result);
    };
    reader.onerror = () => {
      EcoHaptics.stopRamping();
      setIsProcessing(false);
    };
    reader.readAsDataURL(file);
  };

  const handleClose = () => {
    EcoHaptics.tap('light');
    EcoHaptics.stopRamping();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[1200] flex flex-col justify-between bg-black text-white">
      {/* Live Camera Preview (full screen, identical to Swift CameraPreview) */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${
          hasCameraStream ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Camera unavailable / denied fallback */}
      {!hasCameraStream && cameraError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#101210] px-8 text-center">
          <div className="flex h-[120px] w-[120px] items-center justify-center rounded-[28px] border border-white/15 bg-white/[0.04]">
            <ViewfinderIcon size={54} color={GREEN} strokeWidth={1.8} />
          </div>
          <p className="max-w-[270px] text-[14.5px] leading-relaxed text-white/75">
            {t.noCamera}
          </p>
          <button
            type="button"
            onClick={() => {
              EcoHaptics.tap('light');
              fileInputRef.current?.click();
            }}
            className="flex items-center gap-2 rounded-full border border-white/20 bg-white/12 px-4 py-2.5 text-[14px] font-semibold text-white backdrop-blur-md transition-transform active:scale-95"
          >
            <ImagePlus size={18} color={GREEN} />
            <span>{t.uploadPhoto}</span>
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFilePick}
      />

      {/* Top Close Button (top-right circular frosted glass matching ScanView.swift) */}
      <div
        className="relative z-10 flex items-center justify-end pr-[20px]"
        style={{ paddingTop: 'calc(16px + env(safe-area-inset-top, 0px))' }}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label={t.close}
          className="flex h-[36px] w-[36px] items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-xl transition-transform active:scale-90"
        >
          <X size={18} strokeWidth={2.4} color="#FFFFFF" />
        </button>
      </div>

      {/* Bottom Shutter Area (matching ScanView.swift) */}
      <div
        className="relative z-10 flex flex-col items-center"
        style={{ paddingBottom: 'calc(44px + env(safe-area-inset-bottom, 0px))' }}
      >
        {isLocked && (
          <div className="mb-[8px] rounded-full bg-white/20 px-[14px] py-[6px] text-[12px] font-bold text-white backdrop-blur-xl">
            {language === 'ro'
              ? `Pauză anti-spam (${formattedRemainingTime})`
              : `Anti-spam cooldown (${formattedRemainingTime})`}
          </div>
        )}

        <button
          type="button"
          onClick={handleShutterPress}
          disabled={isProcessing || isLocked}
          aria-label={t.capture}
          className="flex h-[78px] w-[78px] items-center justify-center rounded-full transition-transform active:scale-92 disabled:opacity-90"
          style={{
            border: `4px solid ${isLocked ? '#FF9F0A' : '#FFFFFF'}`,
          }}
        >
          {isProcessing ? (
            <Loader2 size={30} className="animate-spin text-white" />
          ) : (
            <span
              className="h-[64px] w-[64px] rounded-full transition-colors"
              style={{
                backgroundColor: isLocked ? 'rgba(255, 159, 10, 0.8)' : '#FFFFFF',
              }}
            />
          )}
        </button>
      </div>
    </div>
  );
}
