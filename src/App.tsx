import { Navigate, Route, Routes, useSearchParams } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { Landing } from "./pages/Landing";
import { Batches } from "./pages/Batches";
import { BatchDetail } from "./pages/BatchDetail";
import { Watch } from "./pages/Watch";
import { Topic } from "./pages/Topic";
import { NotFound } from "./pages/NotFound";
import type { ReactNode } from "react";

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return null;
  if (!user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

/** Mirrors the original site's /study?batchId=… URL. */
function StudyRedirect() {
  const [params] = useSearchParams();
  const id = params.get("batchId");
  return <Navigate to={id ? `/batch/${id}` : "/batches"} replace />;
}

/** Mirrors the source site's /pw/subjects?batch_id=… and /pw/enroll?batchid=… URLs. */
function PwBatchRedirect() {
  const [params] = useSearchParams();
  const id = params.get("batch_id") || params.get("batchid") || "";
  return <Navigate to={id ? `/batch/${id}` : "/batches"} replace />;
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
      <Route path="/study" element={<StudyRedirect />} />
      <Route
        path="/study/topic"
        element={
          <RequireAuth>
            <Topic />
          </RequireAuth>
        }
      />
      <Route path="/pw" element={<Navigate to="/batches" replace />} />
      <Route path="/pw/batches" element={<Navigate to="/batches" replace />} />
      <Route path="/pw/subjects" element={<PwBatchRedirect />} />
      <Route path="/pw/enroll" element={<PwBatchRedirect />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
