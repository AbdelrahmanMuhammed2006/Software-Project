import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { RoleSessionProvider } from './context/RoleSessionContext';
import HomePage from './pages/HomePage';
import UserPortalPage from './pages/UserPortalPage';
import MechanicPortalPage from './pages/MechanicPortalPage';
import AdminPortalPage from './pages/AdminPortalPage';
import WorkspacePage from './pages/WorkspacePage';

export default function App() {
  return (
    <RoleSessionProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/user" element={<UserPortalPage />} />
          <Route path="/mechanic" element={<MechanicPortalPage />} />
          <Route path="/admin" element={<AdminPortalPage />} />
          <Route path="/workspace" element={<WorkspacePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </RoleSessionProvider>
  );
}
