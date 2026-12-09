import React, { useState, useEffect, useCallback } from 'react';
import Navbar from '../components/Navbar';
import AuthPanel from '../components/AuthPanel';
import ProtectedPortalGuard from '../components/ProtectedPortalGuard';
import { StatusBadge, UrgencyBadge } from '../components/StatusBadge';
import PaginationBar from '../components/PaginationBar';
import ChatModal from '../components/ChatModal';
import AttachmentModal from '../components/AttachmentModal';
import PasswordField from '../components/PasswordField';
import { useRoleSession, createRoleSocket } from '../context/RoleSessionContext';

export default function MechanicPortalPage() {
  const { session, saveSession, updateProfile, clearSession, apiCall } = useRoleSession('mechanic');
  const [activeTab, setActiveTab] = useState('jobs');
  const [alert, setAlert] = useState(null);

  const [broadcasts, setBroadcasts] = useState([]);
  const [isAvailable, setIsAvailable] = useState(true);
  const [jobs, setJobs] = useState([]);
  const [jobsPagination, setJobsPagination] = useState(null);
  const [jobsPage, setJobsPage] = useState(1);
  const [jobsStatusFilter, setJobsStatusFilter] = useState('');

  const [chatRequest, setChatRequest] = useState(null);
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const [invoiceTarget, setInvoiceTarget] = useState(null);
  const [invoiceAmount, setInvoiceAmount] = useState('50');
  const [invoiceNotes, setInvoiceNotes] = useState('');

  const [categories, setCategories] = useState([]);
  const [profName, setProfName] = useState('');
  const [profPhone, setProfPhone] = useState('');
  const [profLocation, setProfLocation] = useState('');
  const [profSpecialty, setProfSpecialty] = useState('');
  const [profCategories, setProfCategories] = useState([]);
  const [profCoords, setProfCoords] = useState(null);

  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [fbCategory, setFbCategory] = useState('General');
  const [fbMessage, setFbMessage] = useState('');

  const notify = useCallback((type, text) => {
    setAlert({ type, text });
  }, []);

  const loadCategories = useCallback(async () => {
    try {
      const data = await apiCall('/api/v1/categories');
      setCategories(data.categories || []);
    } catch (e) {}
  }, [apiCall]);

  const loadProfile = useCallback(async () => {
    const data = await apiCall('/api/v1/mechanic/profile');
    const m = data.mechanic;
    updateProfile(m);
    setIsAvailable(Boolean(m.isAvailable));
    setProfName(m.name);
    setProfPhone(m.phone);
    setProfLocation(m.location);
    setProfSpecialty(m.specialty || '');
    setProfCoords(m.coordinates || null);
    setProfCategories(
      Array.isArray(m.categories) ? m.categories.map((c) => (typeof c === 'object' ? c.id : c)) : []
    );
  }, [apiCall, updateProfile]);

  const loadBroadcasts = useCallback(async () => {
    const data = await apiCall('/api/v1/mechanic/broadcasts');
    const list = data.broadcasts || [];
    setBroadcasts(list);
    setIsAvailable(Boolean(data.isAvailable));
    document.title =
      data.isAvailable && list.length > 0
        ? `(${list.length}) Mechanic Portal | ORVBA`
        : 'Mechanic Portal | ORVBA';
  }, [apiCall]);

  const loadJobs = useCallback(
    async (page = jobsPage) => {
      const params = new URLSearchParams({ page: String(page), limit: '6' });
      if (jobsStatusFilter) params.set('status', jobsStatusFilter);
      const data = await apiCall(`/api/v1/mechanic/requests?${params.toString()}`);
      setJobs(data.requests || []);
      setJobsPagination(data.pagination || null);
    },
    [apiCall, jobsPage, jobsStatusFilter]
  );

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    if (!session.token) return;
    Promise.all([loadProfile(), loadBroadcasts(), loadJobs(1)]).catch(() => {});

    const socket = createRoleSocket(session.token, {
      'broadcast:new': () => {
        loadBroadcasts();
      },
      'broadcast:removed': (payload) => {
        setBroadcasts((prev) => prev.filter((b) => b.id !== payload.requestId));
        loadBroadcasts();
      },
      'direct:new': () => {
        loadJobs(1);
        notify('info', 'New direct request assigned to your queue.');
      },
      'request:updated': () => {
        loadProfile();
        loadJobs(1);
      },
      'payment:updated': () => {
        loadJobs(1);
        notify('success', 'Customer payment status updated.');
      },
      'mechanic:status_changed': (payload) => {
        if (payload.status !== 'Allowed') {
          clearSession();
        }
      }
    });

    return () => {
      if (socket) socket.disconnect();
    };
  }, [session.token, loadProfile, loadBroadcasts, loadJobs, clearSession, notify]);

  async function handleToggleAvailability() {
    try {
      const data = await apiCall('/api/v1/mechanic/availability', {
        method: 'PATCH',
        body: { isAvailable: !isAvailable }
      });
      setIsAvailable(Boolean(data.isAvailable));
      updateProfile(data.mechanic);
      await loadBroadcasts();
      notify('info', data.message);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handleAcceptBroadcast(id) {
    try {
      const data = await apiCall(`/api/v1/mechanic/broadcasts/${id}/accept`, { method: 'POST' });
      notify('success', data.message);
      await Promise.all([loadBroadcasts(), loadJobs(1)]);
    } catch (err) {
      notify('warning', err.message);
      await loadBroadcasts();
    }
  }

  async function handleDismissBroadcast(id) {
    try {
      await apiCall(`/api/v1/mechanic/broadcasts/${id}/dismiss`, { method: 'POST' });
      await loadBroadcasts();
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handleUpdateJobStatus(id, status) {
    try {
      const data = await apiCall(`/api/v1/mechanic/requests/${id}/status`, {
        method: 'PATCH',
        body: { status }
      });
      notify('success', data.message);
      await Promise.all([loadProfile(), loadJobs(jobsPage)]);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handleInvoiceSubmit(e) {
    e.preventDefault();
    if (!invoiceTarget) return;
    try {
      const data = await apiCall(`/api/v1/mechanic/requests/${invoiceTarget.id}/invoice`, {
        method: 'POST',
        body: { amount: Number(invoiceAmount), currency: 'USD', notes: invoiceNotes }
      });
      setInvoiceTarget(null);
      setInvoiceNotes('');
      notify('success', data.message);
      await loadJobs(jobsPage);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handleProfileUpdate(e) {
    e.preventDefault();
    try {
      const data = await apiCall('/api/v1/mechanic/profile', {
        method: 'PUT',
        body: {
          name: profName,
          phone: profPhone,
          location: profLocation,
          specialty: profSpecialty,
          categoryIds: profCategories,
          coordinates: profCoords
        }
      });
      updateProfile(data.mechanic);
      notify('success', data.message);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  function toggleProfCategory(catId) {
    setProfCategories((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  }

  async function handlePasswordUpdate(e) {
    e.preventDefault();
    try {
      const data = await apiCall('/api/v1/mechanic/password', {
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

  async function handleFeedbackSubmit(e) {
    e.preventDefault();
    try {
      const data = await apiCall('/api/v1/mechanic/feedback', {
        method: 'POST',
        body: { category: fbCategory, message: fbMessage }
      });
      setFbMessage('');
      notify('success', data.message);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  const mech = session.profile;
  const activeCount = jobs.filter((j) => ['Pending', 'Accepted', 'In Progress'].includes(j.status)).length;

  return (
    <div className="d-flex flex-column min-vh-100">
      <Navbar role="mechanic" isAuthenticated={Boolean(session.token)} onLogout={clearSession} />
      <main id="main-content" className="container py-4 flex-grow-1">
        <ProtectedPortalGuard
          isAuthenticated={Boolean(session.token)}
          authView={
            <AuthPanel
              role="mechanic"
              title="Mechanic Portal"
              subtitle="Isolated Mechanic session — open /mechanic?fresh=1 for additional concurrent mechanics"
              apiCall={apiCall}
              onAuthenticated={saveSession}
            />
          }
        >
          <div className="row align-items-center mb-4 g-3">
            <div className="col-lg-6">
              <h1 className="h3 fw-bold mb-1 text-primary">{mech ? mech.name : 'Mechanic'}</h1>
              <p className="text-muted small mb-0">
                <span className="live-dot me-2" aria-hidden="true"></span>
                {mech ? mech.location : ''} &bull; Live WebSocket queue
              </p>
            </div>
            <div className="col-lg-6 d-flex flex-wrap justify-content-lg-end align-items-center gap-2">
              <div className="bg-white px-3 py-2 rounded shadow-sm d-flex align-items-center gap-2">
                <span className="small fw-bold">Status:</span>
                <span className={`badge ${isAvailable ? 'bg-success' : 'bg-danger'}`}>
                  {isAvailable ? 'Online' : 'Offline'}
                </span>
                <button
                  type="button"
                  className={`btn btn-sm fw-bold ${isAvailable ? 'btn-outline-danger' : 'btn-success'}`}
                  onClick={handleToggleAvailability}
                >
                  {isAvailable ? 'Go Offline' : 'Go Online'}
                </button>
              </div>
              <div className="nav nav-pills bg-white p-1 rounded shadow-sm">
                <button
                  type="button"
                  className={`nav-link ${activeTab === 'jobs' ? 'active' : ''}`}
                  onClick={() => setActiveTab('jobs')}
                >
                  Dispatch &amp; Jobs
                </button>
                <button
                  type="button"
                  className={`nav-link ${activeTab === 'profile' ? 'active' : ''}`}
                  onClick={() => setActiveTab('profile')}
                >
                  Profile
                </button>
              </div>
            </div>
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

          {activeTab === 'jobs' && (
            <>
              <div className="row g-3 mb-4">
                <div className="col-6 col-md-3">
                  <div className="stat-card shadow-sm" style={{ background: 'linear-gradient(135deg, #d97706, #b45309)' }}>
                    <div className="small opacity-90">Nearby Broadcasts</div>
                    <div className="fs-3 fw-bold">{isAvailable ? broadcasts.length : 0}</div>
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <div className="stat-card shadow-sm" style={{ background: 'linear-gradient(135deg, #0284c7, #0369a1)' }}>
                    <div className="small opacity-90">Active Jobs</div>
                    <div className="fs-3 fw-bold">{activeCount}</div>
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <div className="stat-card shadow-sm" style={{ background: 'linear-gradient(135deg, #0f5132, #198754)' }}>
                    <div className="small opacity-90">Completed Jobs</div>
                    <div className="fs-3 fw-bold">{mech ? mech.completedJobs : 0}</div>
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <div className="stat-card shadow-sm" style={{ background: 'linear-gradient(135deg, #142c54, #1e407a)' }}>
                    <div className="small opacity-90">Average Rating</div>
                    <div className="fs-3 fw-bold">
                      {mech && mech.ratingCount > 0 ? `${mech.averageRating} ★` : 'New'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="card shadow-sm mb-4">
                <div className="card-header bg-warning text-dark d-flex justify-content-between align-items-center">
                  <div>
                    <h2 className="h5 mb-0 fw-bold">Incoming Nearby Broadcast Requests</h2>
                    <small>First mechanic to accept claims the job — it disappears immediately from other mechanics.</small>
                  </div>
                  <button type="button" className="btn btn-sm btn-dark" onClick={loadBroadcasts}>
                    Refresh
                  </button>
                </div>
                <div className="card-body bg-light">
                  {!isAvailable ? (
                    <p className="text-center text-muted py-4 mb-0">
                      You are Offline. Switch to Online to receive nearby broadcast requests.
                    </p>
                  ) : broadcasts.length === 0 ? (
                    <p className="text-center text-muted py-4 mb-0">
                      No pending nearby broadcast requests right now.
                    </p>
                  ) : (
                    <div className="row g-3">
                      {broadcasts.map((b) => (
                        <div key={b.id} className="col-md-6 col-lg-4">
                          <div className={`card shadow-sm h-100 broadcast-card urgency-${(b.urgency || 'normal').toLowerCase()}`}>
                            <div className="card-body d-flex flex-column">
                              <div className="d-flex justify-content-between align-items-center mb-2">
                                <UrgencyBadge urgency={b.urgency} />
                                {b.distanceKm !== null && (
                                  <span className="badge bg-info text-dark">{b.distanceKm} km away</span>
                                )}
                              </div>
                              <h3 className="h6 fw-bold mb-1">{b.issueDescription}</h3>
                              <div className="small text-muted mb-1">{b.customerName}</div>
                              <div className="small text-muted mb-1">{b.location}</div>
                              {b.vehicleInfo && <div className="small text-muted mb-1">{b.vehicleInfo}</div>}
                              {b.attachments && b.attachments.length > 0 && (
                                <button
                                  type="button"
                                  className="btn btn-link btn-sm p-0 text-start mb-2"
                                  onClick={() => setPreviewAttachment(b.attachments[0])}
                                >
                                  View breakdown photo
                                </button>
                              )}
                              <div className="d-flex gap-2 mt-auto pt-2">
                                <button
                                  type="button"
                                  className="btn btn-success btn-sm flex-grow-1 fw-bold"
                                  onClick={() => handleAcceptBroadcast(b.id)}
                                >
                                  Accept Job
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-outline-secondary btn-sm"
                                  onClick={() => handleDismissBroadcast(b.id)}
                                >
                                  Dismiss
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="row g-4">
                <div className="col-lg-8">
                  <div className="card shadow-sm">
                    <div className="card-header bg-dark text-white d-flex flex-wrap gap-2 justify-content-between align-items-center">
                      <h2 className="h6 mb-0 fw-bold">My Assigned &amp; Direct Jobs</h2>
                      <div className="d-flex gap-2">
                        <select
                          className="form-select form-select-sm w-auto"
                          aria-label="Filter jobs by status"
                          value={jobsStatusFilter}
                          onChange={(e) => {
                            setJobsStatusFilter(e.target.value);
                            setJobsPage(1);
                          }}
                        >
                          <option value="">All Statuses</option>
                          <option value="Pending">Pending</option>
                          <option value="Accepted">Accepted</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Completed">Completed</option>
                        </select>
                        <button type="button" className="btn btn-sm btn-outline-light" onClick={() => loadJobs(jobsPage)}>
                          Refresh
                        </button>
                      </div>
                    </div>
                    <div className="table-responsive">
                      <table className="table table-hover align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th className="ps-3">Customer</th>
                            <th>Issue &amp; Location</th>
                            <th>Status</th>
                            <th>Rating</th>
                            <th className="text-center">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {jobs.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="text-center text-muted py-4">
                                No assigned jobs yet.
                              </td>
                            </tr>
                          ) : (
                            jobs.map((j) => (
                              <tr key={j.id}>
                                <td className="ps-3">
                                  <div className="fw-bold text-primary">{j.customer ? j.customer.name : 'Customer'}</div>
                                  <div className="small text-muted">{j.customer ? j.customer.phone : ''}</div>
                                </td>
                                <td>
                                  <div>
                                    <span className={`badge me-1 ${j.requestType === 'broadcast' ? 'bg-warning text-dark' : 'bg-primary'}`}>
                                      {j.requestType}
                                    </span>
                                    <UrgencyBadge urgency={j.urgency} />
                                    <span className="fw-semibold ms-1">{j.issueDescription}</span>
                                  </div>
                                  <div className="small text-muted">{j.location}</div>
                                  {j.vehicleInfo && <div className="small text-muted">{j.vehicleInfo}</div>}
                                  {j.attachments && j.attachments.length > 0 && (
                                    <button
                                      type="button"
                                      className="btn btn-link btn-sm p-0 text-start"
                                      onClick={() => setPreviewAttachment(j.attachments[0])}
                                    >
                                      View photo
                                    </button>
                                  )}
                                  {j.payment && (
                                    <div className="small mt-1">
                                      <span className={`badge ${j.payment.status === 'Paid' ? 'bg-success' : 'bg-secondary'}`}>
                                        Invoice ${j.payment.amount} ({j.payment.status})
                                      </span>
                                    </div>
                                  )}
                                </td>
                                <td>
                                  <StatusBadge status={j.status} />
                                </td>
                                <td>
                                  {j.rating > 0 ? (
                                    <div>
                                      <span className="text-warning fw-bold">{j.rating}/5 ★</span>
                                      {j.review && <div className="small text-muted">{j.review}</div>}
                                    </div>
                                  ) : (
                                    <span className="text-muted small">Not rated</span>
                                  )}
                                </td>
                                <td className="text-center">
                                  <div className="d-flex flex-column gap-1 align-items-center">
                                    <div className="d-flex gap-1">
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline-primary"
                                        onClick={() => setChatRequest(j)}
                                      >
                                        Chat
                                      </button>
                                      {['Accepted', 'In Progress', 'Completed'].includes(j.status) &&
                                        (!j.payment || j.payment.status === 'Pending') && (
                                          <button
                                            type="button"
                                            className="btn btn-sm btn-outline-dark"
                                            onClick={() => setInvoiceTarget(j)}
                                          >
                                            Invoice
                                          </button>
                                        )}
                                    </div>
                                    {j.status === 'Pending' && (
                                      <div className="d-flex gap-1">
                                        <button
                                          type="button"
                                          className="btn btn-sm btn-success"
                                          onClick={() => handleUpdateJobStatus(j.id, 'Accepted')}
                                        >
                                          Accept
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-sm btn-outline-danger"
                                          onClick={() => handleUpdateJobStatus(j.id, 'Declined')}
                                        >
                                          Decline
                                        </button>
                                      </div>
                                    )}
                                    {j.status === 'Accepted' && (
                                      <div className="d-flex gap-1">
                                        <button
                                          type="button"
                                          className="btn btn-sm btn-warning text-dark fw-bold"
                                          onClick={() => handleUpdateJobStatus(j.id, 'In Progress')}
                                        >
                                          Start Work
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-sm btn-success fw-bold"
                                          onClick={() => handleUpdateJobStatus(j.id, 'Completed')}
                                        >
                                          Complete
                                        </button>
                                      </div>
                                    )}
                                    {j.status === 'In Progress' && (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-success fw-bold"
                                        onClick={() => handleUpdateJobStatus(j.id, 'Completed')}
                                      >
                                        Mark Completed
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                    <PaginationBar
                      pagination={jobsPagination}
                      onPageChange={(p) => {
                        setJobsPage(p);
                        loadJobs(p);
                      }}
                    />
                  </div>
                </div>

                <div className="col-lg-4">
                  <div className="card shadow-sm h-100 text-white" style={{ background: 'linear-gradient(135deg, #142c54, #1e407a)' }}>
                    <div className="card-body p-4">
                      <h2 className="h5 fw-bold mb-2">Mechanic Feedback</h2>
                      <p className="small opacity-90">Report issues or suggestions to the Admin team.</p>
                      <form onSubmit={handleFeedbackSubmit}>
                        <select
                          className="form-select form-select-sm mb-2 border-0"
                          aria-label="Feedback category"
                          value={fbCategory}
                          onChange={(e) => setFbCategory(e.target.value)}
                        >
                          <option value="General">General</option>
                          <option value="Suggestion">Suggestion</option>
                          <option value="Bug Report">Bug Report</option>
                          <option value="Service Quality">Service Quality</option>
                        </select>
                        <textarea
                          className="form-control border-0 mb-3"
                          rows={3}
                          value={fbMessage}
                          onChange={(e) => setFbMessage(e.target.value)}
                          placeholder="Write your feedback..."
                          required
                        />
                        <button type="submit" className="btn btn-warning text-dark fw-bold w-100">
                          Send Feedback
                        </button>
                      </form>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'profile' && (
            <div className="row g-4">
              <div className="col-md-6">
                <div className="card shadow-sm p-4">
                  <h2 className="h5 fw-bold text-success mb-3">Workshop Profile</h2>
                  <form onSubmit={handleProfileUpdate}>
                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="mp-name">
                        Garage / Mechanic Name
                      </label>
                      <input
                        id="mp-name"
                        type="text"
                        className="form-control"
                        value={profName}
                        onChange={(e) => setProfName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="mp-phone">
                        Phone
                      </label>
                      <input
                        id="mp-phone"
                        type="text"
                        className="form-control"
                        value={profPhone}
                        onChange={(e) => setProfPhone(e.target.value)}
                        required
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="mp-loc">
                        Workshop Location
                      </label>
                      <div className="input-group">
                        <input
                          id="mp-loc"
                          type="text"
                          className="form-control"
                          value={profLocation}
                          onChange={(e) => setProfLocation(e.target.value)}
                          required
                        />
                        <button
                          type="button"
                          className="btn btn-outline-success"
                          onClick={() => {
                            if (!navigator.geolocation) return;
                            navigator.geolocation.getCurrentPosition((pos) => {
                              setProfCoords({
                                lat: Math.round(pos.coords.latitude * 100000) / 100000,
                                lng: Math.round(pos.coords.longitude * 100000) / 100000
                              });
                              notify('info', 'Workshop GPS coordinates captured. Click Save to apply.');
                            });
                          }}
                        >
                          GPS
                        </button>
                      </div>
                      {profCoords && profCoords.lat !== null && (
                        <div className="form-text">
                          Coordinates: ({profCoords.lat}, {profCoords.lng})
                        </div>
                      )}
                    </div>
                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="mp-spec">
                        Specialty
                      </label>
                      <input
                        id="mp-spec"
                        type="text"
                        className="form-control"
                        value={profSpecialty}
                        onChange={(e) => setProfSpecialty(e.target.value)}
                      />
                    </div>
                    {categories.length > 0 && (
                      <div className="mb-3">
                        <span className="form-label fw-bold d-block">Categories</span>
                        <div className="d-flex flex-wrap gap-2">
                          {categories.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              className={`btn btn-sm ${
                                profCategories.includes(cat.id) ? 'btn-success' : 'btn-outline-secondary'
                              }`}
                              onClick={() => toggleProfCategory(cat.id)}
                            >
                              {cat.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <button type="submit" className="btn btn-success fw-bold">
                      Save Workshop Profile
                    </button>
                  </form>
                </div>
              </div>
              <div className="col-md-6">
                <div className="card shadow-sm p-4 border-top border-danger border-4">
                  <h2 className="h5 fw-bold text-danger mb-3">Change Password</h2>
                  <form onSubmit={handlePasswordUpdate}>
                    <PasswordField
                      id="mech-curr-pass"
                      label="Current Password"
                      value={currPass}
                      onChange={setCurrPass}
                    />
                    <PasswordField
                      id="mech-new-pass"
                      label="New Password"
                      value={newPass}
                      onChange={setNewPass}
                      minLength={8}
                    />
                    <button type="submit" className="btn btn-outline-danger fw-bold">
                      Update Password
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}

          {invoiceTarget && (
            <div className="chat-backdrop" role="dialog" aria-modal="true" aria-label="Issue service invoice">
              <div className="chat-dialog p-4">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h3 className="h5 fw-bold mb-0">Issue Service Invoice</h3>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close invoice dialog"
                    onClick={() => setInvoiceTarget(null)}
                  ></button>
                </div>
                <form onSubmit={handleInvoiceSubmit}>
                  <div className="mb-3">
                    <label className="form-label fw-bold" htmlFor="inv-amount">
                      Amount (USD)
                    </label>
                    <input
                      id="inv-amount"
                      type="number"
                      min={1}
                      className="form-control"
                      value={invoiceAmount}
                      onChange={(e) => setInvoiceAmount(e.target.value)}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-bold" htmlFor="inv-notes">
                      Service Breakdown Notes
                    </label>
                    <textarea
                      id="inv-notes"
                      className="form-control"
                      rows={2}
                      value={invoiceNotes}
                      onChange={(e) => setInvoiceNotes(e.target.value)}
                      placeholder="Parts & labor details"
                    />
                  </div>
                  <div className="d-flex justify-content-end gap-2">
                    <button type="button" className="btn btn-secondary" onClick={() => setInvoiceTarget(null)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary fw-bold">
                      Send Invoice
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {chatRequest && (
            <ChatModal
              request={chatRequest}
              role="mechanic"
              token={session.token}
              apiCall={apiCall}
              onClose={() => setChatRequest(null)}
            />
          )}

          {previewAttachment && (
            <AttachmentModal
              attachment={previewAttachment}
              token={session.token}
              onClose={() => setPreviewAttachment(null)}
            />
          )}
        </ProtectedPortalGuard>
      </main>
    </div>
  );
}
