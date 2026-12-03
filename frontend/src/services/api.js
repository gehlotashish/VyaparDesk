import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let inMemoryAccessToken = null;

export const setApiAuthToken = (token) => {
  inMemoryAccessToken = token || null;
};

api.interceptors.request.use((config) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

export const extractApiError = (error, fallback = 'Request failed. Please try again.') => {
  return error?.response?.data?.message || error?.message || fallback;
};

export const checkBackendHealth = async () => {
  const response = await api.get('/health');
  return response.data;
};

export default api;
