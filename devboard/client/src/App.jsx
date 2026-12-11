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
    <Route path="/task/:id" element={<PrivateRoute><TaskPage /></PrivateRoute>} />
    <Route path="*" element={<NotFound />} />
  </Routes>
);

const App = () => {
  const [showIntro, setShowIntro] = useState(true);

  return (
    <BoardProvider>
      {showIntro && <IntroLoader onComplete={() => setShowIntro(false)} />}
      <OfflineBanner />
      <BrowserRouter>
        <AppRoutes />
        <ToastContainer position="bottom-right" theme="light" autoClose={2000} />
      </BrowserRouter>
    </BoardProvider>
  );
};

export default App;
