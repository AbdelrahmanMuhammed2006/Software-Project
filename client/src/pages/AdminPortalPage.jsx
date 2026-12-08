import React, { useState, useEffect, useCallback } from 'react';
import Navbar from '../components/Navbar';
import AuthPanel from '../components/AuthPanel';
import ProtectedPortalGuard from '../components/ProtectedPortalGuard';
import { StatusBadge, UrgencyBadge } from '../components/StatusBadge';
import PaginationBar from '../components/PaginationBar';
import AdminCharts from '../components/AdminCharts';
import PasswordField from '../components/PasswordField';
import { useRoleSession, createRoleSocket } from '../context/RoleSessionContext';

export default function AdminPortalPage() {
  const { session, saveSession, clearSession, apiCall } = useRoleSession('admin');
  const [activeTab, setActiveTab] = useState('mechanics');
  const [alert, setAlert] = useState(null);

  const [stats, setStats] = useState({});
  const [charts, setCharts] = useState(null);

  const [mechanics, setMechanics] = useState([]);
  const [mechPagination, setMechPagination] = useState(null);
  const [mechStatusFilter, setMechStatusFilter] = useState('');
  const [mechSearch, setMechSearch] = useState('');

  const [requests, setRequests] = useState([]);
  const [reqPagination, setReqPagination] = useState(null);
  const [reqTypeFilter, setReqTypeFilter] = useState('');
  const [reqStatusFilter, setReqStatusFilter] = useState('');
  const [reqSearch, setReqSearch] = useState('');

  const [users, setUsers] = useState([]);
  const [userPagination, setUserPagination] = useState(null);
  const [userSearch, setUserSearch] = useState('');

  const [feedbacks, setFeedbacks] = useState([]);
  const [fbPagination, setFbPagination] = useState(null);
  const [fbRoleFilter, setFbRoleFilter] = useState('');

  const [categories, setCategories] = useState([]);
  const [newCatName, setNewCatName] = useState('');
  const [newCatEstimate, setNewCatEstimate] = useState('30');
  const [newCatDesc, setNewCatDesc] = useState('');

  const [payments, setPayments] = useState([]);
  const [payPagination, setPayPagination] = useState(null);
  const [jobs, setJobs] = useState([]);

  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');

  const notify = useCallback((type, text) => {
    setAlert({ type, text });
  }, []);

  const loadOverview = useCallback(async () => {
    const data = await apiCall('/api/v1/admin/overview');
    setStats(data.stats || {});
    setCharts(data.charts || null);
  }, [apiCall]);

  const loadMechanics = useCallback(
    async (page = 1) => {
      const params = new URLSearchParams({ page: String(page), limit: '8' });
      if (mechStatusFilter) params.set('status', mechStatusFilter);
      if (mechSearch.trim()) params.set('search', mechSearch.trim());
      const data = await apiCall(`/api/v1/admin/mechanics?${params.toString()}`);
      setMechanics(data.mechanics || []);
      setMechPagination(data.pagination || null);
    },
    [apiCall, mechStatusFilter, mechSearch]
  );

  const loadRequests = useCallback(
    async (page = 1) => {
      const params = new URLSearchParams({ page: String(page), limit: '8' });
      if (reqTypeFilter) params.set('type', reqTypeFilter);
      if (reqStatusFilter) params.set('status', reqStatusFilter);
      if (reqSearch.trim()) params.set('search', reqSearch.trim());
      const data = await apiCall(`/api/v1/admin/requests?${params.toString()}`);
      setRequests(data.requests || []);
      setReqPagination(data.pagination || null);
    },
    [apiCall, reqTypeFilter, reqStatusFilter, reqSearch]
  );

  const loadUsers = useCallback(
    async (page = 1) => {
      const params = new URLSearchParams({ page: String(page), limit: '8' });
      if (userSearch.trim()) params.set('search', userSearch.trim());
      const data = await apiCall(`/api/v1/admin/users?${params.toString()}`);
      setUsers(data.users || []);
      setUserPagination(data.pagination || null);
    },
    [apiCall, userSearch]
  );

  const loadFeedbacks = useCallback(
    async (page = 1) => {
      const params = new URLSearchParams({ page: String(page), limit: '8' });
      if (fbRoleFilter) params.set('role', fbRoleFilter);
      const data = await apiCall(`/api/v1/admin/feedback?${params.toString()}`);
      setFeedbacks(data.feedbacks || []);
      setFbPagination(data.pagination || null);
    },
    [apiCall, fbRoleFilter]
  );

  const loadCategories = useCallback(async () => {
    const data = await apiCall('/api/v1/admin/categories');
    setCategories(data.categories || []);
  }, [apiCall]);

  const loadPayments = useCallback(
    async (page = 1) => {
      const data = await apiCall(`/api/v1/admin/payments?page=${page}&limit=8`);
      setPayments(data.payments || []);
      setPayPagination(data.pagination || null);
    },
    [apiCall]
  );

  const loadJobs = useCallback(async () => {
    const data = await apiCall('/api/v1/admin/jobs');
    setJobs(data.jobs || []);
  }, [apiCall]);

  const loadAll = useCallback(async () => {
    await Promise.all([
      loadOverview(),
      loadMechanics(1),
      loadRequests(1),
      loadUsers(1),
      loadFeedbacks(1),
      loadCategories(),
      loadPayments(1),
      loadJobs()
    ]);
  }, [loadOverview, loadMechanics, loadRequests, loadUsers, loadFeedbacks, loadCategories, loadPayments, loadJobs]);

  useEffect(() => {
    if (!session.token) return;
    loadAll().catch(() => {});
    const socket = createRoleSocket(session.token, {
      'admin:refresh': () => {
        loadAll().catch(() => {});
      }
    });
    return () => {
      if (socket) socket.disconnect();
    };
  }, [session.token, loadAll]);

  async function handleMechanicStatus(id, status) {
    try {
      const data = await apiCall(`/api/v1/admin/mechanics/${id}/status`, {
        method: 'PATCH',
        body: { status }
      });
      notify('success', data.message);
      await Promise.all([loadOverview(), loadMechanics(1)]);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handleDeleteFeedback(id) {
    try {
      await apiCall(`/api/v1/admin/feedback/${id}`, { method: 'DELETE' });
      await Promise.all([loadOverview(), loadFeedbacks(1)]);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handleCreateCategory(e) {
    e.preventDefault();
    try {
      await apiCall('/api/v1/admin/categories', {
        method: 'POST',
        body: {
          name: newCatName,
          baseEstimate: Number(newCatEstimate),
          description: newCatDesc
        }
      });
      setNewCatName('');
      setNewCatDesc('');
      notify('success', 'Service category created.');
      await loadCategories();
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handleRunJob(jobType) {
    try {
      const data = await apiCall('/api/v1/admin/jobs/run', {
        method: 'POST',
        body: { jobType }
      });
      notify('success', data.message);
      await Promise.all([loadOverview(), loadJobs(), loadRequests(1)]);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handlePasswordUpdate(e) {
    e.preventDefault();
    try {
      const data = await apiCall('/api/v1/admin/password', {
        method: 'PUT',
        body: { currentPassword: currPass, newPassword: newPass }
      });
      setCurrPass('');
      setNewPass('');
      notify('success', data.message);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  return (
    <div className="d-flex flex-column min-vh-100">
      <Navbar role="admin" isAuthenticated={Boolean(session.token)} onLogout={clearSession} />
      <main id="main-content" className="container py-4 flex-grow-1">
        <ProtectedPortalGuard
          isAuthenticated={Boolean(session.token)}
          authView={
            <AuthPanel
              role="admin"
              title="Administrator Portal"
              subtitle="Isolated Admin session — manage mechanics, analytics, categories, payments & jobs"
              apiCall={apiCall}
              onAuthenticated={saveSession}
            />
          }
        >
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
            <div>
              <h1 className="h3 fw-bold mb-1 text-primary">Administrator Control Center</h1>
              <p className="text-muted small mb-0">
                <span className="live-dot me-2" aria-hidden="true"></span>
                Live telemetry, analytics charts &amp; RBAC oversight
              </p>
            </div>
            <button type="button" className="btn btn-outline-primary btn-sm fw-bold" onClick={loadAll}>
              Refresh All
            </button>
          </div>

          {alert && (
            <div className={`alert alert-${alert.type} alert-dismissible fade show`} role="alert">
              {alert.text}
              <button
                type="button"
                className="btn-close"
                aria-label="Dismiss notification"
                onClick={() => setAlert(null)}
              ></button>
            </div>
          )}

          <div className="row g-3 mb-4">
            <div className="col-6 col-lg-2">
              <div className="stat-card shadow-sm" style={{ background: 'linear-gradient(135deg, #142c54, #1e407a)' }}>
                <div className="small opacity-90">Users</div>
                <div className="fs-3 fw-bold">{stats.totalUsers || 0}</div>
              </div>
            </div>
            <div className="col-6 col-lg-2">
              <div className="stat-card shadow-sm" style={{ background: 'linear-gradient(135deg, #0f5132, #198754)' }}>
                <div className="small opacity-90">Online Mechs</div>
                <div className="fs-3 fw-bold">
                  {stats.onlineMechanics || 0}/{stats.allowedMechanics || 0}
                </div>
              </div>
            </div>
            <div className="col-6 col-lg-2">
              <div className="stat-card shadow-sm" style={{ background: 'linear-gradient(135deg, #d97706, #b45309)' }}>
                <div className="small opacity-90">Pending Mechs</div>
                <div className="fs-3 fw-bold">{stats.pendingMechanics || 0}</div>
              </div>
            </div>
            <div className="col-6 col-lg-2">
              <div className="stat-card shadow-sm" style={{ background: 'linear-gradient(135deg, #b02a37, #dc3545)' }}>
                <div className="small opacity-90">Broadcasts</div>
                <div className="fs-3 fw-bold">{stats.pendingBroadcasts || 0}</div>
              </div>
            </div>
            <div className="col-6 col-lg-2">
              <div className="stat-card shadow-sm" style={{ background: 'linear-gradient(135deg, #0284c7, #0369a1)' }}>
                <div className="small opacity-90">Active Jobs</div>
                <div className="fs-3 fw-bold">{stats.activeRequests || 0}</div>
              </div>
            </div>
            <div className="col-6 col-lg-2">
              <div className="stat-card shadow-sm" style={{ background: 'linear-gradient(135deg, #212529, #495057)' }}>
                <div className="small opacity-90">Paid Revenue</div>
                <div className="fs-3 fw-bold">${stats.totalRevenue || 0}</div>
              </div>
            </div>
          </div>

          <AdminCharts charts={charts} />

          <ul className="nav nav-tabs mb-3 flex-wrap">
            {[
              ['mechanics', 'Manage Mechanics'],
              ['requests', 'All Requests'],
              ['users', 'View Users'],
              ['categories', 'Service Categories'],
              ['payments', 'Payments'],
              ['jobs', 'Background Jobs'],
              ['feedback', 'System Feedback'],
              ['security', 'Security']
            ].map(([key, label]) => (
              <li key={key} className="nav-item">
                <button
                  type="button"
                  className={`nav-link fw-bold ${activeTab === key ? 'active' : ''}`}
                  onClick={() => setActiveTab(key)}
                >
                  {label}
                </button>
              </li>
            ))}
          </ul>

          {activeTab === 'mechanics' && (
            <div className="card shadow-sm">
              <div className="card-header bg-white d-flex flex-wrap gap-2 justify-content-between align-items-center py-3">
                <select
                  className="form-select form-select-sm w-auto"
                  aria-label="Filter mechanics by status"
                  value={mechStatusFilter}
                  onChange={(e) => setMechStatusFilter(e.target.value)}
                >
                  <option value="">All Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Allowed">Allowed</option>
                  <option value="Blocked">Blocked</option>
                </select>
                <div className="d-flex gap-2">
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="Search mechanic..."
                    aria-label="Search mechanics"
                    value={mechSearch}
                    onChange={(e) => setMechSearch(e.target.value)}
                  />
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => loadMechanics(1)}>
                    Filter
                  </button>
                </div>
              </div>
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-dark">
                    <tr>
                      <th className="ps-3">Mechanic</th>
                      <th>Location &amp; Specialty</th>
                      <th>Rating / Jobs</th>
                      <th>Visibility</th>
                      <th>Status</th>
                      <th className="text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mechanics.map((m) => (
                      <tr key={m.id}>
                        <td className="ps-3">
                          <div className="fw-bold">{m.name}</div>
                          <div className="small text-muted">
                            {m.email} &bull; {m.phone}
                          </div>
                        </td>
                        <td>
                          <div>{m.location}</div>
                          <div className="small text-muted">{m.specialty}</div>
                        </td>
                        <td className="small">
                          {m.ratingCount > 0 ? `${m.averageRating}/5 ★` : 'New'} &bull; {m.completedJobs} jobs
                        </td>
                        <td>
                          <span className={`badge ${m.isAvailable ? 'bg-success' : 'bg-secondary'}`}>
                            {m.isAvailable ? 'Online' : 'Offline'}
                          </span>
                        </td>
                        <td>
                          <StatusBadge status={m.status} />
                        </td>
                        <td className="text-center">
                          <div className="btn-group btn-group-sm">
                            <button
                              type="button"
                              className="btn btn-success"
                              disabled={m.status === 'Allowed'}
                              onClick={() => handleMechanicStatus(m.id, 'Allowed')}
                            >
                              Allow
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger"
                              disabled={m.status === 'Blocked'}
                              onClick={() => handleMechanicStatus(m.id, 'Blocked')}
                            >
                              Block
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar pagination={mechPagination} onPageChange={(p) => loadMechanics(p)} />
            </div>
          )}

          {activeTab === 'requests' && (
            <div className="card shadow-sm">
              <div className="card-header bg-white d-flex flex-wrap gap-2 justify-content-between align-items-center py-3">
                <div className="d-flex gap-2">
                  <select
                    className="form-select form-select-sm w-auto"
                    aria-label="Filter requests by type"
                    value={reqTypeFilter}
                    onChange={(e) => setReqTypeFilter(e.target.value)}
                  >
                    <option value="">All Types</option>
                    <option value="broadcast">Broadcast</option>
                    <option value="direct">Direct</option>
                  </select>
                  <select
                    className="form-select form-select-sm w-auto"
                    aria-label="Filter requests by status"
                    value={reqStatusFilter}
                    onChange={(e) => setReqStatusFilter(e.target.value)}
                  >
                    <option value="">All Statuses</option>
                    <option value="Pending">Pending</option>
                    <option value="Accepted">Accepted</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>
                <div className="d-flex gap-2">
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="Search requests..."
                    aria-label="Search requests"
                    value={reqSearch}
                    onChange={(e) => setReqSearch(e.target.value)}
                  />
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => loadRequests(1)}>
                    Filter
                  </button>
                </div>
              </div>
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-dark">
                    <tr>
                      <th className="ps-3">Type</th>
                      <th>Customer</th>
                      <th>Location &amp; Issue</th>
                      <th>Mechanic</th>
                      <th>Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((r) => (
                      <tr key={r.id}>
                        <td className="ps-3">
                          <span className={`badge ${r.requestType === 'broadcast' ? 'bg-warning text-dark' : 'bg-primary'}`}>
                            {r.requestType}
                          </span>
                          <div className="mt-1">
                            <UrgencyBadge urgency={r.urgency} />
                          </div>
                        </td>
                        <td className="small fw-semibold">
                          {r.user ? `${r.user.name} (${r.user.phone})` : 'Unknown'}
                        </td>
                        <td>
                          <div className="fw-semibold">{r.issueDescription}</div>
                          <div className="small text-muted">{r.location}</div>
                        </td>
                        <td className="small">{r.mechanic ? r.mechanic.name : 'Unassigned'}</td>
                        <td>
                          <StatusBadge status={r.status} />
                          {r.rating > 0 && <div className="small text-warning fw-bold">{r.rating}/5 ★</div>}
                        </td>
                        <td className="small text-muted">{new Date(r.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar pagination={reqPagination} onPageChange={(p) => loadRequests(p)} />
            </div>
          )}

          {activeTab === 'users' && (
            <div className="card shadow-sm">
              <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
                <span className="fw-bold small text-muted">Registered Vehicle Owners</span>
                <div className="d-flex gap-2">
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="Search users..."
                    aria-label="Search users"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                  />
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => loadUsers(1)}>
                    Search
                  </button>
                </div>
              </div>
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-dark">
                    <tr>
                      <th className="ps-3">Name</th>
                      <th>Email</th>
                      <th>Phone</th>
                      <th>Vehicle</th>
                      <th>Joined</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="ps-3 fw-bold">{u.name}</td>
                        <td>{u.email}</td>
                        <td>{u.phone}</td>
                        <td>{u.vehicleInfo || '-'}</td>
                        <td className="small text-muted">{new Date(u.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar pagination={userPagination} onPageChange={(p) => loadUsers(p)} />
            </div>
          )}

          {activeTab === 'categories' && (
            <div className="row g-4">
              <div className="col-md-5">
                <div className="card shadow-sm p-4">
                  <h2 className="h5 fw-bold mb-3">Add Service Category</h2>
                  <form onSubmit={handleCreateCategory}>
                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="cat-name">
                        Category Name
                      </label>
                      <input
                        id="cat-name"
                        type="text"
                        className="form-control"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="cat-est">
                        Base Estimate (USD)
                      </label>
                      <input
                        id="cat-est"
                        type="number"
                        className="form-control"
                        value={newCatEstimate}
                        onChange={(e) => setNewCatEstimate(e.target.value)}
                        required
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="cat-desc">
                        Description
                      </label>
                      <input
                        id="cat-desc"
                        type="text"
                        className="form-control"
                        value={newCatDesc}
                        onChange={(e) => setNewCatDesc(e.target.value)}
                      />
                    </div>
                    <button type="submit" className="btn btn-primary fw-bold">
                      Create Category
                    </button>
                  </form>
                </div>
              </div>
              <div className="col-md-7">
                <div className="card shadow-sm">
                  <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                      <thead className="table-dark">
                        <tr>
                          <th className="ps-3">Category</th>
                          <th>Description</th>
                          <th>Base Est.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {categories.map((c) => (
                          <tr key={c.id}>
                            <td className="ps-3 fw-bold">{c.name}</td>
                            <td className="small text-muted">{c.description}</td>
                            <td>${c.baseEstimate}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'payments' && (
            <div className="card shadow-sm">
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-dark">
                    <tr>
                      <th className="ps-3">User</th>
                      <th>Mechanic</th>
                      <th>Issue</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center text-muted py-4">
                          No invoices or payments yet.
                        </td>
                      </tr>
                    ) : (
                      payments.map((p) => (
                        <tr key={p.id}>
                          <td className="ps-3 fw-bold">{p.user}</td>
                          <td>{p.mechanic}</td>
                          <td className="small">{p.issue}</td>
                          <td className="fw-bold">
                            {p.amount} {p.currency}
                          </td>
                          <td>
                            <StatusBadge status={p.status} />
                          </td>
                          <td className="small text-muted">{p.transactionRef || '-'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <PaginationBar pagination={payPagination} onPageChange={(p) => loadPayments(p)} />
            </div>
          )}

          {activeTab === 'jobs' && (
            <div className="card shadow-sm">
              <div className="card-header bg-white d-flex flex-wrap gap-2 justify-content-between align-items-center py-3">
                <span className="fw-bold">Background Job Queue &amp; Scheduler Logs</span>
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-primary fw-bold"
                    onClick={() => handleRunJob('analytics_snapshot')}
                  >
                    Run Analytics Snapshot
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-warning text-dark fw-bold"
                    onClick={() => handleRunJob('expire_stale_broadcasts')}
                  >
                    Expire Stale Broadcasts
                  </button>
                </div>
              </div>
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-dark">
                    <tr>
                      <th className="ps-3">Job Type</th>
                      <th>Status</th>
                      <th>Processed</th>
                      <th>Summary</th>
                      <th>Ran At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center text-muted py-4">
                          No background jobs executed yet.
                        </td>
                      </tr>
                    ) : (
                      jobs.map((j) => (
                        <tr key={j.id}>
                          <td className="ps-3 fw-bold">{j.jobType}</td>
                          <td>
                            <span className="badge bg-success">{j.status}</span>
                          </td>
                          <td>{j.processedCount}</td>
                          <td className="small">{j.summary}</td>
                          <td className="small text-muted">{new Date(j.ranAt).toLocaleString()}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'feedback' && (
            <div className="card shadow-sm">
              <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
                <span className="fw-bold small text-muted">Platform Feedback</span>
                <div className="d-flex gap-2">
                  <select
                    className="form-select form-select-sm w-auto"
                    aria-label="Filter feedback by role"
                    value={fbRoleFilter}
                    onChange={(e) => setFbRoleFilter(e.target.value)}
                  >
                    <option value="">All Roles</option>
                    <option value="user">Users</option>
                    <option value="mechanic">Mechanics</option>
                  </select>
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => loadFeedbacks(1)}>
                    Filter
                  </button>
                </div>
              </div>
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-info">
                    <tr>
                      <th className="ps-3">Sender</th>
                      <th>Role</th>
                      <th>Category</th>
                      <th>Message</th>
                      <th>Date</th>
                      <th className="text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {feedbacks.map((f) => (
                      <tr key={f.id}>
                        <td className="ps-3 fw-bold">{f.senderName}</td>
                        <td>
                          <span className="badge bg-secondary">{f.senderRole}</span>
                        </td>
                        <td>
                          <span className="badge bg-light text-dark border">{f.category}</span>
                        </td>
                        <td>{f.message}</td>
                        <td className="small text-muted">{new Date(f.createdAt).toLocaleString()}</td>
                        <td className="text-center">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => handleDeleteFeedback(f.id)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar pagination={fbPagination} onPageChange={(p) => loadFeedbacks(p)} />
            </div>
          )}

          {activeTab === 'security' && (
            <div className="row">
              <div className="col-md-6">
                <div className="card shadow-sm p-4 border-top border-dark border-4">
                  <h2 className="h5 fw-bold mb-3">Change Administrator Password</h2>
                  <form onSubmit={handlePasswordUpdate}>
                    <PasswordField
                      id="admin-curr-pass"
                      label="Current Password"
                      value={currPass}
                      onChange={setCurrPass}
                    />
                    <PasswordField
                      id="admin-new-pass"
                      label="New Password"
                      value={newPass}
                      onChange={setNewPass}
                      minLength={8}
                    />
                    <button type="submit" className="btn btn-dark fw-bold">
                      Update Admin Password
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}
        </ProtectedPortalGuard>
      </main>
    </div>
  );
}
