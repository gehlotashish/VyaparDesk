// Storage keys
const STORAGE_KEYS = {
  PRODUCTS: 'vyapardesk_products',
  SALES: 'vyapardesk_sales',
  PURCHASES: 'vyapardesk_purchases',
  CUSTOMERS: 'vyapendesk_customers',
  SUPPLIERS: 'vyapardesk_suppliers',
  PAYMENTS: 'vyapardesk_payments',
  EXPENSES: 'vyapardesk_expenses',
  SETTINGS: 'vyapardesk_settings',
};

// Initialize storage with empty array if not present
const initializeStorage = () => {
  Object.values(STORAGE_KEYS).forEach(key => {
    if (!localStorage.getItem(key)) {
      // For settings, we want to initialize as an empty object, otherwise empty array.
      if (key === STORAGE_KEYS.SETTINGS) {
        localStorage.setItem(key, JSON.stringify({}));
      } else {
        localStorage.setItem(key, JSON.stringify([]));
      }
    }
  });
};

// Generic get and set functions for arrays (default)
const getFromStorage = (key) => {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : [];
  } catch (error) {
    console.error(`Error reading from localStorage key ${key}:`, error);
    return [];
  }
};

const saveToStorage = (key, data) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('vyapardesk-data-updated'));
    }
    return true;
  } catch (error) {
    console.error(`Error writing to localStorage key ${key}:`, error);
    return false;
  }
};

// Generic get and set functions for objects
const getObjectFromStorage = (key) => {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : {};
  } catch (error) {
    console.error(`Error reading from localStorage key ${key}:`, error);
    return {};
  }
};

const saveObjectToStorage = (key, data) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('vyapardesk-data-updated'));
    }
    return true;
  } catch (error) {
    console.error(`Error writing to localStorage key ${key}:`, error);
    return false;
  }
};

// Export specific functions
export const getProducts = () => getFromStorage(STORAGE_KEYS.PRODUCTS);
export const setProducts = (products) => saveToStorage(STORAGE_KEYS.PRODUCTS, products);

export const getSales = () => getFromStorage(STORAGE_KEYS.SALES);
export const setSales = (sales) => saveToStorage(STORAGE_KEYS.SALES, sales);

export const getPurchases = () => getFromStorage(STORAGE_KEYS.PURCHASES);
export const setPurchases = (purchases) => saveToStorage(STORAGE_KEYS.PURCHASES, purchases);

export const getCustomers = () => getFromStorage(STORAGE_KEYS.CUSTOMERS);
export const setCustomers = (customers) => saveToStorage(STORAGE_KEYS.CUSTOMERS, customers);

export const getSuppliers = () => getFromStorage(STORAGE_KEYS.SUPPLIERS);
export const setSuppliers = (suppliers) => saveToStorage(STORAGE_KEYS.SUPPLIERS, suppliers);

export const getPayments = () => getFromStorage(STORAGE_KEYS.PAYMENTS);
export const setPayments = (payments) => saveToStorage(STORAGE_KEYS.PAYMENTS, payments);

export const getExpenses = () => getFromStorage(STORAGE_KEYS.EXPENSES);
export const setExpenses = (expenses) => saveToStorage(STORAGE_KEYS.EXPENSES, expenses);

export const getSettings = () => getObjectFromStorage(STORAGE_KEYS.SETTINGS);
export const setSettings = (settings) => saveObjectToStorage(STORAGE_KEYS.SETTINGS, settings);

// Initialize storage on module load (in case it's imported)
if (typeof window !== 'undefined' && window.localStorage) {
  initializeStorage();
}