import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { identifyCard, createCard } from "../api.js";

const BLANK_FORM = {
  sport: "",
  playerName: "",
  year: "",
  brand: "",
  setName: "",
  cardNumber: "",
  parallel: "",
  isRookie: false,
  isAutograph: false,
  isRelic: false,
  isGraded: false,
  gradingCompany: "",
  grade: "",
  notes: "",
};

export default function UploadCard() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [previewUrl, setPreviewUrl] = useState(null);
  const [photoFilename, setPhotoFilename] = useState(null);
  const [form, setForm] = useState(BLANK_FORM);
  const [identifying, setIdentifying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [identifyNote, setIdentifyNote] = useState(null);

  async function handleFile(file) {
    if (!file) return;
    setError(null);
    setIdentifyNote(null);
    setPreviewUrl(URL.createObjectURL(file));
    setForm(BLANK_FORM);
    setPhotoFilename(null);
    setIdentifying(true);
    try {
      const result = await identifyCard(file);
      setPhotoFilename(result.photoFilename);
      if (result.identifyError) {
        setIdentifyNote(`${result.identifyError} You can still fill in the details manually below.`);
      } else {
        setForm({ ...BLANK_FORM, ...result.identified });
        if (result.identified.confidence === "low" || result.identified.notes) {
          setIdentifyNote(result.identified.notes || "Confidence was low — please double-check these fields.");
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIdentifying(false);
    }
  }

  function updateField(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const card = await createCard({ photoFilename, ...form });
      navigate(`/cards/${card.id}`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <div>
      <h2>Add a card</h2>

      {!previewUrl && (
        <div
          className="dropzone"
          onClick={() => fileInputRef.current.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFile(e.dataTransfer.files[0]);
          }}
        >
          <p>Click to choose a photo of your card (or drag it here).</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: "none" }}
            onChange={(e) => handleFile(e.target.files[0])}
          />
        </div>
      )}

      {previewUrl && (
        <div className="card-panel">
          <img src={previewUrl} alt="Card preview" className="preview-img" />

          {identifying && <p className="spinner-text">Identifying card with Claude vision…</p>}
          {error && <div className="banner warn">{error}</div>}
          {!identifying && identifyNote && <div className="banner warn">{identifyNote}</div>}

          {!identifying && (
            <>
              <div className="grid-2">
                <div className="field">
                  <label>Sport</label>
                  <input value={form.sport} onChange={(e) => updateField("sport", e.target.value)} />
                </div>
                <div className="field">
                  <label>Player</label>
                  <input value={form.playerName} onChange={(e) => updateField("playerName", e.target.value)} />
                </div>
                <div className="field">
                  <label>Year</label>
                  <input value={form.year} onChange={(e) => updateField("year", e.target.value)} />
                </div>
                <div className="field">
                  <label>Brand</label>
                  <input value={form.brand} onChange={(e) => updateField("brand", e.target.value)} />
                </div>
                <div className="field">
                  <label>Set</label>
                  <input value={form.setName} onChange={(e) => updateField("setName", e.target.value)} />
                </div>
                <div className="field">
                  <label>Card #</label>
                  <input value={form.cardNumber} onChange={(e) => updateField("cardNumber", e.target.value)} />
                </div>
                <div className="field">
                  <label>Parallel / Variant</label>
                  <input value={form.parallel} onChange={(e) => updateField("parallel", e.target.value)} />
                </div>
              </div>

              <div className="checkbox-row">
                <label>
                  <input
                    type="checkbox"
                    checked={form.isRookie}
                    onChange={(e) => updateField("isRookie", e.target.checked)}
                  />
                  Rookie
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={form.isAutograph}
                    onChange={(e) => updateField("isAutograph", e.target.checked)}
                  />
                  Autograph
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={form.isRelic}
                    onChange={(e) => updateField("isRelic", e.target.checked)}
                  />
                  Relic / Patch
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={form.isGraded}
                    onChange={(e) => updateField("isGraded", e.target.checked)}
                  />
                  Graded
                </label>
              </div>

              {form.isGraded && (
                <div className="grid-2">
                  <div className="field">
                    <label>Grading Company</label>
                    <input
                      value={form.gradingCompany}
                      onChange={(e) => updateField("gradingCompany", e.target.value)}
                      placeholder="PSA, BGS, SGC..."
                    />
                  </div>
                  <div className="field">
                    <label>Grade</label>
                    <input value={form.grade} onChange={(e) => updateField("grade", e.target.value)} placeholder="10" />
                  </div>
                </div>
              )}

              <div className="field">
                <label>Notes</label>
                <textarea rows={2} value={form.notes} onChange={(e) => updateField("notes", e.target.value)} />
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                <button className="btn" disabled={saving} onClick={handleSave}>
                  {saving ? "Saving…" : "Add to Collection & Get Price"}
                </button>
                <button
                  className="btn secondary"
                  onClick={() => {
                    setPreviewUrl(null);
                    setPhotoFilename(null);
                    setForm(BLANK_FORM);
                    setError(null);
                    setIdentifyNote(null);
                  }}
                >
                  Start Over
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
