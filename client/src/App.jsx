import { NavLink, Route, Routes } from "react-router-dom";
import Collection from "./components/Collection.jsx";
import UploadCard from "./components/UploadCard.jsx";
import CardDetail from "./components/CardDetail.jsx";

export default function App() {
  return (
    <div className="app">
      <div className="topbar">
        <div className="brand">
          Card<span>Vault</span>
        </div>
        <nav>
          <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>
            Collection
          </NavLink>
          <NavLink to="/add" className={({ isActive }) => (isActive ? "active" : "")}>
            + Add Card
          </NavLink>
        </nav>
      </div>

      <Routes>
        <Route path="/" element={<Collection />} />
        <Route path="/add" element={<UploadCard />} />
        <Route path="/cards/:id" element={<CardDetail />} />
      </Routes>
    </div>
  );
}
