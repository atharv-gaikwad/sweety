import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from './api.js';
import './styles.css';
const SLOTS = {
  morning: 'Morning (fasting)',
  after_breakfast: 'After breakfast',
  after_lunch: 'After lunch',
  after_dinner: 'After dinner'
};
const SLOT_SHORT = {
  morning: 'Fasting',
  after_breakfast: 'Breakfast',
  after_lunch: 'Lunch',
  after_dinner: 'Dinner'
};
const STORAGE = 'sweety-session';
const formatDate = (date) =>
  date
    ? new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
      }).format(new Date(`${date}T00:00:00Z`))
    : 'Not available';
const formatRange = (report) =>
  !report.start
    ? 'No previous month'
    : report.start === report.end
      ? formatDate(report.start)
      : `${formatDate(report.start)} – ${formatDate(report.end)}`;
function loadToken() {
  try {
    return sessionStorage.getItem(STORAGE) || '';
  } catch {
    return '';
  }
}
function saveToken(token) {
  try {
    if (token) sessionStorage.setItem(STORAGE, token);
    else sessionStorage.removeItem(STORAGE);
  } catch {
    /* storage disabled: in-memory session */
  }
}
function Logo() {
  return (
    <div className="brand">
      <span className="brand-icon" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <path d="M16 3C12 10 6 15 6 21a10 10 0 0 0 20 0C26 15 20 10 16 3Z" fill="currentColor" />
          <path
            d="M9 21h4l2-4 3 7 2-3h4"
            stroke="#14594e"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span>
        Sweety<span className="brand-dot">.</span>
      </span>
    </div>
  );
}
function Notice({ children, kind = 'error' }) {
  return children ? (
    <div className={`notice ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  ) : null;
}
function Auth({ onLogin }) {
  const [register, setRegister] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const change = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      onLogin(
        await api(`/auth/${register ? 'register' : 'login'}`, {
          method: 'POST',
          body: register ? form : { email: form.email, password: form.password }
        })
      );
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-layout">
      <section className="auth-intro">
        <Logo />
        <div>
          <p className="eyebrow light">YOUR DAILY HEALTH JOURNAL</p>
          <h1>
            Small readings.
            <br />
            Clearer days.
          </h1>
          <p>
            Keep your glucose readings organised and see your daily and monthly summaries in one
            private place.
          </p>
          <div className="intro-slots">
            {Object.values(SLOT_SHORT).map((s) => (
              <span key={s}>{s}</span>
            ))}
          </div>
        </div>
        <p className="intro-footer">A personal tracking tool. Not medical advice.</p>
      </section>
      <section className="auth-panel">
        <div className="auth-form">
          <p className="eyebrow">WELCOME {register ? 'TO SWEETY' : 'BACK'}</p>
          <h2>{register ? 'Create your account' : 'Sign in to Sweety'}</h2>
          <p className="muted">
            {register
              ? 'Start your personal glucose journal.'
              : 'Access your personal glucose journal.'}
          </p>
          <form onSubmit={submit} className="form-stack">
            <Notice>{error}</Notice>
            {register && (
              <label>
                Full name
                <input
                  name="name"
                  value={form.name}
                  onChange={change}
                  required
                  maxLength={100}
                  autoComplete="name"
                />
              </label>
            )}
            <label>
              Email address
              <input
                name="email"
                type="email"
                value={form.email}
                onChange={change}
                required
                autoComplete="email"
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                value={form.password}
                onChange={change}
                required
                minLength={register ? 8 : undefined}
                autoComplete={register ? 'new-password' : 'current-password'}
              />
              {register && <small>At least 8 characters.</small>}
            </label>
            <button className="primary" disabled={busy}>
              {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
            </button>
          </form>
          <p className="switch">
            {register ? 'Already have an account?' : 'New to Sweety?'}{' '}
            <button
              className="text-button"
              disabled={busy}
              onClick={() => {
                setRegister((r) => !r);
                setError('');
              }}
            >
              {register ? 'Sign in' : 'Create an account'}
            </button>
          </p>
        </div>
      </section>
    </main>
  );
}
function ReadingForm({ initial, date, today, onSave, onCancel, busy, error }) {
  const [form, setForm] = useState(
    initial
      ? { date: initial.date, slot: initial.slot, value: String(initial.value) }
      : { date, slot: '', value: '' }
  );
  const change = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const [validation, setValidation] = useState('');
  function submit(event) {
    event.preventDefault();
    const value = form.value.trim();
    if (!value) return setValidation('Please enter a glucose value.');
    if (!/^\d+$/.test(value) || Number(value) < 40 || Number(value) > 600)
      return setValidation('Value must be between 40 and 600 mg/dl.');
    if (!form.slot) return setValidation('Please select a valid time slot.');
    if (!form.date) return setValidation('Please enter a valid date.');
    if (form.date > today) return setValidation('Date cannot be in the future.');
    setValidation('');
    onSave(form);
  }
  return (
    <section className="panel reading-form" aria-labelledby="form-title">
      <div className="panel-head">
        <div>
          <p className="eyebrow">GLUCOSE JOURNAL</p>
          <h2 id="form-title">{initial ? 'Edit reading' : 'Add a reading'}</h2>
        </div>
        <button className="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
      <form onSubmit={submit} noValidate>
        <Notice>{validation || error}</Notice>
        <div className="form-grid">
          <label>
            Date
            <input
              type="date"
              autoFocus
              required
              name="date"
              value={form.date}
              max={today}
              onChange={change}
            />
          </label>
          <label>
            Time slot
            <select required name="slot" value={form.slot} onChange={change}>
              <option value="">Select a slot</option>
              {Object.entries(SLOTS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Glucose value (mg/dl)
            <input
              required
              name="value"
              type="text"
              inputMode="numeric"
              placeholder="e.g. 105"
              value={form.value}
              onChange={change}
            />
            <small>Whole number from 40 to 600.</small>
          </label>
        </div>
        <div className="form-actions">
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : initial ? 'Save changes' : 'Save reading'}
          </button>
        </div>
      </form>
    </section>
  );
}
function Report({ title, report, daily = false }) {
  return (
    <section className={`panel report ${daily ? 'daily-report' : ''}`}>
      <p className="eyebrow">{daily ? 'SELECTED DAY' : 'PERIOD SUMMARY'}</p>
      <h2>{title}</h2>
      <p className="muted range">{formatRange(report)}</p>
      {report.count === 0 ? (
        <div className="empty small-empty">
          <span aria-hidden="true">○</span>
          <p>No readings for this period yet.</p>
          <small>Highest — · Lowest — · Average — · Count 0</small>
        </div>
      ) : (
        <div className="stats">
          {[
            ['Highest', report.highest, 'mg/dl'],
            ['Lowest', report.lowest, 'mg/dl'],
            ['Average', report.average.toFixed(1), 'mg/dl'],
            ['Readings', report.count, daily ? 'of 4 slots' : 'total']
          ].map(([label, value, unit]) => (
            <div key={label} className="stat">
              <span>{label}</span>
              <strong>{value}</strong>
              <small>{unit}</small>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
function DailyReadings({ readings, onEdit, onDelete, busy }) {
  return (
    <section className="panel details">
      <div className="panel-head">
        <div>
          <p className="eyebrow">DAILY DETAILS</p>
          <h2>Readings by time slot</h2>
        </div>
        <span className="pill">{readings.length} / 4 recorded</span>
      </div>
      {readings.length === 0 && (
        <Notice kind="info">No readings for this date yet. Add your first reading above.</Notice>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Time slot</th>
              <th scope="col">Glucose (mg/dl)</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(SLOTS).map(([slot, label]) => {
              const r = readings.find((item) => item.slot === slot);
              return (
                <tr key={slot}>
                  <th scope="row">{label}</th>
                  <td>
                    {r ? <strong>{r.value}</strong> : <span className="muted">Not recorded</span>}
                  </td>
                  <td>
                    {r ? (
                      <div className="actions">
                        <button
                          className="text-button"
                          aria-label={`Edit ${label}`}
                          disabled={busy}
                          onClick={() => onEdit(r)}
                        >
                          Edit
                        </button>
                        <button
                          className="text-button danger"
                          aria-label={`Delete ${label}`}
                          disabled={busy}
                          onClick={() => onDelete(r)}
                        >
                          Delete
                        </button>
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
function Dashboard({ token, user, onLogout }) {
  const [today, setToday] = useState('');
  const [date, setDate] = useState('');
  const [zone, setZone] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editor, setEditor] = useState(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  async function signOut() {
    setBusy(true);
    try {
      await api('/auth/logout', { token, method: 'POST' });
      onLogout();
    } catch (err) {
      if (err.status === 401) onLogout();
      else
        onLogout(
          'Signed out on this device. The server could not confirm logout. Your token may remain valid until it expires.'
        );
    }
  }
  const handleError = (err) => {
    if (err.status === 401) {
      onLogout();
      return true;
    }
    return false;
  };
  useEffect(() => {
    const controller = new AbortController();
    api('/meta', { signal: controller.signal })
      .then((meta) => {
        setToday(meta.today);
        setDate(meta.today);
        setZone(meta.timeZone);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setReport(null);
    api(`/reports?date=${encodeURIComponent(date)}`, { token, signal: controller.signal })
      .then(setReport)
      .catch((err) => {
        if (err.name !== 'AbortError' && !handleError(err)) setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [date, revision, token]);
  const open = (reading) => {
    setEditor({ reading });
    setFormError('');
    setSuccess('');
  };
  const refresh = () => setRevision((r) => r + 1);
  async function save(form) {
    setBusy(true);
    setFormError('');
    setSuccess('');
    try {
      const item = editor.reading;
      await api(item ? `/readings/${item.id}` : '/readings', {
        token,
        method: item ? 'PUT' : 'POST',
        body: form
      });
      setEditor(null);
      setSuccess(item ? 'Reading updated successfully.' : 'Reading added successfully.');
      setDate(form.date);
      refresh();
    } catch (err) {
      if (!handleError(err)) setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(reading) {
    if (
      !window.confirm(`Delete the ${SLOTS[reading.slot]} reading for ${formatDate(reading.date)}?`)
    )
      return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api(`/readings/${reading.id}`, { token, method: 'DELETE' });
      setEditor(null);
      setSuccess('Reading deleted successfully.');
      refresh();
    } catch (err) {
      if (!handleError(err)) setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Logo />
          <div className="account">
            <span className="avatar" aria-hidden="true">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="account-name">{user.name}</span>
            <button className="secondary" onClick={signOut} disabled={busy}>
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="dashboard">
        <div className="page-heading">
          <div>
            <p className="eyebrow">PERSONAL GLUCOSE TRACKER</p>
            <h1>Your glucose journal</h1>
            <p className="muted">Track up to four readings a day and review your history.</p>
          </div>
          <button
            className="primary add"
            onClick={() => open(null)}
            disabled={!today || busy || !!editor}
          >
            + Add reading
          </button>
        </div>
        <section className="date-bar">
          <label htmlFor="selected-date">Report date</label>
          <input
            id="selected-date"
            type="date"
            value={date}
            max={today}
            onChange={(e) => {
              if (e.target.value) {
                setDate(e.target.value);
                setEditor(null);
                setSuccess('');
              }
            }}
            disabled={!today || busy}
          />
          <button
            className="text-button"
            onClick={() => {
              setDate(today);
              setEditor(null);
              setSuccess('');
            }}
            disabled={!today || busy}
          >
            Today
          </button>
          <span className="date-zone muted">{zone}</span>
        </section>
        <Notice kind="success">{success}</Notice>
        <Notice>{error}</Notice>
        {editor && (
          <ReadingForm
            key={editor.reading?.id ?? 'new'}
            initial={editor.reading}
            date={date}
            today={today}
            onSave={save}
            onCancel={() => setEditor(null)}
            busy={busy}
            error={formError}
          />
        )}
        <div aria-busy={loading}>
          {loading ? (
            <section className="panel empty" role="status">
              Loading your reports…
            </section>
          ) : report && report.date === date ? (
            <div className="report-layout">
              <Report title="Daily report" report={report.daily} daily />
              <DailyReadings
                readings={report.daily.readings}
                onEdit={open}
                onDelete={remove}
                busy={busy || !!editor}
              />
              <div className="monthly-grid">
                <Report title="Month-to-date" report={report.monthToDate} />
                <Report title="Monthly report · previous month" report={report.monthly} />
              </div>
            </div>
          ) : (
            error && (
              <button
                className="secondary"
                onClick={() => (today ? refresh() : window.location.reload())}
              >
                Try again
              </button>
            )
          )}
        </div>
        <footer>
          All readings are recorded in mg/dl. Sweety is a tracking tool, not medical advice.
        </footer>
      </main>
    </>
  );
}
function App() {
  const [token, setToken] = useState(loadToken);
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(!!token);
  const [authError, setAuthError] = useState('');
  const logout = (message = '') => {
    saveToken('');
    setToken('');
    setUser(null);
    setChecking(false);
    setAuthError(message);
  };
  const login = (data) => {
    saveToken(data.token);
    setToken(data.token);
    setUser(data.user);
    setChecking(false);
    setAuthError('');
  };
  useEffect(() => {
    if (!token || user) return;
    const controller = new AbortController();
    api('/auth/me', { token, signal: controller.signal })
      .then((data) => {
        setUser(data.user);
        setChecking(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        logout();
        setAuthError(err.message);
      });
    return () => controller.abort();
  }, [token, user]);
  if (checking)
    return (
      <main className="loading-screen" role="status">
        <Logo />
        Checking your session…
      </main>
    );
  return token && user ? (
    <Dashboard token={token} user={user} onLogout={logout} />
  ) : (
    <>
      <Notice>{authError}</Notice>
      <Auth onLogin={login} />
    </>
  );
}
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
