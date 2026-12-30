import { BrowserRouter, Routes, Route, Navigate, Link } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./Pages/Login";
import Register from "./Pages/Register";
import ForgotPassword from "./Pages/ForgotPassword";
import ResetPassword from "./Pages/ResetPassword";
import Dashboard from "./Pages/Dashboard";
import Profile from "./Pages/Profile";
import Organisation from "./Pages/Organisation";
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
        <Route path="/admin" element={ <ProtectedRoute needAdmin={true}>  <AppShell><Admin /></AppShell>  </ProtectedRoute> } />
        <Route path="*" element={<div className="page-center"><div className="card"><h1>{t("notFound")}</h1><Link className="link" to="/">{t("home")}</Link></div></div>} />
      </Routes>
    </BrowserRouter>
  );
}
