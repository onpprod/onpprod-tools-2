import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { ApiError } from '../lib/api';

const Login: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  const { login } = useAppStore();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (!username.trim() || !password.trim()) {
      setError('Please fill in all fields.');
      return;
    }

    setLoading(true);
    try {
      const success = await login(username.trim(), password);
      if (success) {
        navigate('/');
      } else {
        setError('Invalid username or password.');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Connection failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="auth-wrap min-h-[60vh] flex items-center justify-center py-6 px-[8%]">
      <div className="auth-card w-full max-w-[420px] p-6 border border-glass-border bg-bg-deep/60 rounded-xl backdrop-blur-md shadow-2xl">
        <h1 className="text-3xl font-semibold text-center mb-6 bg-gradient-to-b from-white to-accent bg-clip-text text-transparent">
          Login
        </h1>
        
        {error && (
          <div className="auth-error text-red-400 text-center text-sm mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form flex flex-col gap-4">
          <div className="auth-field">
            <label className="block mb-2 text-sm font-medium text-text-muted" htmlFor="username">
              Username
            </label>
            <input
              id="username"
              type="text"
              required
              placeholder="Enter your username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg border border-glass-border bg-surface/25 text-white transition-all duration-300 placeholder-text-muted/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div className="auth-field">
            <label className="block mb-2 text-sm font-medium text-text-muted" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg border border-glass-border bg-surface/25 text-white transition-all duration-300 placeholder-text-muted/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 mt-4 rounded-full bg-primary text-bg-deep font-semibold tracking-wider text-sm uppercase transition-all duration-300 border border-primary hover:bg-transparent hover:text-primary hover:shadow-[0_0_30px_rgba(167,235,242,0.35)] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <div className="auth-links text-center mt-6 flex flex-col gap-2">
          <p className="text-sm text-text-muted">
            Don't have an account?{' '}
            <Link to="/register" className="auth-link text-primary font-semibold hover:text-white transition-all duration-200">
              Register here
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
};

export default Login;
