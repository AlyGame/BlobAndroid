import { Capacitor, registerPlugin } from '@capacitor/core';

export type WasteDetection = {
  score: number;
  pollutionScore?: number;
  detections: Array<{ label: string; confidence: number; box: number[] }>;
};

interface WasteDetectionPluginInterface {
  startScanFeedback(): Promise<void>;
  stopScanFeedback(): Promise<void>;
  detect(options: { image: string }): Promise<WasteDetection>;
}

const NativeWasteDetection = registerPlugin<WasteDetectionPluginInterface>('WasteDetection');

const MIN_CONFIDENCE = 0.6;

function validateResult(result: Partial<WasteDetection>): WasteDetection {
  if (!Number.isFinite(result.score) || !Array.isArray(result.detections)) {
    throw new Error('Detection service returned an invalid response');
  }
  if (
    result.detections.some(
      (item) =>
        !item ||
        typeof item.label !== 'string' ||
        !Number.isFinite(item.confidence) ||
        !Array.isArray(item.box) ||
        item.box.length !== 4 ||
        item.box.some((coordinate) => !Number.isFinite(coordinate))
    )
  ) {
    throw new Error('Detection service returned invalid detections');
  }
  const filteredDetections = result.detections.filter(
    (item) => item.confidence >= MIN_CONFIDENCE
  );
  const adjustedScore =
    filteredDetections.length === 0 ? 0 : (result.score as number);
  return {
    ...result,
    score: adjustedScore,
    detections: filteredDetections,
  } as WasteDetection;
}

/**
 * Runs litter detection locally on native mobile (TFLite on Android, CoreML on iOS)
 * and falls back to the hosted runtime on web.
 */
export async function runWasteDetection(imageDataUrl: string, scanFeedback = false): Promise<WasteDetection> {
  if (Capacitor.isNativePlatform()) {
    const feedback = scanFeedback && Capacitor.getPlatform() === 'android';
    if (feedback) await NativeWasteDetection.startScanFeedback().catch(() => {});
    try {
      const nativeResult = await NativeWasteDetection.detect({ image: imageDataUrl });
      return validateResult(nativeResult);
    } finally {
      if (feedback) await NativeWasteDetection.stopScanFeedback().catch(() => {});
    }
  }

  const baseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '');
  if (!baseUrl) throw new Error('VITE_API_BASE_URL is not configured');
  const response = await fetch(`${baseUrl}/api/detect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: imageDataUrl }),
  });
  if (!response.ok) throw new Error(`Detection service returned ${response.status}`);
  const result = (await response.json()) as Partial<WasteDetection>;
  return validateResult(result);
}
