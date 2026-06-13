import axios from 'axios';

const API_BASE_URL = 'http://localhost:8000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Intercept requests to automatically add JWT from localStorage
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('mediexplain_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

export const authService = {
  register: async (email, password) => {
    const response = await api.post('/auth/register', { email, password });
    return response.data;
  },
  login: async (email, password) => {
    const response = await api.post('/auth/login', { email, password });
    if (response.data.access_token) {
      localStorage.setItem('mediexplain_token', response.data.access_token);
      localStorage.setItem('mediexplain_email', response.data.email);
    }
    return response.data;
  },
  logout: () => {
    localStorage.removeItem('mediexplain_token');
    localStorage.removeItem('mediexplain_email');
  },
  getCurrentUser: async () => {
    const response = await api.get('/auth/me');
    return response.data;
  },
  isAuthenticated: () => {
    return !!localStorage.getItem('mediexplain_token');
  }
};

export const reportService = {
  uploadReport: async (file, onUploadProgress) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post('/reports/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress,
    });
    return response.data;
  },
  getReports: async () => {
    const response = await api.get('/reports');
    return response.data;
  },
  getReportDetail: async (id) => {
    const response = await api.get(`/reports/${id}`);
    return response.data;
  },
  deleteReport: async (id) => {
    const response = await api.delete(`/reports/${id}`);
    return response.data;
  },
  chatWithReport: async (reportId, message) => {
    const response = await api.post('/reports/chat', { report_id: reportId, message });
    return response.data;
  }
};

export default api;
