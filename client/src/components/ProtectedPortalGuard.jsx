import React from 'react';

export default function ProtectedPortalGuard({ isAuthenticated, authView, children }) {
  if (!isAuthenticated) {
    return authView;
  }
  return children;
}
