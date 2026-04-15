import axios from "axios";
import { getToken } from "../lib/auth";

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8001/api";

const client = axios.create({
  baseURL: API_BASE_URL,
});

client.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default client;
