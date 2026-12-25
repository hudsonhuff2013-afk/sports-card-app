import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listCards, photoUrl } from "../api.js";

export default function Collection() {
  const [cards, setCards] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    listCards().then(setCards).catch((err) => setError(err.message));
  }, []);

  if (error) return <div className="banner warn">{error}</div>;
  if (!cards) return <p className="spinner-text">Loading collection…</p>;

  const totalValue = cards.reduce((sum, c) => sum + (c.priceEstimate?.average ?? 0), 0);

  if (cards.length === 0) {
    return (
      <div className="empty-state card-panel">
        <h2>Your collection is empty</h2>
        <p>Add your first card to get a price estimate.</p>
        <Link to="/add" className="btn" style={{ display: "inline-block", marginTop: 10, textDecoration: "none" }}>
          + Add Card
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="collection-summary">
        <div className="stat">
          <div className="label">Cards</div>
          <div className="value">{cards.length}</div>
        </div>
        <div className="stat">
          <div className="label">Estimated Value</div>
          <div className="value">${totalValue.toFixed(2)}</div>
        </div>
      </div>

      <div className="card-grid">
        {cards.map((card) => (
          <Link to={`/cards/${card.id}`} key={card.id} className="card-tile">
            <img src={photoUrl(card.photoFilename)} alt={card.playerName} />
            <div className="body">
              <div className="title">{card.playerName || "Unknown player"}</div>
              <div className="subtitle">
                {[card.year, card.brand, card.setName].filter(Boolean).join(" ")}
              </div>
              <div className="price">
                {card.priceEstimate?.average != null
                  ? `$${card.priceEstimate.average.toFixed(2)}`
                  : "—"}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
