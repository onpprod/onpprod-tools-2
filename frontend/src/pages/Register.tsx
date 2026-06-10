import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { ApiError } from '../lib/api';

const Register: React.FC = () => {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  const { register } = useAppStore();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !email.trim() || !password.trim()) {
      setError('Please fill in all fields.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const success = await register(username.trim(), email.trim(), password);
      if (success) {
        navigate('/');
      } else {
        setError('Registration failed. Username may already be in use.');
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
          Register
        </h1>

        {error && (
          <div className="auth-error text-red-400 text-center text-sm mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form flex flex-col gap-4">
          <div className="auth-field">
            <label className="block mb-1 text-sm font-medium text-text-muted" htmlFor="username">
              Username
            </label>
            <input
              id="username"
              type="text"
              required
              placeholder="Choose a username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-2 rounded-lg border border-glass-border bg-surface/25 text-white transition-all duration-300 placeholder-text-muted/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div className="auth-field">
            <label className="block mb-1 text-sm font-medium text-text-muted" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2 rounded-lg border border-glass-border bg-surface/25 text-white transition-all duration-300 placeholder-text-muted/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div className="auth-field">
            <label className="block mb-1 text-sm font-medium text-text-muted" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              placeholder="Create a password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2 rounded-lg border border-glass-border bg-surface/25 text-white transition-all duration-300 placeholder-text-muted/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div className="auth-field">
            <label className="block mb-1 text-sm font-medium text-text-muted" htmlFor="confirmPassword">
              Confirm Password
            </label>
            <input
              id="confirmPassword"
              type="password"
              required
              placeholder="Confirm your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-4 py-2 rounded-lg border border-glass-border bg-surface/25 text-white transition-all duration-300 placeholder-text-muted/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 mt-4 rounded-full bg-primary text-bg-deep font-semibold tracking-wider text-sm uppercase transition-all duration-300 border border-primary hover:bg-transparent hover:text-primary hover:shadow-[0_0_30px_rgba(167,235,242,0.35)] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Registering...' : 'Register'}
          </button>
        </form>

        <div className="auth-links text-center mt-6">
          <p className="text-sm text-text-muted">
            Already have an account?{' '}
            <Link to="/login" className="auth-link text-primary font-semibold hover:text-white transition-all duration-200">
              Login here
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
};

export default Register;
