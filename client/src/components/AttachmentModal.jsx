import React, { useEffect, useState } from 'react';

export default function AttachmentModal({ attachment, token, onClose }) {
  const [objectUrl, setObjectUrl] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!attachment) return undefined;
    let active = true;
    let createdUrl = null;
    setError('');
    setObjectUrl(null);

    fetch(attachment.url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then(async (res) => {
        if (!res.ok) {
          let msg = `Unable to load image (${res.status})`;
          try {
            const payload = await res.json();
            if (payload && payload.message) msg = payload.message;
          } catch (_err) {}
          throw new Error(msg);
        }
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load attachment.');
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [attachment, token]);

  if (!attachment) return null;

  return (
    <div className="chat-backdrop" role="dialog" aria-modal="true" aria-label="Diagnostic attachment preview">
      <div className="chat-dialog p-3">
        <div className="d-flex justify-content-between align-items-center border-bottom pb-2 mb-3">
          <h3 className="h6 fw-bold mb-0 text-truncate">{attachment.originalName || 'Diagnostic Photo'}</h3>
          <button
            type="button"
            className="btn-close"
            aria-label="Close attachment preview"
            onClick={onClose}
          ></button>
        </div>
        {error ? (
          <div className="alert alert-danger py-2 small mb-0">{error}</div>
        ) : !objectUrl ? (
          <div className="text-center text-muted py-4 small">Loading diagnostic photo...</div>
        ) : (
          <div className="text-center">
            <img
              src={objectUrl}
              alt={attachment.originalName || 'Breakdown diagnostic photo'}
              className="img-fluid rounded border"
              style={{ maxHeight: '65vh', objectFit: 'contain' }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
