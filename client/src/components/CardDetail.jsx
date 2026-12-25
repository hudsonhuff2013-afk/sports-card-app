import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getCard, refreshPrice, deleteCard, photoUrl } from "../api.js";

export default function CardDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [card, setCard] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    getCard(id).then(setCard).catch((err) => setError(err.message));
  }, [id]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      setCard(await refreshPrice(id));
    } catch (err) {
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  }

  async function handleDelete() {
    if (!confirm("Remove this card from your collection?")) return;
    await deleteCard(id);
    navigate("/");
  }

  if (error) return <div className="banner warn">{error}</div>;
  if (!card) return <p className="spinner-text">Loading…</p>;

  const price = card.priceEstimate;

  return (
    <div className="detail-grid">
      <div>
        <img src={photoUrl(card.photoFilename)} alt={card.playerName} />
        {card.photoBackFilename && (
          <img
            src={photoUrl(card.photoBackFilename)}
            alt={`${card.playerName} back`}
            style={{ marginTop: 10 }}
          />
        )}
        <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
          <button className="btn secondary" disabled={refreshing} onClick={handleRefresh}>
            {refreshing ? "Refreshing…" : "Refresh Price"}
          </button>
          <button className="btn danger" onClick={handleDelete}>
            Delete
          </button>
        </div>
      </div>

      <div>
        <h2 style={{ marginBottom: 4 }}>{card.playerName || "Unknown player"}</h2>
        <p style={{ color: "var(--text-dim)", marginTop: 0 }}>
          {[card.year, card.brand, card.setName, card.cardNumber].filter(Boolean).join(" ")}
        </p>

        <div style={{ marginBottom: 16 }}>
          {card.isRookie && <span className="badge">Rookie</span>}
          {card.isAutograph && <span className="badge">Autograph</span>}
          {card.isRelic && <span className="badge">Relic/Patch</span>}
          {card.parallel && <span className="badge">{card.parallel}</span>}
          {card.isGraded && (
            <span className="badge">
              {card.gradingCompany} {card.grade}
            </span>
          )}
        </div>

        {card.notes && <p style={{ color: "var(--text-dim)", fontSize: 13 }}>{card.notes}</p>}

        <div className="card-panel" style={{ marginTop: 16 }}>
          {price?.error && <div className="banner warn">Price lookup failed: {price.error}</div>}

          {price && !price.error && (
            <>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div className="label" style={{ fontSize: 12, color: "var(--text-dim)", textTransform: "uppercase" }}>
                    Estimated Value
                  </div>
                  <div style={{ fontSize: 32, fontWeight: 700, color: "var(--good)" }}>
                    {price.average != null ? `$${price.average.toFixed(2)}` : "No data"}
                  </div>
                  {price.low != null && (
                    <div style={{ color: "var(--text-dim)", fontSize: 13 }}>
                      Range: ${price.low.toFixed(2)} – ${price.high.toFixed(2)}
                    </div>
                  )}
                </div>
                {price.verifyUrl && (
                  <a href={price.verifyUrl} target="_blank" rel="noreferrer" className="btn secondary" style={{ textDecoration: "none" }}>
                    Check real eBay sold listings ↗
                  </a>
                )}
              </div>

              {price.verifyUrl && (
                <div style={{ marginTop: 10 }}>
                  <label style={{ marginBottom: 4 }}>If the link above didn't open, copy this URL into your browser</label>
                  <input
                    readOnly
                    value={price.verifyUrl}
                    onFocus={(e) => e.target.select()}
                    style={{ fontSize: 12 }}
                  />
                </div>
              )}

              {price.disclaimer && <div className="banner" style={{ marginTop: 14 }}>{price.disclaimer}</div>}

              {price.comps?.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <h4 style={{ marginBottom: 6 }}>Comparable listings ({price.source})</h4>
                  {price.comps.map((comp, i) => (
                    <div className="comp-row" key={i}>
                      <span className="comp-title">
                        {comp.url ? (
                          <a href={comp.url} target="_blank" rel="noreferrer">
                            {comp.title}
                          </a>
                        ) : (
                          comp.title
                        )}
                        {comp.date ? ` · ${comp.date}` : ""}
                        {comp.printRun ? ` · sold as /${comp.printRun}` : ""}
                      </span>
                      <span className="comp-price">
                        {comp.estimatedPrice != null && comp.estimatedPrice !== comp.price ? (
                          <>
                            <span style={{ color: "var(--text-dim)", fontWeight: 400, textDecoration: "line-through", marginRight: 6 }}>
                              ${comp.price.toFixed(2)}
                            </span>
                            ${comp.estimatedPrice.toFixed(2)}
                          </>
                        ) : (
                          `$${comp.price.toFixed(2)}`
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
