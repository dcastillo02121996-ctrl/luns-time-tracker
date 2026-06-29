import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { AuthShell, AuthField } from '../components/auth/AuthShell';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      await register({
        name: form.name,
        email: form.email,
        password: form.password,
      });
      navigate('/main');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="LUNS" subtitle="Create employee account" variant="signin">
      <form onSubmit={handleSubmit} className="space-y-4">
        <AuthField signin label="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoComplete="name" />
        <AuthField signin label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required autoComplete="email" />
        <AuthField signin label="Password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} autoComplete="new-password" />
        <AuthField signin label="Confirm password" type="password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} required minLength={8} autoComplete="new-password" />
        {error && <p className="auth-signin-error">{error}</p>}
        <button type="submit" disabled={loading} className="auth-signin-btn w-full py-2.5">
          {loading ? 'Creating account…' : 'Create account'}
        </button>
        <p className="auth-signin-muted pt-1">
          Already have an account? <Link to="/login" className="auth-signin-link">Sign in</Link>
        </p>
      </form>
    </AuthShell>
  );
}
