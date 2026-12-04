import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { Landing } from "./pages/Landing";
import { Batches } from "./pages/Batches";
import { BatchDetail } from "./pages/BatchDetail";
import { Watch } from "./pages/Watch";
import { NotFound } from "./pages/NotFound";
import type { ReactNode } from "react";

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return null;
  if (!user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route
        path="/batches"
        element={
          <RequireAuth>
            <Batches />
          </RequireAuth>
        }
      />
      <Route
        path="/batch/:id"
        element={
          <RequireAuth>
            <BatchDetail />
          </RequireAuth>
        }
      />
      <Route
        path="/watch/:batchId/:lectureId"
        element={
          <RequireAuth>
            <Watch />
          </RequireAuth>
        }
      />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
