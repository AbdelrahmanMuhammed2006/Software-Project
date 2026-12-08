import React, { useState } from 'react';

export default function PasswordField({
  id,
  label,
  value,
  onChange,
  placeholder,
  minLength,
  required = true,
  hint
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="mb-3">
      <label className="form-label fw-bold" htmlFor={id}>
        {label}
      </label>
      <div className="input-group">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          className="form-control"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          minLength={minLength}
          required={required}
        />
        <button
          type="button"
          className="btn btn-outline-secondary"
          aria-label="Toggle password visibility"
          onClick={() => setVisible((v) => !v)}
        >
          <i className={`fa-solid ${visible ? 'fa-eye-slash' : 'fa-eye'}`} aria-hidden="true"></i>
        </button>
      </div>
      {hint && <div className="form-text text-danger">{hint}</div>}
    </div>
  );
}
