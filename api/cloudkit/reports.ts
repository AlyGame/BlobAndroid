import crypto from 'node:crypto';
import { validateUsernameFormat } from '../../src/services/usernameValidation.js';
import {
  applyCloudKitCors,
  CLOUDKIT_ENV,
  cloudKitRequest,
  CloudKitServerError,
  hasCloudKitPrivateKey,
  parseJsonBody,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from './_shared.js';

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  if (!applyCloudKitCors(req, res, 'POST, OPTIONS')) return;
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  if (!hasCloudKitPrivateKey()) {
    res.status(503).json({
      ok: false,
      error: 'CloudKit server key PEM is missing. Set CLOUDKIT_PRIVATE_KEY in Vercel Environment Variables.',
    });
    return;
  }

  const body = parseJsonBody(req);
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  const rawScore = Number(body.score);
  const rawPoints = Number(body.pointsEarned ?? 0);
  const rawTs = Number(body.timestamp ?? Date.now());
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
  const place = typeof body.place === 'string' ? body.place.trim().slice(0, 160) : '';
  const category = typeof body.category === 'string' ? body.category.trim().slice(0, 60) : 'clean';

  if (
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    !Number.isFinite(lng) ||
    lng < -180 ||
    lng > 180
  ) {
    res.status(400).json({ ok: false, error: 'Invalid coordinates.' });
    return;
  }
  if (!Number.isFinite(rawScore) || !title) {
    res.status(400).json({ ok: false, error: 'Invalid report payload.' });
    return;
  }

  const rawUsername = typeof body.username === 'string' ? body.username.trim() : '';
  let username = 'blob';
  if (rawUsername) {
    const lower = rawUsername.toLowerCase();
    if (lower === 'blob') {
      username = 'blob';
    } else {
      const validation = validateUsernameFormat(lower);
      if (!validation.valid && validation.reason === 'prohibited') {
        res.status(400).json({ ok: false, error: 'Username is not allowed.' });
        return;
      }
      username = validation.valid
        ? validation.username
        : lower.replace(/[^a-z0-9_.]/g, '').slice(0, 20) || 'blob';
    }
  }

  const safeRecordIdRaw =
    typeof body.recordName === 'string' && body.recordName.trim()
      ? body.recordName.trim()
      : typeof body.id === 'string' && body.id.trim()
        ? `report_${body.id.trim()}`
        : `report_${crypto.randomUUID()}`;
  const recordName = /^[A-Za-z0-9_.-]{3,128}$/.test(safeRecordIdRaw)
    ? safeRecordIdRaw
    : `report_${crypto.randomUUID()}`;

  const score = Math.max(0, Math.min(10, Math.round(rawScore)));
  const pointsEarned = Number.isFinite(rawPoints)
    ? Math.max(0, Math.min(26, Math.round(rawPoints)))
    : 0;
  const timestamp =
    Number.isFinite(rawTs) && rawTs > 1_500_000_000_000 && rawTs < Date.now() + 86_400_000
      ? Math.round(rawTs)
      : Date.now();

  // Exact 9 fields verified in CloudKit production `EnvReport` schema.
  const fields: Record<string, { value: string | number }> = {
    latitude: { value: lat },
    longitude: { value: lng },
    pollutionScore: { value: score },
    detectionResult: { value: title },
    timestamp: { value: timestamp },
    username: { value: username },
    pointsEarned: { value: pointsEarned },
    frequencyTitle: { value: category || 'clean' },
    frequencyDescription: { value: place || title },
  };

  try {
    const result = await cloudKitRequest('records/modify', {
      zoneID: { zoneName: '_defaultZone' },
      operations: [
        {
          operationType: 'forceUpdate',
          record: {
            recordName,
            recordType: 'EnvReport',
            fields,
          },
        },
      ],
    });
    const saved = result.records?.[0];
    if (!saved || saved.serverErrorCode) {
      res.status(502).json({
        ok: false,
        error: saved?.reason || saved?.serverErrorCode || 'CloudKit rejected the report.',
      });
      return;
    }
    res.status(201).json({
      ok: true,
      recordName: saved.recordName || recordName,
      environment: CLOUDKIT_ENV,
    });
  } catch (error) {
    const status = error instanceof CloudKitServerError ? error.status : 502;
    res.status(status).json({
      ok: false,
      error: error instanceof Error ? error.message : 'CloudKit report save failed.',
    });
  }
}
