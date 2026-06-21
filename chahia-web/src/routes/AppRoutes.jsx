import { Routes, Route } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute.jsx";
import AuthPage from "../pages/AuthPage.jsx";
import VehicleDetailsPage from "../pages/VehicleDetailsPage.jsx";
import VehicleDiagnosticPage from "../pages/VehicleDiagnosticPage.jsx";
import App from "../App.jsx";

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/auth" element={<AuthPage />} />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <App />
          </ProtectedRoute>
        }
      />

      <Route
        path="/vehicle"
        element={
          <ProtectedRoute>
            <VehicleDetailsPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/vehicle/diagnostic"
        element={
          <ProtectedRoute>
            <VehicleDiagnosticPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="*"
        element={
          <ProtectedRoute>
            <App />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}