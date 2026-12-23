import { validateUsernameFormat } from '../../src/services/usernameValidation.js';
import {
  applyCloudKitCors,
  CLOUDKIT_ENV,
  cloudKitRequest,
  CloudKitServerError,
  hasCloudKitPrivateKey,
  parseJsonBody,
  sha256Hex,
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
  const rawUsername = typeof body.username === 'string' ? body.username : '';
  const validation = validateUsernameFormat(rawUsername);
  if (!validation.valid) {
    res.status(400).json({
      ok: false,
      status: validation.status,
      error: 'Username does not meet format requirements.',
    });
    return;
  }

  const clean = validation.username;
  const displayName =
    typeof body.displayName === 'string' && body.displayName.trim()
      ? body.displayName.trim().slice(0, 48)
      : clean;
  const deviceUUID =
    typeof body.deviceUUID === 'string' &&
    body.deviceUUID.trim().length >= 8 &&
    body.deviceUUID.trim().length <= 128
      ? body.deviceUUID.trim()
      : '';
  if (!deviceUUID) {
    res.status(400).json({ ok: false, error: 'Missing valid device identifier.' });
    return;
  }

  const deviceSignature =
    typeof body.deviceSignature === 'string' && body.deviceSignature.trim()
      ? body.deviceSignature.trim().slice(0, 128)
      : sha256Hex(`${clean}:${deviceUUID}`);
  const passwordHash =
    typeof body.passwordHash === 'string' &&
    body.passwordHash.startsWith('pbkdf2-sha256$210000$')
      ? body.passwordHash.slice(0, 256)
      : '';
  const recordName = `user_${clean}`;
  const now = Date.now();

  try {
    const lookupRes = await cloudKitRequest('records/lookup', {
      zoneID: { zoneName: '_defaultZone' },
      records: [{ recordName }],
    });
    let existing = lookupRes.records?.[0];
    if (existing?.serverErrorCode === 'NOT_FOUND') {
      existing = undefined;
    } else if (existing?.serverErrorCode) {
      res.status(502).json({ ok: false, error: existing.reason || existing.serverErrorCode });
      return;
    }

    if (!existing) {
      const queryRes = await cloudKitRequest('records/query', {
        zoneID: { zoneName: '_defaultZone' },
        query: {
          recordType: 'UserIdentity',
          filterBy: [
            {
              fieldName: 'username',
              comparator: 'EQUALS',
              fieldValue: { value: clean },
            },
          ],
        },
        resultsLimit: 1,
      });
      const matched = queryRes.records?.[0];
      if (matched && !matched.serverErrorCode) {
        existing = matched;
      }
    }

    if (existing) {
      const existingOwner = String(existing.fields?.deviceUUID?.value || '');
      if (existingOwner !== deviceUUID) {
        res.status(409).json({
          ok: false,
          status: 'takenByOther',
          error: 'Acest nume de utilizator este deja folosit.',
        });
        return;
      }
    }

    const rawCreatedAt = Number(body.createdAt ?? now);
    const createdAt =
      Number.isFinite(rawCreatedAt) && rawCreatedAt > 1_500_000_000_000
        ? Math.round(rawCreatedAt)
        : now;

    const fields: Record<string, { value: string | number }> = {
      username: { value: clean },
      displayName: { value: displayName },
      deviceUUID: { value: deviceUUID },
      devicePublicKey: { value: deviceUUID },
      deviceSignature: { value: deviceSignature },
      ...(passwordHash ? { passwordHash: { value: passwordHash } } : {}),
      score: { value: Number(existing?.fields?.score?.value ?? 0) },
      createdAt: { value: Number(existing?.fields?.createdAt?.value ?? createdAt) },
      updatedAt: { value: now },
    };

    const modifyRes = await cloudKitRequest('records/modify', {
      zoneID: { zoneName: '_defaultZone' },
      operations: [
        {
          operationType: existing ? 'update' : 'create',
          record: {
            recordName: existing?.recordName || recordName,
            recordType: 'UserIdentity',
            ...(existing?.recordChangeTag ? { recordChangeTag: existing.recordChangeTag } : {}),
            fields,
          },
        },
      ],
    });

    const saved = modifyRes.records?.[0];
    if (!saved || saved.serverErrorCode) {
      if (
        saved?.serverErrorCode === 'CONFLICT' ||
        saved?.serverErrorCode === 'SERVER_RECORD_CHANGED' ||
        saved?.serverErrorCode === 'RECORD_ALREADY_EXISTS'
      ) {
        res.status(409).json({
          ok: false,
          status: 'takenByOther',
          error: 'Acest nume de utilizator este deja folosit.',
        });
        return;
      }
      res.status(502).json({
        ok: false,
        error: saved?.reason || saved?.serverErrorCode || 'CloudKit rejected the user identity.',
      });
      return;
    }

    res.status(existing ? 200 : 201).json({
      ok: true,
      recordName: saved.recordName || recordName,
      environment: CLOUDKIT_ENV,
    });
  } catch (error) {
    const status = error instanceof CloudKitServerError ? error.status : 502;
    res.status(status).json({
      ok: false,
      error: error instanceof Error ? error.message : 'CloudKit identity save failed.',
    });
  }
}
