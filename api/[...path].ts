import { createBlobApp } from '../server';
import type { IncomingMessage, ServerResponse } from 'node:http';

const appPromise = createBlobApp();

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const app = await appPromise;
  await new Promise<void>((resolve, reject) => {
    res.on?.('finish', resolve);
    res.on?.('close', resolve);
    res.on?.('error', reject);
    app(req, res);
  });
}
