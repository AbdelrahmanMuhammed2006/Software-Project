import React, { useState, useEffect } from 'react';
import PasswordField from './PasswordField';

export default function AuthPanel({ role, title, subtitle, apiCall, onAuthenticated }) {
  const [tab, setTab] = useState('login');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const [ident, setIdent] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regVehicle, setRegVehicle] = useState('');
  const [regLocation, setRegLocation] = useState('');
  const [regSpecialty, setRegSpecialty] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regCategories, setRegCategories] = useState([]);
  const [categories, setCategories] = useState([]);

  const [forgotEmail, setForgotEmail] = useState('');
  const [otpPreview, setOtpPreview] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    if (role === 'mechanic') {
      fetch('/api/v1/categories')
        .then((r) => r.json())
        .then((d) => setCategories(d.categories || []))
        .catch(() => {});
    }
  }, [role]);

  const emailInvalid =
    regEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())
      ? 'Enter a valid email address.'
      : '';
  const phoneInvalid =
    regPhone && regPhone.trim().length < 7 ? 'Phone must be at least 7 characters.' : '';
  const regPassHint =
    regPassword && regPassword.length < 8 ? 'Password must be at least 8 characters.' : '';

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const endpoint = `/api/v1/${role}/auth/login`;
      const payload = role === 'admin' ? { username: ident, password } : { ident, password };
      const data = await apiCall(endpoint, { method: 'POST', body: payload });
      const profile = data[role];
      onAuthenticated(data.token, data.refreshToken, profile, remember);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    if (emailInvalid || phoneInvalid || regPassHint) return;
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const body =
        role === 'mechanic'
          ? {
              name: regName,
              email: regEmail,
              phone: regPhone,
              location: regLocation,
              specialty: regSpecialty,
              categoryIds: regCategories,
              password: regPassword
            }
          : {
              name: regName,
              email: regEmail,
              phone: regPhone,
              vehicleInfo: regVehicle,
              password: regPassword
            };
      const data = await apiCall(`/api/v1/${role}/auth/register`, { method: 'POST', body });
      if (role === 'user' && data.token) {
        onAuthenticated(data.token, data.refreshToken, data.user, false);
      } else {
        setNotice(data.message);
        setTab('login');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestOtp(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const data = await apiCall(`/api/v1/${role}/auth/forgot-password`, {
        method: 'POST',
        body: { email: forgotEmail }
      });
      setOtpPreview(data.demoOtp ? `${data.message} Demo OTP: ${data.demoOtp}` : data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleResetOtp(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiCall(`/api/v1/${role}/auth/reset-password`, {
        method: 'POST',
        body: { email: forgotEmail, otp: otpCode, newPassword }
      });
      setNotice(data.message);
      setOtpPreview('');
      setTab('login');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function toggleCategory(catId) {
    setRegCategories((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  }

  return (
    <div className="row justify-content-center my-4">
      <div className="col-md-7 col-lg-5">
        <div className="card shadow-lg">
          <div className="card-header bg-white pt-4 pb-2 border-0 text-center">
            <h2 className="h4 fw-bold text-primary mb-1">{title}</h2>
            <p className="text-muted small mb-3">{subtitle}</p>
            {role !== 'admin' && (
              <div className="nav nav-pills nav-fill bg-light p-1 rounded" role="tablist">
                <button
                  type="button"
                  className={`nav-link ${tab === 'login' ? 'active' : ''}`}
                  onClick={() => {
                    setTab('login');
                    setError('');
                  }}
                >
                  Login
                </button>
                <button
                  type="button"
                  className={`nav-link ${tab === 'register' ? 'active' : ''}`}
                  onClick={() => {
                    setTab('register');
                    setError('');
                  }}
                >
                  Register
                </button>
                <button
                  type="button"
                  className={`nav-link ${tab === 'forgot' ? 'active' : ''}`}
                  onClick={() => {
                    setTab('forgot');
                    setError('');
                  }}
                >
                  Reset Password
                </button>
              </div>
            )}
          </div>

          <div className="card-body p-4">
            {error && (
              <div className="alert alert-danger py-2" role="alert">
                {error}
              </div>
            )}
            {notice && (
              <div className="alert alert-success py-2" role="status">
                {notice}
              </div>
            )}

            {tab === 'login' && (
              <form onSubmit={handleLogin}>
                <div className="mb-3">
                  <label className="form-label fw-bold" htmlFor={`${role}-ident`}>
                    {role === 'admin' ? 'Admin Username' : 'Email or Phone'}
                  </label>
                  <input
                    id={`${role}-ident`}
                    type="text"
                    className="form-control"
                    value={ident}
                    onChange={(e) => setIdent(e.target.value)}
                    placeholder={role === 'admin' ? 'Enter username' : 'Enter email or phone'}
                    required
                  />
                </div>
                <PasswordField
                  id={`${role}-login-pass`}
                  label="Password"
                  value={password}
                  onChange={setPassword}
                  placeholder="Enter password"
                />
                <div className="form-check mb-3">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id={`${role}-remember`}
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  <label className="form-check-label text-muted" htmlFor={`${role}-remember`}>
                    Remember this {role} session
                  </label>
                </div>
                <button type="submit" className="btn btn-primary w-100 py-2 fw-bold" disabled={loading}>
                  {loading ? 'Signing in...' : `Login as ${role}`}
                </button>
              </form>
            )}

            {tab === 'register' && role !== 'admin' && (
              <form onSubmit={handleRegister}>
                <div className="mb-3">
                  <label className="form-label fw-bold" htmlFor={`${role}-reg-name`}>
                    {role === 'mechanic' ? 'Mechanic / Garage Name' : 'Full Name'}
                  </label>
                  <input
                    id={`${role}-reg-name`}
                    type="text"
                    className="form-control"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    required
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label fw-bold" htmlFor={`${role}-reg-email`}>
                    Email Address
                  </label>
                  <input
                    id={`${role}-reg-email`}
                    type="email"
                    className="form-control"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    required
                  />
                  {emailInvalid && <div className="form-text text-danger">{emailInvalid}</div>}
                </div>
                <div className="mb-3">
                  <label className="form-label fw-bold" htmlFor={`${role}-reg-phone`}>
                    Phone Number
                  </label>
                  <input
                    id={`${role}-reg-phone`}
                    type="text"
                    className="form-control"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    required
                  />
                  {phoneInvalid && <div className="form-text text-danger">{phoneInvalid}</div>}
                </div>
                {role === 'user' ? (
                  <div className="mb-3">
                    <label className="form-label fw-bold" htmlFor="user-reg-vehicle">
                      Vehicle Model (Optional)
                    </label>
                    <input
                      id="user-reg-vehicle"
                      type="text"
                      className="form-control"
                      value={regVehicle}
                      onChange={(e) => setRegVehicle(e.target.value)}
                      placeholder="e.g., Hyundai Tucson 2022"
                    />
                  </div>
                ) : (
                  <>
                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="mech-reg-location">
                        Workshop Location
                      </label>
                      <input
                        id="mech-reg-location"
                        type="text"
                        className="form-control"
                        value={regLocation}
                        onChange={(e) => setRegLocation(e.target.value)}
                        placeholder="e.g., Nasr City, Cairo"
                        required
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="mech-reg-spec">
                        Specialty Summary
                      </label>
                      <input
                        id="mech-reg-spec"
                        type="text"
                        className="form-control"
                        value={regSpecialty}
                        onChange={(e) => setRegSpecialty(e.target.value)}
                        placeholder="e.g., Engine & Battery"
                      />
                    </div>
                    {categories.length > 0 && (
                      <div className="mb-3">
                        <span className="form-label fw-bold d-block">Service Categories</span>
                        <div className="d-flex flex-wrap gap-2">
                          {categories.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              className={`btn btn-sm ${
                                regCategories.includes(cat.id)
                                  ? 'btn-success'
                                  : 'btn-outline-secondary'
                              }`}
                              onClick={() => toggleCategory(cat.id)}
                            >
                              {cat.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
                <PasswordField
                  id={`${role}-reg-pass`}
                  label="Password"
                  value={regPassword}
                  onChange={setRegPassword}
                  minLength={8}
                  placeholder="At least 8 characters"
                  hint={regPassHint}
                />
                <button type="submit" className="btn btn-success w-100 py-2 fw-bold" disabled={loading}>
                  {loading ? 'Creating account...' : 'Create Account'}
                </button>
              </form>
            )}

            {tab === 'forgot' && role !== 'admin' && (
              <div>
                <form onSubmit={handleRequestOtp}>
                  <div className="mb-3">
                    <label className="form-label fw-bold" htmlFor={`${role}-forgot-email`}>
                      Registered Email
                    </label>
                    <input
                      id={`${role}-forgot-email`}
                      type="email"
                      className="form-control"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      required
                    />
                  </div>
                  <button type="submit" className="btn btn-warning text-dark w-100 fw-bold" disabled={loading}>
                    Send Reset OTP
                  </button>
                </form>
                {otpPreview && (
                  <>
                    <div className="alert alert-info mt-3 py-2">{otpPreview}</div>
                    <form onSubmit={handleResetOtp} className="mt-2">
                      <div className="mb-3">
                        <label className="form-label fw-bold" htmlFor={`${role}-otp-code`}>
                          6-Digit OTP
                        </label>
                        <input
                          id={`${role}-otp-code`}
                          type="text"
                          className="form-control text-center fw-bold"
                          maxLength={6}
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value)}
                          required
                        />
                      </div>
                      <PasswordField
                        id={`${role}-otp-newpass`}
                        label="New Password"
                        value={newPassword}
                        onChange={setNewPassword}
                        minLength={8}
                      />
                      <button type="submit" className="btn btn-success w-100 fw-bold" disabled={loading}>
                        Verify &amp; Reset Password
                      </button>
                    </form>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
