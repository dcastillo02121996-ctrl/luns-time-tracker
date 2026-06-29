import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { AuthShell, AuthField } from '../components/auth/AuthShell';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [devUrl, setDevUrl] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setDevUrl('');
    setLoading(true);
    try {
      const res = await api.forgotPassword(email);
      setMessage(res.message);
      if (res.devResetUrl) setDevUrl(res.devResetUrl);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="LUNS" subtitle="Forgot password" variant="signin">
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="auth-signin-hint">Enter your email and we&apos;ll send you a reset link.</p>
        <AuthField signin label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        {error && <p className="auth-signin-error">{error}</p>}
        {message && <p className="auth-signin-success">{message}</p>}
        {devUrl && (
          <div className="auth-signin-dev-box">
            <p className="auth-signin-dev-label">Dev mode — reset link:</p>
            <a href={devUrl} className="auth-signin-link break-all">{devUrl}</a>
          </div>
        )}
        <button type="submit" disabled={loading} className="auth-signin-btn w-full py-2.5">
          {loading ? 'Sending…' : 'Send reset link'}
        </button>
        <p className="auth-signin-muted pt-1">
          <Link to="/login" className="auth-signin-link">← Back to sign in</Link>
        </p>
      </form>
    </AuthShell>
  );
}
