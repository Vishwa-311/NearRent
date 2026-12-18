import { createContext } from 'react';

// Holds { user, isAuthenticated, isLoading, login, register, logout, setSession, updateUser }.
// The value is provided by <AuthProvider> and read with the useAuth() hook.
export const AuthContext = createContext(null);
