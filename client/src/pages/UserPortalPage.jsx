import React, { useState, useEffect, useCallback } from 'react';
import Navbar from '../components/Navbar';
import AuthPanel from '../components/AuthPanel';
import ProtectedPortalGuard from '../components/ProtectedPortalGuard';
import { StatusBadge, UrgencyBadge, ProgressStepper } from '../components/StatusBadge';
import PaginationBar from '../components/PaginationBar';
import ChatModal from '../components/ChatModal';
import AttachmentModal from '../components/AttachmentModal';
import PasswordField from '../components/PasswordField';
import { useRoleSession, createRoleSocket } from '../context/RoleSessionContext';

export default function UserPortalPage() {
  const { session, saveSession, updateProfile, clearSession, apiCall } = useRoleSession('user');
  const [activeTab, setActiveTab] = useState('dispatch');
  const [dispatchMode, setDispatchMode] = useState('broadcast');
  const [alert, setAlert] = useState(null);
  const [categories, setCategories] = useState([]);

  const [bcLocation, setBcLocation] = useState('');
  const [bcRadius, setBcRadius] = useState(25);
  const [bcUrgency, setBcUrgency] = useState('Normal');
  const [bcCategoryId, setBcCategoryId] = useState('');
  const [bcVehicle, setBcVehicle] = useState('');
  const [bcIssue, setBcIssue] = useState('');
  const [userCoords, setUserCoords] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('Optional GPS improves nearby radius accuracy.');
  const [uploadedAttachment, setUploadedAttachment] = useState(null);

  const [mechanics, setMechanics] = useState([]);
  const [mechPagination, setMechPagination] = useState(null);
  const [mechSearch, setMechSearch] = useState('');
  const [mechSort, setMechSort] = useState('rating');
  const [mechCatFilter, setMechCatFilter] = useState('');
  const [directTarget, setDirectTarget] = useState(null);
  const [directLocation, setDirectLocation] = useState('');
  const [directIssue, setDirectIssue] = useState('');
  const [directUrgency, setDirectUrgency] = useState('Normal');

  const [requests, setRequests] = useState([]);
  const [reqPagination, setReqPagination] = useState(null);
  const [reqPage, setReqPage] = useState(1);
  const [reqStatusFilter, setReqStatusFilter] = useState('');
  const [reqTypeFilter, setReqTypeFilter] = useState('');
  const [ratingDrafts, setRatingDrafts] = useState({});

  const [payments, setPayments] = useState([]);
  const [receiptPayment, setReceiptPayment] = useState(null);
  const [chatRequest, setChatRequest] = useState(null);
  const [previewAttachment, setPreviewAttachment] = useState(null);

  const [profName, setProfName] = useState('');
  const [profPhone, setProfPhone] = useState('');
  const [profVehicle, setProfVehicle] = useState('');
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
    const data = await apiCall('/api/v1/user/profile');
    updateProfile(data.user);
    setProfName(data.user.name);
    setProfPhone(data.user.phone);
    setProfVehicle(data.user.vehicleInfo || '');
    setBcVehicle((v) => v || data.user.vehicleInfo || '');
  }, [apiCall, updateProfile]);

  const loadMechanics = useCallback(
    async (page = 1) => {
      const params = new URLSearchParams({ page: String(page), limit: '6', sortBy: mechSort });
      if (mechSearch.trim()) params.set('search', mechSearch.trim());
      if (mechCatFilter) params.set('categoryId', mechCatFilter);
      if (userCoords) {
        params.set('lat', String(userCoords.lat));
        params.set('lng', String(userCoords.lng));
      }
      const data = await apiCall(`/api/v1/user/mechanics?${params.toString()}`);
      setMechanics(data.mechanics || []);
      setMechPagination(data.pagination || null);
    },
    [apiCall, mechSearch, mechSort, mechCatFilter, userCoords]
  );

  const loadRequests = useCallback(
    async (page = reqPage) => {
      const params = new URLSearchParams({ page: String(page), limit: '6' });
      if (reqStatusFilter) params.set('status', reqStatusFilter);
      if (reqTypeFilter) params.set('type', reqTypeFilter);
      const data = await apiCall(`/api/v1/user/requests?${params.toString()}`);
      setRequests(data.requests || []);
      setReqPagination(data.pagination || null);
    },
    [apiCall, reqPage, reqStatusFilter, reqTypeFilter]
  );

  const loadPayments = useCallback(async () => {
    const data = await apiCall('/api/v1/user/payments');
    setPayments(data.payments || []);
  }, [apiCall]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    if (!session.token) return;
    Promise.all([loadProfile(), loadMechanics(1), loadRequests(1), loadPayments()]).catch(() => {});

    const socket = createRoleSocket(session.token, {
      'request:updated': (payload) => {
        loadRequests(1);
        if (payload.status === 'Accepted' && payload.mechanicName) {
          notify('success', `${payload.mechanicName} accepted your breakdown request.`);
        }
      },
      'payment:updated': () => {
        loadRequests(1);
        loadPayments();
        notify('info', 'An invoice update was received for your request.');
      },
      'user:mechanics_updated': () => {
        loadMechanics(1);
      }
    });

    return () => {
      if (socket) socket.disconnect();
    };
  }, [session.token, loadProfile, loadMechanics, loadRequests, loadPayments, notify]);

  function detectGps() {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported by your browser.');
      return;
    }
    setGpsStatus('Detecting GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Math.round(pos.coords.latitude * 100000) / 100000,
          lng: Math.round(pos.coords.longitude * 100000) / 100000
        };
        setUserCoords(coords);
        setGpsStatus(`GPS active (${coords.lat}, ${coords.lng})`);
        if (!bcLocation.trim()) {
          setBcLocation(`GPS (${coords.lat}, ${coords.lng})`);
        }
      },
      (err) => setGpsStatus(err.message || 'Unable to detect GPS coordinates.')
    );
  }

  async function handleFileUpload(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      const data = await apiCall('/api/v1/uploads', { method: 'POST', body: formData });
      setUploadedAttachment(data.attachment);
      notify('success', `Uploaded photo: ${data.attachment.originalName}`);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handleBroadcastSubmit(e) {
    e.preventDefault();
    try {
      const data = await apiCall('/api/v1/user/requests/broadcast', {
        method: 'POST',
        body: {
          location: bcLocation,
          radiusKm: Number(bcRadius),
          urgency: bcUrgency,
          categoryId: bcCategoryId || null,
          vehicleInfo: bcVehicle,
          issueDescription: bcIssue,
          coordinates: userCoords,
          attachmentIds: uploadedAttachment ? [uploadedAttachment.id] : []
        }
      });
      setBcIssue('');
      setUploadedAttachment(null);
      notify('success', data.message);
      await loadRequests(1);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handleDirectSubmit(e) {
    e.preventDefault();
    if (!directTarget) return;
    try {
      const data = await apiCall('/api/v1/user/requests/direct', {
        method: 'POST',
        body: {
          mechanicId: directTarget.id,
          location: directLocation,
          issueDescription: directIssue,
          urgency: directUrgency,
          vehicleInfo: bcVehicle,
          coordinates: userCoords
        }
      });
      setDirectTarget(null);
      setDirectIssue('');
      notify('success', data.message);
      await loadRequests(1);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handleCancel(id) {
    try {
      await apiCall(`/api/v1/user/requests/${id}`, { method: 'DELETE' });
      notify('info', 'Request cancelled.');
      await loadRequests(reqPage);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handleRate(id) {
    const draft = ratingDrafts[id] || { rating: 5, review: '' };
    try {
      const data = await apiCall(`/api/v1/user/requests/${id}/rate`, {
        method: 'POST',
        body: { rating: Number(draft.rating), review: draft.review || '' }
      });
      notify('success', data.message);
      await Promise.all([loadRequests(reqPage), loadMechanics(1)]);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handlePayInvoice(paymentId) {
    try {
      const data = await apiCall(`/api/v1/user/payments/${paymentId}/pay`, {
        method: 'POST',
        body: { method: 'card' }
      });
      notify('success', data.message);
      await Promise.all([loadRequests(reqPage), loadPayments()]);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handleRebroadcast(req) {
    try {
      const data = await apiCall('/api/v1/user/requests/broadcast', {
        method: 'POST',
        body: {
          location: req.location,
          issueDescription: req.issueDescription,
          vehicleInfo: req.vehicleInfo,
          urgency: req.urgency,
          coordinates: userCoords
        }
      });
      notify('success', data.message);
      await loadRequests(1);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handleProfileUpdate(e) {
    e.preventDefault();
    try {
      const data = await apiCall('/api/v1/user/profile', {
        method: 'PUT',
        body: { name: profName, phone: profPhone, vehicleInfo: profVehicle }
      });
      updateProfile(data.user);
      notify('success', data.message);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  async function handlePasswordUpdate(e) {
    e.preventDefault();
    try {
      const data = await apiCall('/api/v1/user/password', {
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
      const data = await apiCall('/api/v1/user/feedback', {
        method: 'POST',
        body: { category: fbCategory, message: fbMessage }
      });
      setFbMessage('');
      notify('success', data.message);
    } catch (err) {
      notify('danger', err.message);
    }
  }

  return (
    <div className="d-flex flex-column min-vh-100">
      <Navbar role="user" isAuthenticated={Boolean(session.token)} onLogout={clearSession} />
      <main id="main-content" className="container py-4 flex-grow-1">
        <ProtectedPortalGuard
          isAuthenticated={Boolean(session.token)}
          authView={
            <AuthPanel
              role="user"
              title="Vehicle Owner Portal"
              subtitle="Isolated User session — stays logged in alongside Mechanic & Admin"
              apiCall={apiCall}
              onAuthenticated={saveSession}
            />
          }
        >
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
            <div>
              <h1 className="h3 fw-bold mb-1 text-primary">
                Welcome, {session.profile ? session.profile.name : 'Driver'}
              </h1>
              <p className="text-muted small mb-0">
                <span className="live-dot me-2" aria-hidden="true"></span>
                Real-time WebSocket dispatch &amp; live chat connected
              </p>
            </div>
            <div className="nav nav-pills bg-white p-1 rounded shadow-sm" role="tablist">
              {['dispatch', 'requests', 'payments', 'profile'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={`nav-link text-capitalize ${activeTab === tab ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab)}
                >
                  {tab === 'dispatch' ? 'Request Help' : tab}
                </button>
              ))}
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

          {activeTab === 'dispatch' && (
            <>
              <div className="card shadow-sm mb-4">
                <div className="card-header bg-white pt-3 pb-0">
                  <ul className="nav nav-tabs border-0">
                    <li className="nav-item">
                      <button
                        type="button"
                        className={`nav-link fw-bold ${dispatchMode === 'broadcast' ? 'active' : ''}`}
                        onClick={() => setDispatchMode('broadcast')}
                      >
                        Broadcast to All Nearby Mechanics
                      </button>
                    </li>
                    <li className="nav-item">
                      <button
                        type="button"
                        className={`nav-link fw-bold ${dispatchMode === 'direct' ? 'active' : ''}`}
                        onClick={() => {
                          setDispatchMode('direct');
                          loadMechanics(1);
                        }}
                      >
                        Search &amp; Select Mechanic (Optional)
                      </button>
                    </li>
                  </ul>
                </div>

                <div className="card-body p-4">
                  {dispatchMode === 'broadcast' ? (
                    <form onSubmit={handleBroadcastSubmit} className="row g-3">
                      <div className="col-12 col-lg-5">
                        <label className="form-label fw-bold" htmlFor="bc-location">
                          Current Location
                        </label>
                        <div className="input-group">
                          <input
                            id="bc-location"
                            type="text"
                            className="form-control"
                            value={bcLocation}
                            onChange={(e) => setBcLocation(e.target.value)}
                            placeholder="e.g., Nasr City, Cairo"
                            required
                          />
                          <button type="button" className="btn btn-outline-primary" onClick={detectGps}>
                            GPS
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-secondary"
                            onClick={() => {
                              setUserCoords({ lat: 30.058, lng: 31.335 });
                              setGpsStatus('Demo GPS active (30.058, 31.335)');
                              if (!bcLocation.trim()) setBcLocation('Nasr City, Cairo');
                            }}
                          >
                            Demo GPS
                          </button>
                        </div>
                        <div className="form-text">{gpsStatus}</div>
                      </div>
                      <div className="col-6 col-md-4 col-lg-2">
                        <label className="form-label fw-bold" htmlFor="bc-radius">
                          Radius
                        </label>
                        <select
                          id="bc-radius"
                          className="form-select"
                          value={bcRadius}
                          onChange={(e) => setBcRadius(Number(e.target.value))}
                        >
                          <option value={10}>10 km</option>
                          <option value={25}>25 km</option>
                          <option value={50}>50 km</option>
                          <option value={100}>100 km</option>
                        </select>
                      </div>
                      <div className="col-6 col-md-4 col-lg-2">
                        <label className="form-label fw-bold" htmlFor="bc-urgency">
                          Urgency
                        </label>
                        <select
                          id="bc-urgency"
                          className="form-select"
                          value={bcUrgency}
                          onChange={(e) => setBcUrgency(e.target.value)}
                        >
                          <option value="Normal">Normal</option>
                          <option value="High">High</option>
                          <option value="Emergency">Emergency</option>
                        </select>
                      </div>
                      <div className="col-12 col-md-4 col-lg-3">
                        <label className="form-label fw-bold" htmlFor="bc-cat">
                          Category
                        </label>
                        <select
                          id="bc-cat"
                          className="form-select"
                          value={bcCategoryId}
                          onChange={(e) => setBcCategoryId(e.target.value)}
                        >
                          <option value="">General Roadside</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-12 col-md-4">
                        <label className="form-label fw-bold" htmlFor="bc-vehicle">
                          Vehicle Info
                        </label>
                        <input
                          id="bc-vehicle"
                          type="text"
                          className="form-control"
                          value={bcVehicle}
                          onChange={(e) => setBcVehicle(e.target.value)}
                          placeholder="e.g., Hyundai Tucson"
                        />
                      </div>
                      <div className="col-12 col-md-4">
                        <label className="form-label fw-bold" htmlFor="bc-issue">
                          Issue Description
                        </label>
                        <input
                          id="bc-issue"
                          type="text"
                          className="form-control"
                          value={bcIssue}
                          onChange={(e) => setBcIssue(e.target.value)}
                          placeholder="e.g., Dead battery, flat tire"
                          required
                        />
                      </div>
                      <div className="col-12 col-md-4">
                        <label className="form-label fw-bold" htmlFor="bc-photo">
                          Breakdown Photo (Optional)
                        </label>
                        <input
                          id="bc-photo"
                          type="file"
                          accept="image/*"
                          className="form-control"
                          onChange={handleFileUpload}
                        />
                        {uploadedAttachment && (
                          <div className="form-text text-success">{uploadedAttachment.originalName}</div>
                        )}
                      </div>
                      <div className="col-12">
                        <button type="submit" className="btn btn-warning text-dark btn-lg fw-bold">
                          Broadcast Request to Nearby Mechanics
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div>
                      <div className="row g-2 mb-3">
                        <div className="col-md-4">
                          <input
                            type="text"
                            className="form-control"
                            placeholder="Search name, location, specialty..."
                            aria-label="Search mechanics"
                            value={mechSearch}
                            onChange={(e) => setMechSearch(e.target.value)}
                          />
                        </div>
                        <div className="col-md-3">
                          <select
                            className="form-select"
                            aria-label="Filter by category"
                            value={mechCatFilter}
                            onChange={(e) => setMechCatFilter(e.target.value)}
                          >
                            <option value="">All Categories</option>
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-md-3">
                          <select
                            className="form-select"
                            aria-label="Sort mechanics"
                            value={mechSort}
                            onChange={(e) => setMechSort(e.target.value)}
                          >
                            <option value="rating">Best Rated</option>
                            <option value="jobs">Most Completed</option>
                            <option value="distance">Nearest First</option>
                          </select>
                        </div>
                        <div className="col-md-2">
                          <button type="button" className="btn btn-outline-primary w-100" onClick={() => loadMechanics(1)}>
                            Search
                          </button>
                        </div>
                      </div>

                      <div className="row g-3">
                        {mechanics.length === 0 ? (
                          <div className="col-12 text-center text-muted py-4">
                            No online mechanics matched your filter.
                          </div>
                        ) : (
                          mechanics.map((m) => (
                            <div key={m.id} className="col-md-6 col-lg-4">
                              <div className="card border h-100 p-3">
                                <div className="d-flex justify-content-between align-items-start mb-2">
                                  <div>
                                    <h3 className="h6 fw-bold mb-0">{m.name}</h3>
                                    <small className="text-muted">{m.specialty}</small>
                                  </div>
                                  <span className="badge bg-success">Online</span>
                                </div>
                                <p className="small text-muted mb-1">
                                  {m.location} {m.distanceKm !== null ? `(${m.distanceKm} km)` : ''}
                                </p>
                                <p className="small text-muted mb-3">
                                  {m.ratingCount > 0 ? `${m.averageRating}/5 ★` : 'New'} &bull; {m.completedJobs} jobs
                                </p>
                                <button
                                  type="button"
                                  className="btn btn-outline-primary btn-sm mt-auto fw-bold"
                                  onClick={() => {
                                    setDirectTarget(m);
                                    setDirectLocation(bcLocation);
                                  }}
                                >
                                  Select &amp; Send Direct Request
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                      <PaginationBar pagination={mechPagination} onPageChange={(p) => loadMechanics(p)} />
                    </div>
                  )}
                </div>
              </div>

              <div className="row g-4">
                <div className="col-lg-8">
                  <div className="card shadow-sm">
                    <div className="card-header bg-dark text-white d-flex justify-content-between align-items-center">
                      <h2 className="h6 mb-0 fw-bold">Recent Assistance Requests</h2>
                      <button type="button" className="btn btn-sm btn-outline-light" onClick={() => loadRequests(1)}>
                        Refresh
                      </button>
                    </div>
                    <div className="table-responsive">
                      <table className="table table-hover align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th className="ps-3">Type</th>
                            <th>Issue &amp; Location</th>
                            <th>Mechanic</th>
                            <th>Status</th>
                            <th className="text-center">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {requests.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="text-center text-muted py-4">
                                No requests yet.
                              </td>
                            </tr>
                          ) : (
                            requests.map((r) => (
                              <tr key={r.id}>
                                <td className="ps-3">
                                  <span className={`badge ${r.requestType === 'broadcast' ? 'bg-warning text-dark' : 'bg-primary'}`}>
                                    {r.requestType}
                                  </span>
                                  <div className="mt-1">
                                    <UrgencyBadge urgency={r.urgency} />
                                  </div>
                                </td>
                                <td>
                                  <div className="fw-semibold">{r.issueDescription}</div>
                                  <div className="small text-muted">{r.location}</div>
                                  {r.attachments && r.attachments.length > 0 && (
                                    <button
                                      type="button"
                                      className="btn btn-link btn-sm p-0 text-start"
                                      onClick={() => setPreviewAttachment(r.attachments[0])}
                                    >
                                      View photo
                                    </button>
                                  )}
                                </td>
                                <td>
                                  {r.mechanic ? (
                                    <div>
                                      <div className="fw-bold text-primary">{r.mechanic.name}</div>
                                      <div className="small text-muted">{r.mechanic.phone}</div>
                                    </div>
                                  ) : (
                                    <span className="text-muted small">Waiting for first mechanic...</span>
                                  )}
                                </td>
                                <td>
                                  <StatusBadge status={r.status} />
                                  <ProgressStepper status={r.status} />
                                </td>
                                <td className="text-center">
                                  <div className="d-flex flex-column gap-1 align-items-center">
                                    {r.mechanic && ['Accepted', 'In Progress', 'Completed'].includes(r.status) && (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline-primary"
                                        onClick={() => setChatRequest(r)}
                                      >
                                        Live Chat
                                      </button>
                                    )}
                                    {r.payment && r.payment.status === 'Pending' && (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-success fw-bold"
                                        onClick={() => handlePayInvoice(r.payment.id)}
                                      >
                                        Pay ${r.payment.amount}
                                      </button>
                                    )}
                                    {r.payment && r.payment.status === 'Paid' && (
                                      <span className="badge bg-success">Paid ${r.payment.amount}</span>
                                    )}
                                    {r.status === 'Pending' && (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline-danger"
                                        onClick={() => handleCancel(r.id)}
                                      >
                                        Cancel
                                      </button>
                                    )}
                                    {r.status === 'Completed' && r.rating === 0 && (
                                      <div className="d-flex flex-column gap-1 mt-1" style={{ minWidth: '160px' }}>
                                        <div className="d-flex gap-1">
                                          <select
                                            className="form-select form-select-sm"
                                            aria-label="Star rating"
                                            value={(ratingDrafts[r.id] && ratingDrafts[r.id].rating) || 5}
                                            onChange={(e) =>
                                              setRatingDrafts((prev) => ({
                                                ...prev,
                                                [r.id]: { ...(prev[r.id] || {}), rating: e.target.value }
                                              }))
                                            }
                                          >
                                            <option value={5}>5 ★</option>
                                            <option value={4}>4 ★</option>
                                            <option value={3}>3 ★</option>
                                            <option value={2}>2 ★</option>
                                            <option value={1}>1 ★</option>
                                          </select>
                                          <button
                                            type="button"
                                            className="btn btn-sm btn-warning fw-bold"
                                            onClick={() => handleRate(r.id)}
                                          >
                                            Rate
                                          </button>
                                        </div>
                                        <input
                                          type="text"
                                          className="form-control form-control-sm"
                                          placeholder="Review..."
                                          value={(ratingDrafts[r.id] && ratingDrafts[r.id].review) || ''}
                                          onChange={(e) =>
                                            setRatingDrafts((prev) => ({
                                              ...prev,
                                              [r.id]: { rating: 5, ...(prev[r.id] || {}), review: e.target.value }
                                            }))
                                          }
                                        />
                                      </div>
                                    )}
                                    {r.rating > 0 && (
                                      <span className="text-warning fw-bold small">{r.rating}/5 ★</span>
                                    )}
                                    {(r.status === 'Cancelled' || r.status === 'Declined') && (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline-warning text-dark fw-bold"
                                        onClick={() => handleRebroadcast(r)}
                                      >
                                        Re-broadcast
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
                      pagination={reqPagination}
                      onPageChange={(p) => {
                        setReqPage(p);
                        loadRequests(p);
                      }}
                    />
                  </div>
                </div>

                <div className="col-lg-4">
                  <div className="card shadow-sm h-100 text-white" style={{ background: 'linear-gradient(135deg, #0f5132, #198754)' }}>
                    <div className="card-body p-4">
                      <h2 className="h5 fw-bold mb-2">Platform Feedback</h2>
                      <p className="small opacity-90">Share feedback with the system administrators.</p>
                      <form onSubmit={handleFeedbackSubmit}>
                        <select
                          className="form-select form-select-sm mb-2 border-0"
                          aria-label="Feedback category"
                          value={fbCategory}
                          onChange={(e) => setFbCategory(e.target.value)}
                        >
                          <option value="General">General</option>
                          <option value="Service Quality">Service Quality</option>
                          <option value="Suggestion">Suggestion</option>
                          <option value="Bug Report">Bug Report</option>
                        </select>
                        <textarea
                          className="form-control border-0 mb-3"
                          rows={3}
                          value={fbMessage}
                          onChange={(e) => setFbMessage(e.target.value)}
                          placeholder="Write your feedback..."
                          required
                        />
                        <button type="submit" className="btn btn-light text-success fw-bold w-100">
                          Submit Feedback
                        </button>
                      </form>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'requests' && (
            <div className="card shadow-sm">
              <div className="card-header bg-white d-flex flex-wrap gap-2 justify-content-between align-items-center py-3">
                <div className="d-flex gap-2">
                  <select
                    className="form-select form-select-sm w-auto"
                    aria-label="Filter requests by type"
                    value={reqTypeFilter}
                    onChange={(e) => {
                      setReqTypeFilter(e.target.value);
                      setReqPage(1);
                    }}
                  >
                    <option value="">All Types</option>
                    <option value="broadcast">Broadcast</option>
                    <option value="direct">Direct</option>
                  </select>
                  <select
                    className="form-select form-select-sm w-auto"
                    aria-label="Filter requests by status"
                    value={reqStatusFilter}
                    onChange={(e) => {
                      setReqStatusFilter(e.target.value);
                      setReqPage(1);
                    }}
                  >
                    <option value="">All Statuses</option>
                    <option value="Pending">Pending</option>
                    <option value="Accepted">Accepted</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => loadRequests(1)}>
                  Apply Filters
                </button>
              </div>
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-dark">
                    <tr>
                      <th className="ps-3">Type</th>
                      <th>Issue &amp; Location</th>
                      <th>Mechanic</th>
                      <th>Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((r) => (
                      <tr key={r.id}>
                        <td className="ps-3">{r.requestType}</td>
                        <td>
                          <strong>{r.issueDescription}</strong>
                          <div className="small text-muted">{r.location}</div>
                        </td>
                        <td>{r.mechanic ? r.mechanic.name : 'Unassigned'}</td>
                        <td>
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="small text-muted">{new Date(r.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                pagination={reqPagination}
                onPageChange={(p) => {
                  setReqPage(p);
                  loadRequests(p);
                }}
              />
            </div>
          )}

          {activeTab === 'payments' && (
            <div className="card shadow-sm">
              <div className="card-header bg-dark text-white fw-bold">My Service Invoices &amp; Payments</div>
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th className="ps-3">Mechanic</th>
                      <th>Issue</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Reference</th>
                      <th className="text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center text-muted py-4">
                          No invoices received yet.
                        </td>
                      </tr>
                    ) : (
                      payments.map((p) => (
                        <tr key={p.id}>
                          <td className="ps-3 fw-bold">{p.mechanic ? p.mechanic.name : '-'}</td>
                          <td>{p.request ? p.request.issueDescription : '-'}</td>
                          <td className="fw-bold">
                            {p.amount} {p.currency}
                          </td>
                          <td>
                            <StatusBadge status={p.status} />
                          </td>
                          <td className="small text-muted">{p.transactionRef || '-'}</td>
                          <td className="text-center">
                            {p.status === 'Pending' ? (
                              <button
                                type="button"
                                className="btn btn-sm btn-success fw-bold"
                                onClick={() => handlePayInvoice(p.id)}
                              >
                                Pay Now
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary fw-bold"
                                onClick={() => setReceiptPayment(p)}
                              >
                                View Receipt
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="row g-4">
              <div className="col-md-6">
                <div className="card shadow-sm p-4">
                  <h2 className="h5 fw-bold text-primary mb-3">Personal Information</h2>
                  <form onSubmit={handleProfileUpdate}>
                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="prof-email">
                        Email (Read-only)
                      </label>
                      <input
                        id="prof-email"
                        type="email"
                        className="form-control"
                        value={(session.profile && session.profile.email) || ''}
                        disabled
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="prof-name">
                        Full Name
                      </label>
                      <input
                        id="prof-name"
                        type="text"
                        className="form-control"
                        value={profName}
                        onChange={(e) => setProfName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="prof-phone">
                        Phone
                      </label>
                      <input
                        id="prof-phone"
                        type="text"
                        className="form-control"
                        value={profPhone}
                        onChange={(e) => setProfPhone(e.target.value)}
                        required
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="prof-vehicle">
                        Default Vehicle
                      </label>
                      <input
                        id="prof-vehicle"
                        type="text"
                        className="form-control"
                        value={profVehicle}
                        onChange={(e) => setProfVehicle(e.target.value)}
                      />
                    </div>
                    <button type="submit" className="btn btn-primary fw-bold">
                      Save Profile
                    </button>
                  </form>
                </div>
              </div>
              <div className="col-md-6">
                <div className="card shadow-sm p-4 border-top border-danger border-4">
                  <h2 className="h5 fw-bold text-danger mb-3">Change Password</h2>
                  <form onSubmit={handlePasswordUpdate}>
                    <PasswordField
                      id="user-curr-pass"
                      label="Current Password"
                      value={currPass}
                      onChange={setCurrPass}
                    />
                    <PasswordField
                      id="user-new-pass"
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

          {directTarget && (
            <div className="chat-backdrop" role="dialog" aria-modal="true" aria-label="Direct request form">
              <div className="chat-dialog p-4">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h3 className="h5 fw-bold mb-0">Direct Request to {directTarget.name}</h3>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close direct request dialog"
                    onClick={() => setDirectTarget(null)}
                  ></button>
                </div>
                <form onSubmit={handleDirectSubmit}>
                  <div className="mb-3">
                    <label className="form-label fw-bold" htmlFor="direct-loc">
                      Location
                    </label>
                    <input
                      id="direct-loc"
                      type="text"
                      className="form-control"
                      value={directLocation}
                      onChange={(e) => setDirectLocation(e.target.value)}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-bold" htmlFor="direct-urg">
                      Urgency
                    </label>
                    <select
                      id="direct-urg"
                      className="form-select"
                      value={directUrgency}
                      onChange={(e) => setDirectUrgency(e.target.value)}
                    >
                      <option value="Normal">Normal</option>
                      <option value="High">High</option>
                      <option value="Emergency">Emergency</option>
                    </select>
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-bold" htmlFor="direct-issue">
                      Issue Description
                    </label>
                    <textarea
                      id="direct-issue"
                      className="form-control"
                      rows={3}
                      value={directIssue}
                      onChange={(e) => setDirectIssue(e.target.value)}
                      required
                    />
                  </div>
                  <div className="d-flex justify-content-end gap-2">
                    <button type="button" className="btn btn-secondary" onClick={() => setDirectTarget(null)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary fw-bold">
                      Send Direct Request
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {receiptPayment && (
            <div className="chat-backdrop" role="dialog" aria-modal="true" aria-label="Payment receipt">
              <div className="chat-dialog p-4">
                <div className="d-flex justify-content-between align-items-center mb-3 border-bottom pb-2">
                  <h3 className="h5 fw-bold mb-0 text-success">ORVBA Service Receipt</h3>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close receipt"
                    onClick={() => setReceiptPayment(null)}
                  ></button>
                </div>
                <div className="small mb-3">
                  <div className="d-flex justify-content-between py-1">
                    <span className="text-muted">Transaction Ref</span>
                    <strong>{receiptPayment.transactionRef || '-'}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-1">
                    <span className="text-muted">Mechanic</span>
                    <strong>{receiptPayment.mechanic ? receiptPayment.mechanic.name : '-'}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-1">
                    <span className="text-muted">Issue</span>
                    <strong>{receiptPayment.request ? receiptPayment.request.issueDescription : '-'}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-1">
                    <span className="text-muted">Method</span>
                    <strong className="text-uppercase">{receiptPayment.method}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-1 border-top mt-2 pt-2 fs-6">
                    <span className="fw-bold">Total Paid</span>
                    <strong className="text-success">
                      {receiptPayment.amount} {receiptPayment.currency}
                    </strong>
                  </div>
                </div>
                <div className="d-flex justify-content-end gap-2">
                  <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => window.print()}>
                    Print Receipt
                  </button>
                  <button type="button" className="btn btn-dark btn-sm" onClick={() => setReceiptPayment(null)}>
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}

          {chatRequest && (
            <ChatModal
              request={chatRequest}
              role="user"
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
