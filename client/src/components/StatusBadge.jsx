import React from 'react';

const STATUS_CLASSES = {
  Pending: 'bg-secondary',
  Accepted: 'bg-info text-dark',
  'In Progress': 'bg-warning text-dark',
  Completed: 'bg-success',
  Cancelled: 'bg-dark',
  Declined: 'bg-danger',
  Allowed: 'bg-success',
  Blocked: 'bg-danger',
  Paid: 'bg-success'
};

const URGENCY_CLASSES = {
  Emergency: 'bg-danger',
  High: 'bg-warning text-dark',
  Normal: 'bg-primary'
};

export function StatusBadge({ status }) {
  const cls = STATUS_CLASSES[status] || 'bg-secondary';
  return <span className={`badge rounded-pill px-3 py-2 ${cls}`}>{status}</span>;
}

export function UrgencyBadge({ urgency }) {
  const cls = URGENCY_CLASSES[urgency] || 'bg-primary';
  return <span className={`badge ${cls}`}>{urgency || 'Normal'}</span>;
}

export function ProgressStepper({ status }) {
  if (status === 'Cancelled' || status === 'Declined') return null;
  const steps = ['Pending', 'Accepted', 'In Progress', 'Completed'];
  const currentIndex = steps.indexOf(status);
  if (currentIndex === -1) return null;
  return (
    <div className="d-flex gap-1 mt-1" style={{ maxWidth: '170px' }} aria-label={`Progress: ${status}`}>
      {steps.map((step, idx) => {
        const active = idx <= currentIndex;
        const color = active ? (status === 'Completed' ? 'bg-success' : 'bg-primary') : 'bg-light border';
        return (
          <span
            key={step}
            title={step}
            className={`flex-fill rounded-pill ${color}`}
            style={{ height: '5px' }}
          />
        );
      })}
    </div>
  );
}
