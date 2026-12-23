import {
  applyCloudKitCors,
  CLOUDKIT_CONTAINER,
  CLOUDKIT_ENV,
  cloudKitRequest,
  hasCloudKitPrivateKey,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from './_shared.js';

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  if (!applyCloudKitCors(req, res, 'GET, OPTIONS')) return;
  if (req.method !== 'GET') {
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

  const environments: Array<'production' | 'development'> =
    CLOUDKIT_ENV === 'production'
      ? ['production', 'development']
      : ['development', 'production'];

  const errors: string[] = [];
  for (const environment of environments) {
    try {
      await cloudKitRequest(
        'records/query',
        {
          zoneID: { zoneName: '_defaultZone' },
          query: { recordType: 'EnvReport' },
          resultsLimit: 1,
        },
        environment
      );
      res.status(200).json({ ok: true, container: CLOUDKIT_CONTAINER, environment });
      return;
    } catch (error) {
      errors.push(
        `${environment}: ${error instanceof Error ? error.message : 'Unknown CloudKit error'}`
      );
    }
  }

  res.status(502).json({
    ok: false,
    error: errors.join(' | ') || 'CloudKit server connection failed.',
  });
}
