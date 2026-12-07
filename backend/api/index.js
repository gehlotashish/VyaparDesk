import dotenv from 'dotenv';
import app from '../src/app.js';
import connectDB from '../src/config/db.js';

dotenv.config();

export default async function handler(req, res) {
  const isHealth = req.url === '/api/health' || req.url?.startsWith('/api/health?');

  // Never block CORS preflight or health checks on DB cold-start
  if (req.method !== 'OPTIONS' && !isHealth && process.env.MONGODB_URI) {
    try {
      await connectDB();
    } catch (err) {
      console.error('Vercel DB init error:', err.message);
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      return res.status(503).json({
        success: false,
        message: `Database connection failed: ${err.message}`,
      });
    }
  }
  return app(req, res);
}
