import React, { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';

export default function Navbar({ role, isAuthenticated, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <nav className="navbar navbar-expand-lg navbar-dark navbar-orvba sticky-top" aria-label="Primary navigation">
        <div className="container">
          <Link className="navbar-brand fw-bold" to="/">
            <i className="fa-solid fa-car-burst text-warning me-2" aria-hidden="true"></i>
            ORVBA
            {role && (
              <span className="badge bg-warning text-dark ms-2 text-capitalize">{role}</span>
            )}
          </Link>
          <button
            className="navbar-toggler"
            type="button"
            aria-expanded={menuOpen}
            aria-label="Toggle navigation menu"
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span className="navbar-toggler-icon"></span>
          </button>
          <div className={`collapse navbar-collapse ${menuOpen ? 'show' : ''}`}>
            <ul className="navbar-nav ms-auto gap-1 align-items-lg-center">
              <li className="nav-item">
                <NavLink className="nav-link" to="/user" onClick={() => setMenuOpen(false)}>
                  <i className="fa-solid fa-car me-1" aria-hidden="true"></i> User
                </NavLink>
              </li>
              <li className="nav-item">
                <NavLink className="nav-link" to="/mechanic" onClick={() => setMenuOpen(false)}>
                  <i className="fa-solid fa-wrench me-1" aria-hidden="true"></i> Mechanic
                </NavLink>
              </li>
              <li className="nav-item">
                <NavLink className="nav-link" to="/admin" onClick={() => setMenuOpen(false)}>
                  <i className="fa-solid fa-shield-halved me-1" aria-hidden="true"></i> Admin
                </NavLink>
              </li>
              <li className="nav-item">
                <NavLink className="nav-link" to="/workspace" onClick={() => setMenuOpen(false)}>
                  <i className="fa-solid fa-table-columns me-1" aria-hidden="true"></i> Split View
                </NavLink>
              </li>
              <li className="nav-item">
                <a className="nav-link" href="/api/v1/docs" target="_blank" rel="noreferrer">
                  <i className="fa-solid fa-book me-1" aria-hidden="true"></i> API Docs
                </a>
              </li>
              {isAuthenticated && onLogout && (
                <li className="nav-item ms-lg-2">
                  <button type="button" className="btn btn-sm btn-danger fw-bold" onClick={onLogout}>
                    <i className="fa-solid fa-power-off me-1" aria-hidden="true"></i> Logout
                  </button>
                </li>
              )}
            </ul>
          </div>
        </div>
      </nav>
    </>
  );
}
