import React from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';

export default function HomePage() {
  return (
    <div className="d-flex flex-column min-vh-100">
      <Navbar />
      <main id="main-content" className="container py-5 flex-grow-1">
        <section className="hero-banner text-center mb-5">
          <div className="mx-auto" style={{ maxWidth: '840px' }}>
            <span className="badge bg-warning text-dark px-3 py-2 rounded-pill mb-3 fw-bold">
              <i className="fa-solid fa-bolt me-1" aria-hidden="true"></i> Real-Time WebSocket Dispatch &amp; Split RBAC Portals
            </span>
            <h1 className="display-5 fw-bold mb-3">Stuck on the Road? Instant Assistance Nearby.</h1>
            <p className="lead mb-4 opacity-90">
              Broadcast your breakdown request to all nearby online mechanics at once — the first mechanic to accept claims the job while it disappears from others, or search and choose a specific workshop directly.
            </p>
            <div className="d-flex flex-wrap justify-content-center gap-3">
              <Link to="/user" className="btn btn-warning text-dark btn-lg px-4 py-2 rounded-pill fw-bold shadow">
                <i className="fa-solid fa-car me-2" aria-hidden="true"></i> User Portal
              </Link>
              <Link to="/mechanic" className="btn btn-outline-light btn-lg px-4 py-2 rounded-pill fw-bold">
                <i className="fa-solid fa-wrench me-2" aria-hidden="true"></i> Mechanic Portal
              </Link>
              <Link to="/admin" className="btn btn-outline-info btn-lg px-4 py-2 rounded-pill fw-bold">
                <i className="fa-solid fa-user-shield me-2" aria-hidden="true"></i> Admin Portal
              </Link>
              <Link to="/workspace" className="btn btn-light text-dark btn-lg px-4 py-2 rounded-pill fw-bold">
                <i className="fa-solid fa-table-columns me-2" aria-hidden="true"></i> Split Multi-Role View
              </Link>
            </div>
          </div>
        </section>

        <section className="row g-4 mb-5" aria-label="Role Portals">
          <div className="col-md-4">
            <div className="card card-hover shadow-sm h-100 p-4">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <span className="badge bg-primary px-3 py-2">Vehicle Owner</span>
                <i className="fa-solid fa-car-side fa-2x text-primary" aria-hidden="true"></i>
              </div>
              <h2 className="h4 fw-bold">User Portal</h2>
              <p className="text-muted small flex-grow-1">
                Broadcast requests with GPS &amp; photo uploads, or search &amp; select a mechanic. Chat live, pay service invoices, and rate completed repairs.
              </p>
              <Link to="/user" className="btn btn-primary w-100 fw-bold">
                Open User Portal
              </Link>
            </div>
          </div>

          <div className="col-md-4">
            <div className="card card-hover shadow-sm h-100 p-4">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <span className="badge bg-success px-3 py-2">Service Provider</span>
                <i className="fa-solid fa-wrench fa-2x text-success" aria-hidden="true"></i>
              </div>
              <h2 className="h4 fw-bold">Mechanic Portal</h2>
              <p className="text-muted small flex-grow-1">
                Toggle availability, receive real-time nearby broadcast jobs (first-to-accept wins), chat with drivers, and issue service invoices.
              </p>
              <div className="d-grid gap-2">
                <Link to="/mechanic" className="btn btn-success fw-bold">
                  Open Mechanic Portal
                </Link>
                <a href="/mechanic?fresh=1" target="_blank" rel="noreferrer" className="btn btn-outline-success btn-sm">
                  Open 2nd Mechanic Tab
                </a>
              </div>
            </div>
          </div>

          <div className="col-md-4">
            <div className="card card-hover shadow-sm h-100 p-4">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <span className="badge bg-dark px-3 py-2">Administrator</span>
                <i className="fa-solid fa-shield-halved fa-2x text-dark" aria-hidden="true"></i>
              </div>
              <h2 className="h4 fw-bold">Admin Portal</h2>
              <p className="text-muted small flex-grow-1">
                Interactive analytics charts, mechanic approvals, service categories, payment logs, background job queue controls, and feedback moderation.
              </p>
              <Link to="/admin" className="btn btn-dark w-100 fw-bold">
                Open Admin Portal
              </Link>
            </div>
          </div>
        </section>
      </main>
      <footer className="bg-dark text-white text-center py-3 mt-auto">
        <div className="container">
          <p className="mb-0 small">
            &copy; 2026 ORVBA System &bull; React + Node.js/Express + Socket.IO + MongoDB &bull;{' '}
            <a href="/api/v1/docs" target="_blank" rel="noreferrer" className="text-warning">
              OpenAPI Swagger Docs
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
