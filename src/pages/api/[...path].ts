import type { NextApiRequest, NextApiResponse } from 'next';
import app from '../../../server';
// Express owns parsing, multipart uploads, authentication and API responses.
export const config = { api: { bodyParser: false, externalResolver: true, responseLimit: false } };
export default function handler(req: NextApiRequest, res: NextApiResponse) { app(req, res); }
