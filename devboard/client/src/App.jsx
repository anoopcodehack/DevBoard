import React, { useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { BoardProvider, useBoard } from "./context/BoardContext";
import Home from "./pages/Home";
import Dashboard from "./pages/Dashboard";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import TaskPage from "./pages/TaskPage";
import Analytics from "./pages/Analytics";
import OfflineBanner from "./components/common/OfflineBanner";
import IntroLoader from "./components/common/IntroLoader";
import SharedBoard from "./pages/SharedBoard";

const PrivateRoute = ({ children }) => {
  const { user } = useBoard();
  return user ? children : <Navigate to="/login" replace />;
};

const RootRoute = () => {
  const { user } = useBoard();
  return user ? <Dashboard /> : <Home />;
};

const AppRoutes = () => (
  <Routes>
    <Route path="/login" element={<Login />} />
    <Route path="/" element={<RootRoute />} />
    <Route path="/analytics" element={<PrivateRoute><Analytics /></PrivateRoute>}/>
    <Route path="/share/:token" element={<SharedBoard />} />
    <Route path="/task/:id" element={<PrivateRoute><TaskPage /></PrivateRoute>} />
    <Route path="*" element={<NotFound />} />
  </Routes>
);

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("App render error:", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#f8f9fc] text-zinc-900 flex flex-col items-center justify-center p-6 text-center font-sans">
          <h2 className="text-base font-bold mb-1">Something went wrong loading the board</h2>
          <p className="text-xs font-mono-code text-rose-600 mb-4 max-w-md">
            {this.state.error?.message || "Unexpected error"}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-black text-white text-xs font-medium"
          >
            Reload App
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const ShareToggle = () => {
  const { user } = useBoard();
  const [shareToken, setShareToken] = useState(null);

  if (!user) return null;

  const enableSharing = async () => {
    try {
      const res = await fetch('/api/share/enable', {
        method: 'POST',
        headers: { Authorization: `Bearer ${user.token}` },
      });
      const data = await res.json();
      setShareToken(data.url);
    } catch (err) {
      console.error('Failed to enable sharing', err);
    }
  };

  const disableSharing = async () => {
    try {
      await fetch('/api/share/disable', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${user.token}` },
      });
      setShareToken(null);
    } catch (err) {
      console.error('Failed to disable sharing', err);
    }
  };

  return (
    <div className="fixed top-4 right-4 z-50">
      {shareToken ? (
        <div className="alert alert-success">
          <span>Share URL: <code className="font-mono">{shareToken}</code></span>
          <button onClick={disableSharing} className="ml-2 btn-sm">
            Disable
          </button>
        </div>
      ) : (
        <button onClick={enableSharing} className="btn btn-primary">
          Enable sharing
        </button>
      )}
    </div>
  );
};

const App = () => {
  const [showIntro, setShowIntro] = useState(true);

  return (
    <AppErrorBoundary>
      <BoardProvider>
        {showIntro && <IntroLoader onComplete={() => setShowIntro(false)} />}
        <OfflineBanner />
        <BrowserRouter>
          <AppRoutes />
          <ToastContainer position="bottom-right" theme="light" autoClose={2000} />
          <ShareToggle />
        </BrowserRouter>
      </BoardProvider>
    </AppErrorBoundary>
  );
};

export default App;