import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { UIProvider } from './contexts/UIContext';
import { AppProvider } from './contexts/AppContext';

// Layout
import { MainLayout } from './components/layout/MainLayout';

// Pages
import { Landing } from './pages/Landing';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Papers } from './pages/Papers';
import { UploadPdf } from './pages/UploadPdf';
import { ManualEntry } from './pages/ManualEntry';
import { VariantGen } from './pages/VariantGen';
import { Verification } from './pages/Verification';
import { Review } from './pages/Review';
import { Resources } from './pages/Resources';
import { AddResource } from './pages/AddResource';
import { Registration } from './pages/Registration';
import { Students } from './pages/Students';
import { Teachers } from './pages/Teachers';
import { TeacherDetail } from './pages/TeacherDetail';
import { Exams } from './pages/Exams';

function App() {
  return (
    <AuthProvider>
      <UIProvider>
        <AppProvider>
          <Routes>
            {/* Standalone full-screen routes */}
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/registration" element={<Registration />} />
            <Route path="/application" element={<Navigate to="/registration" replace />} />

            {/* Protected routes wrapped in MainLayout */}
            <Route element={<MainLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/teachers" element={<Teachers />} />
              <Route path="/admin/teachers" element={<Navigate to="/teachers" replace />} />
              <Route path="/admin/teachers/:id" element={<TeacherDetail />} />
              <Route path="/teachers/:id" element={<TeacherDetail />} />
              <Route path="/exams" element={<Exams />} />
              <Route path="/admin/exams" element={<Navigate to="/exams" replace />} />
              <Route path="/papers" element={<Papers />} />
              <Route path="/students" element={<Students />} />
              <Route path="/student_roster" element={<Navigate to="/students" replace />} />
              <Route path="/upload_pdf" element={<UploadPdf />} />
              <Route path="/manual_entry" element={<ManualEntry />} />
              <Route path="/variant_gen" element={<VariantGen />} />
              <Route path="/verification" element={<Verification />} />
              <Route path="/review" element={<Review />} />
              <Route path="/resources" element={<Resources />} />
              <Route path="/study-library" element={<Navigate to="/resources" replace />} />
              <Route path="/add-resources" element={<Navigate to="/resources" replace />} />
              <Route path="/add-resource" element={<AddResource />} />
              <Route path="/add_resource" element={<Navigate to="/add-resource" replace />} />
            </Route>

            {/* Default redirect to login (which will auto-redirect to dashboard if authed) */}
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </AppProvider>
      </UIProvider>
    </AuthProvider>
  );
}

export default App;
