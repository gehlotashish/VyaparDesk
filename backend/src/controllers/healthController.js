import { getHealthStatus } from '../services/healthService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const checkHealth = (req, res) => {
  const status = getHealthStatus();
  return sendSuccess(res, status, 'VyaparDesk API is healthy');
};
