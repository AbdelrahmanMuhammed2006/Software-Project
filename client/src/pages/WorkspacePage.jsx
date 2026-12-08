import React from 'react';
import { Link } from 'react-router-dom';

export default function WorkspacePage() {
  return (
    <div className="d-flex flex-column min-vh-100">
      <nav className="navbar navbar-dark navbar-orvba px-3 py-2" aria-label="Workspace navigation">
        <div className="container-fluid">
          <Link className="navbar-brand fw-bold" to="/">
            <i className="fa-solid fa-car-burst text-warning me-2" aria-hidden="true"></i>
            ORVBA Simultaneous Multi-Role Workspace
          </Link>
          <div className="d-flex flex-wrap gap-2">
            <a href="/user" target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-light">
              User Tab
            </a>
            <a href="/mechanic" target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-light">
              Mechanic Tab
            </a>
            <a href="/mechanic?fresh=1" target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-warning">
              2nd Mechanic Tab
            </a>
            <a href="/admin" target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-info">
              Admin Tab
            </a>
            <Link to="/" className="btn btn-sm btn-light text-dark">
              Home
            </Link>
          </div>
        </div>
      </nav>

      <main className="workspace-grid">
        <section className="workspace-pane" aria-label="User Portal Panel">
          <div className="bg-primary text-white px-3 py-2 fw-bold d-flex justify-content-between align-items-center">
            <span>User Portal</span>
            <a href="/user" target="_blank" rel="noreferrer" className="text-white small" aria-label="Open User Portal in new tab">
              <i className="fa-solid fa-up-right-from-square" aria-hidden="true"></i>
            </a>
          </div>
          <iframe src="/user" title="User Portal" />
        </section>

        <section className="workspace-pane" aria-label="Mechanic Portal Panel">
          <div className="bg-success text-white px-3 py-2 fw-bold d-flex justify-content-between align-items-center">
            <span>Mechanic Portal</span>
            <a href="/mechanic" target="_blank" rel="noreferrer" className="text-white small" aria-label="Open Mechanic Portal in new tab">
              <i className="fa-solid fa-up-right-from-square" aria-hidden="true"></i>
            </a>
          </div>
          <iframe src="/mechanic" title="Mechanic Portal" />
        </section>

        <section className="workspace-pane" aria-label="Admin Portal Panel">
          <div className="bg-dark text-white px-3 py-2 fw-bold d-flex justify-content-between align-items-center">
            <span>Admin Portal</span>
            <a href="/admin" target="_blank" rel="noreferrer" className="text-white small" aria-label="Open Admin Portal in new tab">
              <i className="fa-solid fa-up-right-from-square" aria-hidden="true"></i>
            </a>
          </div>
          <iframe src="/admin" title="Admin Portal" />
        </section>
      </main>
    </div>
  );
}
