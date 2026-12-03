import mongoose from 'mongoose';

export const getHealthStatus = () => {
  const readyState = mongoose.connection.readyState;
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  return {
    service: 'vyapardesk-backend',
    status: 'ok',
    database: states[readyState] || 'unknown',
    timestamp: new Date().toISOString(),
  };
};
