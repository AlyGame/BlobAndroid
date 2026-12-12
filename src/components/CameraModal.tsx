import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { copy, GREEN } from '../copy';
import type { Language } from '../types';
import { ViewfinderIcon } from './BlobIcons';

type Props = {
  open: boolean;
  language: Language;
  onClose: () => void;
  onCaptured: (result: { score: number; photoDataUrl?: string }) => void;
};

export function CameraModal({ open, language, onClose, onCaptured }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [hasCameraStream, setHasCameraStream] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const t = copy[language];

  useEffect(() => {
    if (!open) return;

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
  }, [open]);

  if (!open) return null;

  const completeScan = (photoDataUrl?: string) => {
    setAnalyzing(true);
    window.setTimeout(() => {
      setAnalyzing(false);
      // Score 1..6 for mostly clean/moderate scans, user can refine in ResultSheetModal
      const estimatedScore = Math.floor(Math.random() * 5) + 1;
      onCaptured({ score: estimatedScore, photoDataUrl });
    }, 650);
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

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSide = 640;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          completeScan(canvas.toDataURL('image/jpeg', 0.72));
        } else {
          completeScan(undefined);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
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
          <div className="relative flex h-[156px] w-[156px] items-center justify-center rounded-[28px] border border-white/15 bg-white/[0.04]">
            <ViewfinderIcon size={64} color={GREEN} strokeWidth={1.8} />
            {analyzing && (
              <div
                className="scan-beam absolute right-4 left-4 h-[2px] rounded-full"
                style={{ backgroundColor: GREEN, boxShadow: `0 0 12px ${GREEN}` }}
              />
            )}
          </div>
          <p className="max-w-[270px] text-[14.5px] leading-relaxed text-white/75">
            {analyzing ? t.scanning : cameraError ? t.noCamera : t.capture}
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 rounded-full border border-white/20 bg-white/12 px-4 py-2.5 text-[14px] font-semibold text-white backdrop-blur-md transition-transform active:scale-95"
          >
            <ImagePlus size={18} color={GREEN} />
            <span>{t.uploadPhoto}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFilePick}
          />
        </div>
      )}

      {/* Reticle Overlay on Live Camera */}
      {hasCameraStream && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="relative flex h-[220px] w-[220px] items-center justify-center">
            <ViewfinderIcon size={210} color="rgba(255,255,255,0.65)" strokeWidth={1.3} />
            {analyzing && (
              <div
                className="scan-beam absolute right-4 left-4 h-[2.5px] rounded-full"
                style={{ backgroundColor: GREEN, boxShadow: `0 0 14px ${GREEN}` }}
              />
            )}
          </div>
        </div>
      )}

      {/* Top Controls */}
      <div
        className="relative z-10 flex items-center justify-between px-[20px]"
        style={{ paddingTop: 'calc(18px + env(safe-area-inset-top, 0px))' }}
      >
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label={t.uploadPhoto}
          className="flex h-[44px] items-center gap-1.5 rounded-full bg-black/40 px-4 text-[13px] font-medium text-white backdrop-blur-md transition-opacity active:opacity-75"
        >
          <ImagePlus size={16} color={GREEN} />
          <span>{t.uploadPhoto}</span>
        </button>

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
