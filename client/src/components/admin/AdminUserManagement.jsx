import { useState, useEffect } from 'react';
import { api } from '../../lib/api';

const ROLES = [
  { id: 'employee', label: 'Employee' },
  { id: 'manager', label: 'Manager' },
  { id: 'admin', label: 'Admin' },
];

export default function AdminUserManagement() {
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [resetUserId, setResetUserId] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [form, setForm] = useState({
    name: '', email: '', password: '', role: 'employee', jobTitle: '', departmentId: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    api.users().then(setUsers).catch(console.error);
    api.departments().then(setDepartments).catch(console.error);
  };

  useEffect(() => { load(); }, []);

  const createUser = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      await api.createUser({
        ...form,
        departmentId: form.departmentId || undefined,
      });
      setForm({ name: '', email: '', password: '', role: 'employee', jobTitle: '', departmentId: '' });
      setShowCreate(false);
      setSuccess('Account created successfully');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const adminReset = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const res = await api.adminResetPassword(resetUserId, newPassword);
      setResetUserId(null);
      setNewPassword('');
      setSuccess(res.message || 'Password updated');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const resetTarget = users.find((u) => u.id === resetUserId);

  return (
    <div className="space-y-6">
      {error && <p className="text-red-600 text-sm">{error}</p>}
      {success && <p className="text-emerald-600 text-sm">{success}</p>}

      <div className="flex flex-wrap justify-between gap-3 items-center">
        <p className="text-sm text-slate-500">Create accounts and reset passwords for your team.</p>
        <button type="button" onClick={() => setShowCreate(!showCreate)} className="btn-primary text-sm py-2 px-4">
          {showCreate ? 'Cancel' : '+ Create account'}
        </button>
      </div>

      {showCreate && (
        <form onSubmit={createUser} className="card p-6 space-y-4 max-w-lg">
          <h3 className="font-semibold text-slate-900 dark:text-white">New user account</h3>
          <input required placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
          <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
          <input required type="password" placeholder="Temporary password (8+ chars)" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600">
            {ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
          <input placeholder="Job title (optional)" value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
          <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600">
            <option value="">No department</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <button type="submit" disabled={busy} className="btn-primary text-sm py-2 px-4">Create account</button>
        </form>
      )}

      {resetUserId && (
        <form onSubmit={adminReset} className="card p-6 space-y-4 max-w-lg border-l-4 border-l-amber-500">
          <h3 className="font-semibold">Reset password — {resetTarget?.name}</h3>
          <input required type="password" placeholder="New password (8+ characters)" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="btn-primary text-sm py-2 px-4">Update password</button>
            <button type="button" onClick={() => { setResetUserId(null); setNewPassword(''); }} className="btn-secondary text-sm py-2 px-4">Cancel</button>
          </div>
        </form>
      )}

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-left">
            <tr>
              <th className="px-4 py-3 font-semibold">Name</th>
              <th className="px-4 py-3 font-semibold">Email</th>
              <th className="px-4 py-3 font-semibold">Role</th>
              <th className="px-4 py-3 font-semibold"></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-slate-100 dark:border-slate-700">
                <td className="px-4 py-3 font-medium">{u.name}</td>
                <td className="px-4 py-3 text-slate-500">{u.email}</td>
                <td className="px-4 py-3 capitalize">{u.role}</td>
                <td className="px-4 py-3">
                  <button type="button" onClick={() => setResetUserId(u.id)} className="text-amber-600 text-sm hover:underline">
                    Reset password
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
