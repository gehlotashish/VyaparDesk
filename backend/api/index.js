import dotenv from 'dotenv';
import app from '../src/app.js';
import connectDB from '../src/config/db.js';
import { ensureDemoAccountSeeded } from '../src/services/seedService.js';

dotenv.config();

let seededOnce = false;

export default async function handler(req, res) {
  // Never block CORS preflight or health checks on DB cold-start
  if (req.method !== 'OPTIONS' && process.env.MONGODB_URI) {
    try {
      await connectDB();
      if (!seededOnce) {
        await ensureDemoAccountSeeded();
        seededOnce = true;
      }
    } catch (err) {
      console.error('Vercel DB init error:', err.message);
      if (!req.url?.startsWith('/api/health')) {
        res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        return res.status(503).json({
          success: false,
          message: `Database connection failed: ${err.message}`,
        });
      }
    }
  }
  return app(req, res);
}
