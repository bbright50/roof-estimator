import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import App from "./App.tsx";
import Home from "./pages/Home.tsx";
import Resolve from "./pages/Resolve.tsx";
import Pipeline from "./pages/Pipeline.tsx";
import Comparison from "./pages/Comparison.tsx";
import TierDetail from "./pages/TierDetail.tsx";
import MaterialsPreview from "./pages/MaterialsPreview.tsx";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/resolve" element={<Resolve />} />
          <Route path="/pipeline/:id" element={<Pipeline />} />
          <Route path="/e/:id" element={<Comparison />} />
          <Route path="/e/:id/:grade" element={<TierDetail />} />
          <Route path="/materials-preview" element={<MaterialsPreview />} />
        </Routes>
      </App>
    </BrowserRouter>
  </React.StrictMode>
);
