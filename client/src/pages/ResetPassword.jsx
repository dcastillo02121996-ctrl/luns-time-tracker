import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { AuthShell, AuthField } from '../components/auth/AuthShell';

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      await api.resetPassword(token, password);
      setDone(true);
      setTimeout(() => navigate('/login'), 2500);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <AuthShell title="LUNS" subtitle="Invalid reset link" variant="signin">
        <p className="auth-signin-hint mb-4">This link is missing or expired. Request a new one.</p>
        <Link to="/forgot-password" className="auth-signin-btn inline-block text-center w-full py-2.5">Forgot password</Link>
      </AuthShell>
    );
  }

  if (done) {
    return (
      <AuthShell title="LUNS" subtitle="Password updated" variant="signin">
        <p className="auth-signin-success">Your password has been changed. Redirecting to sign in…</p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="LUNS" subtitle="Set new password" variant="signin">
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="auth-signin-hint">Choose a strong password (8+ characters).</p>
        <AuthField signin label="New password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
        <AuthField signin label="Confirm password" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={8} autoComplete="new-password" />
        {error && <p className="auth-signin-error">{error}</p>}
        <button type="submit" disabled={loading} className="auth-signin-btn w-full py-2.5">
          {loading ? 'Saving…' : 'Update password'}
        </button>
      </form>
    </AuthShell>
  );
}
