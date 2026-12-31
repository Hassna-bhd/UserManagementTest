import { BrowserRouter, Routes, Route, Navigate, Link } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./Pages/Login";
import Register from "./Pages/Register";
import ForgotPassword from "./Pages/ForgotPassword";
import ResetPassword from "./Pages/ResetPassword";
import Dashboard from "./Pages/Dashboard";
import Profile from "./Pages/Profile";
import Organisation from "./Pages/Organisation";
import Tracking from "./Pages/Tracking";
import Interns from "./Pages/Interns";
import Admin from "./Pages/Admin";
import { useTranslation } from "react-i18next";
import AuthLayout from "./components/AuthLayout";
import AppShell from "./components/AppShell";
import { supabaseConfigured } from "./lib/supabase";

export default function App() {
  const { t } = useTranslation();
  if (!supabaseConfigured) {
    return <div className="page-center"><div className="card"><h1>{t("configTitle")}</h1><p>{t("configHelp")}</p></div></div>;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route element={<AuthLayout />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/accept-invite" element={<ResetPassword invite />} />
        </Route>
        <Route path="/profile" element={ <ProtectedRoute> <AppShell><Profile /></AppShell> </ProtectedRoute> } />
        <Route path="/dashboard" element={ <ProtectedRoute> <AppShell><Dashboard /></AppShell> </ProtectedRoute> } />
        <Route path="/organisation" element={<ProtectedRoute><AppShell><Organisation /></AppShell></ProtectedRoute>} />
        <Route path="/tracking" element={<ProtectedRoute><AppShell><Tracking /></AppShell></ProtectedRoute>} />
        <Route path="/interns" element={<ProtectedRoute><AppShell><Interns /></AppShell></ProtectedRoute>} />
        <Route path="/interns/:internId" element={<ProtectedRoute><AppShell><Interns /></AppShell></ProtectedRoute>} />
        <Route path="/cohorts" element={<ProtectedRoute><AppShell><Organisation initialSection="cohorts" requiredRole="ADMIN" /></AppShell></ProtectedRoute>} />
        <Route path="/tracks" element={<ProtectedRoute><AppShell><Organisation initialSection="tracks" requiredRole="ADMIN" /></AppShell></ProtectedRoute>} />
        <Route path="/assignments" element={<ProtectedRoute><AppShell><Organisation initialSection="mentorships" requiredRole="ADMIN" /></AppShell></ProtectedRoute>} />
        <Route path="/projects" element={<ProtectedRoute><AppShell><Organisation initialSection="projects" /></AppShell></ProtectedRoute>} />
        <Route path="/tasks" element={<ProtectedRoute><AppShell><Organisation initialSection="tasks" /></AppShell></ProtectedRoute>} />
        <Route path="/my-project" element={<ProtectedRoute><AppShell><Organisation initialSection="projects" requiredRole="INTERN" /></AppShell></ProtectedRoute>} />
        <Route path="/my-tasks" element={<ProtectedRoute><AppShell><Organisation initialSection="tasks" requiredRole="INTERN" /></AppShell></ProtectedRoute>} />
        <Route path="/my-submissions" element={<ProtectedRoute><AppShell><Organisation initialSection="tasks" requiredRole="INTERN" /></AppShell></ProtectedRoute>} />
        <Route path="/reviews" element={<ProtectedRoute><AppShell><Organisation initialSection="tasks" initialStatus="IN_REVIEW" requiredRole="MENTOR" /></AppShell></ProtectedRoute>} />
        <Route path="/audit" element={<ProtectedRoute><AppShell><Organisation initialSection="audit_logs" requiredRole="ADMIN" /></AppShell></ProtectedRoute>} />
        <Route path="/admin" element={ <ProtectedRoute needAdmin={true}>  <AppShell><Admin /></AppShell>  </ProtectedRoute> } />
        <Route path="*" element={<div className="page-center"><div className="card"><h1>{t("notFound")}</h1><Link className="link" to="/">{t("home")}</Link></div></div>} />
      </Routes>
    </BrowserRouter>
  );
}
