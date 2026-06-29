import { createContext, useContext, useState, useEffect } from 'react';
import { api, getToken } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (token) {
      api.me().then(setUser).catch(() => localStorage.removeItem('px_token')).finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (email, password) => {
    const { token, user } = await api.login(email, password);
    localStorage.setItem('px_token', token);
    setUser(user);
    return user;
  };

  const register = async (body) => {
    const { token, user } = await api.register(body);
    localStorage.setItem('px_token', token);
    setUser(user);
    return user;
  };

  const logout = () => {
    localStorage.removeItem('px_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
