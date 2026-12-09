import React, { useState, useEffect } from 'react';
import { createRoleSocket } from '../context/RoleSessionContext';

export default function ChatModal({ request, role, token, apiCall, onClose }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!request) return;
    let active = true;

    apiCall(`/api/v1/${role}/requests/${request.id}/messages`)
      .then((d) => {
        if (active) setMessages(d.messages || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });

    const socket = createRoleSocket(token, {
      'chat:message': (msg) => {
        if (msg.requestId === request.id) {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        }
      },
      'request:join_error': (errPayload) => {
        if (active && errPayload && errPayload.message) {
          setError(errPayload.message);
        }
      }
    });
    if (socket) {
      socket.emit('request:join', request.id);
    }

    return () => {
      active = false;
      if (socket) {
        socket.emit('request:leave', request.id);
        socket.disconnect();
      }
    };
  }, [request, role, token, apiCall]);

  async function handleSend(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setError('');
    try {
      const data = await apiCall(`/api/v1/${role}/requests/${request.id}/messages`, {
        method: 'POST',
        body: { body: text }
      });
      setMessages((prev) =>
        prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
      );
      setText('');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="chat-backdrop" role="dialog" aria-modal="true" aria-label="Live request chat">
      <div className="chat-dialog">
        <div className="bg-dark text-white px-3 py-3 d-flex justify-content-between align-items-center">
          <div>
            <h3 className="h6 mb-0 fw-bold">
              <i className="fa-solid fa-comments me-2 text-warning" aria-hidden="true"></i>
              Live Dispatch Chat
            </h3>
            <small className="opacity-75">{request.issueDescription}</small>
          </div>
          <button
            type="button"
            className="btn-close btn-close-white"
            aria-label="Close chat"
            onClick={onClose}
          ></button>
        </div>

        <div className="chat-messages">
          {error && <div className="alert alert-danger py-2 small">{error}</div>}
          {messages.length === 0 ? (
            <p className="text-muted text-center small my-4">No messages yet. Start coordinating arrival details.</p>
          ) : (
            messages.map((m) => {
              const isSelf = m.senderRole === role;
              return (
                <div key={m.id} className={`chat-bubble ${isSelf ? 'self' : 'other'}`}>
                  <div className="small fw-bold opacity-75 mb-1">
                    {m.senderName} ({m.senderRole})
                  </div>
                  <div>{m.body}</div>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={handleSend} className="p-3 bg-white border-top d-flex gap-2">
          <input
            type="text"
            className="form-control"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type a message..."
            aria-label="Chat message"
            required
          />
          <button type="submit" className="btn btn-primary fw-bold">
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
