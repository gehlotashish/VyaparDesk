import api from './api';
import {
  setCustomers,
  setExpenses,
  setProducts,
  setPurchases,
  setSales,
  setSettings,
  setSuppliers,
} from '../utils/storage';
import { setStockMovements } from '../data/demoData';

export const syncWorkspaceFromBackend = async () => {
  const { data } = await api.get('/dashboard/snapshot');
  const snap = data.data || {};

  if (Array.isArray(snap.products)) setProducts(snap.products);
  if (Array.isArray(snap.customers)) setCustomers(snap.customers);
  if (Array.isArray(snap.suppliers)) setSuppliers(snap.suppliers);
  if (Array.isArray(snap.sales)) setSales(snap.sales);
  if (Array.isArray(snap.purchases)) setPurchases(snap.purchases);
  if (Array.isArray(snap.expenses)) setExpenses(snap.expenses);
  if (Array.isArray(snap.movements)) setStockMovements(snap.movements);
  if (snap.settings) setSettings(snap.settings);

  return snap;
};

export const productsApi = {
  create: async (payload) => (await api.post('/products', payload)).data.data,
  update: async (id, payload) => (await api.put(`/products/${id}`, payload)).data.data,
  remove: async (id) => (await api.delete(`/products/${id}`)).data.data,
};

export const inventoryApi = {
  adjust: async (payload) => (await api.post('/inventory/adjust', payload)).data.data,
};

export const customersApi = {
  create: async (payload) => (await api.post('/customers', payload)).data.data,
  update: async (id, payload) => (await api.put(`/customers/${id}`, payload)).data.data,
  remove: async (id) => (await api.delete(`/customers/${id}`)).data.data,
};

export const suppliersApi = {
  create: async (payload) => (await api.post('/suppliers', payload)).data.data,
  update: async (id, payload) => (await api.put(`/suppliers/${id}`, payload)).data.data,
  remove: async (id) => (await api.delete(`/suppliers/${id}`)).data.data,
};

export const salesApi = {
  create: async (payload) => (await api.post('/sales', payload)).data.data,
  recordPayment: async (id, amount) =>
    (await api.patch(`/sales/${id}/payment`, amount !== undefined ? { amount } : {})).data.data,
};

export const purchasesApi = {
  create: async (payload) => (await api.post('/purchases', payload)).data.data,
  recordPayment: async (id, amount) =>
    (await api.patch(`/purchases/${id}/payment`, amount !== undefined ? { amount } : {})).data.data,
};

export const expensesApi = {
  create: async (payload) => (await api.post('/expenses', payload)).data.data,
  update: async (id, payload) => (await api.put(`/expenses/${id}`, payload)).data.data,
  remove: async (id) => (await api.delete(`/expenses/${id}`)).data.data,
};

export const settingsApi = {
  save: async (payload) => (await api.put('/settings', payload)).data.data,
  resetDemo: async () => (await api.post('/settings/reset-demo')).data.data,
};

export const supportApi = {
  submitTicket: async (payload) => (await api.post('/support/ticket', payload)).data.data,
};

export const aiApi = {
  getStatus: async () => (await api.get('/ai/status')).data.data,
  getBrief: async (model) => (await api.post('/ai/brief', model ? { model } : {})).data.data,
  ask: async (question, model) =>
    (await api.post('/ai/ask', { question, ...(model ? { model } : {}) })).data.data,
  parseBillImage: async ({ imageBase64, mimeType, model }) =>
    (
      await api.post('/ai/parse-bill-image', {
        imageBase64,
        ...(mimeType ? { mimeType } : {}),
        ...(model ? { model } : {}),
      })
    ).data.data,
};
