import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { AuthShell, AuthField } from '../components/auth/AuthShell';

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="LUNS" subtitle="Workforce Time & Activity Management" variant="signin">
      <form onSubmit={handleSubmit} className="space-y-4">
        <AuthField signin label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        <AuthField signin label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        {error && <p className="auth-signin-error">{error}</p>}
        <button type="submit" disabled={loading} className="auth-signin-btn w-full py-2.5">
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
        <div className="flex flex-wrap justify-between gap-2 pt-1 text-sm">
          <Link to="/forgot-password" className="auth-signin-link">Forgot password?</Link>
          <Link to="/register" className="auth-signin-link">Create account</Link>
        </div>
      </form>
    </AuthShell>
  );
}
