import dotenv from 'dotenv';
import app from './app.js';
import connectDB from './config/db.js';
import { ensureDemoAccountSeeded } from './services/seedService.js';

dotenv.config();

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  if (process.env.MONGODB_URI) {
    try {
      const host = await connectDB();
      console.log(`MongoDB connected: ${host}`);
      await ensureDemoAccountSeeded();
    } catch (error) {
      console.error(`MongoDB connection error: ${error.message}`);
      process.exit(1);
    }
  } else {
    console.warn('MONGODB_URI not set. Running API server without database connection.');
  }

  app.listen(PORT, () => {
    console.log(`VyaparDesk backend listening on port ${PORT}`);
  });
};

startServer();
