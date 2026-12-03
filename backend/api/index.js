import dotenv from 'dotenv';
import app from '../src/app.js';
import connectDB from '../src/config/db.js';
import { ensureDemoAccountSeeded } from '../src/services/seedService.js';

dotenv.config();

let seededOnce = false;

export default async function handler(req, res) {
  if (process.env.MONGODB_URI) {
    await connectDB();
    if (!seededOnce) {
      await ensureDemoAccountSeeded();
      seededOnce = true;
    }
  }
  return app(req, res);
}
