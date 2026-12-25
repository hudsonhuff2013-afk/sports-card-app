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
  const frontInputRef = useRef(null);
  const backInputRef = useRef(null);

  const [frontFile, setFrontFile] = useState(null);
  const [frontPreviewUrl, setFrontPreviewUrl] = useState(null);
  const [backFile, setBackFile] = useState(null);
  const [backPreviewUrl, setBackPreviewUrl] = useState(null);

  const [photoFilename, setPhotoFilename] = useState(null);
  const [photoBackFilename, setPhotoBackFilename] = useState(null);
  const [form, setForm] = useState(BLANK_FORM);
  const [identified, setIdentified] = useState(false);
  const [identifying, setIdentifying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [identifyNote, setIdentifyNote] = useState(null);

  function handleFront(file) {
    if (!file) return;
    setError(null);
    setFrontFile(file);
    setFrontPreviewUrl(URL.createObjectURL(file));
  }

  function handleBack(file) {
    if (!file) return;
    setError(null);
    setBackFile(file);
    setBackPreviewUrl(URL.createObjectURL(file));
  }

  async function handleIdentify() {
    setError(null);
    setIdentifyNote(null);
    setIdentifying(true);
    try {
      const result = await identifyCard(frontFile, backFile);
      setPhotoFilename(result.photoFilename);
      setPhotoBackFilename(result.photoBackFilename ?? null);
      setIdentified(true);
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

  function startOver() {
    setFrontFile(null);
    setFrontPreviewUrl(null);
    setBackFile(null);
    setBackPreviewUrl(null);
    setPhotoFilename(null);
    setPhotoBackFilename(null);
    setForm(BLANK_FORM);
    setIdentified(false);
    setError(null);
    setIdentifyNote(null);
  }

  function updateField(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const card = await createCard({ photoFilename, photoBackFilename, ...form });
      navigate(`/cards/${card.id}`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <div>
      <h2>Add a card</h2>

      {!identified && (
        <div className="card-panel">
          <div className="grid-2">
            <div>
              <p className="spinner-text">Front of card</p>
              {frontPreviewUrl ? (
                <img
                  src={frontPreviewUrl}
                  alt="Front preview"
                  className="preview-img"
                  onClick={() => frontInputRef.current.click()}
                />
              ) : (
                <div
                  className="dropzone"
                  onClick={() => frontInputRef.current.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFront(e.dataTransfer.files[0]);
                  }}
                >
                  <p>Click to choose a photo of the front (or drag it here).</p>
                </div>
              )}
              <input
                ref={frontInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                style={{ display: "none" }}
                onChange={(e) => handleFront(e.target.files[0])}
              />
            </div>

            <div>
              <p className="spinner-text">Back of card (optional, helps with card # and set)</p>
              {backPreviewUrl ? (
                <img
                  src={backPreviewUrl}
                  alt="Back preview"
                  className="preview-img"
                  onClick={() => backInputRef.current.click()}
                />
              ) : (
                <div
                  className="dropzone"
                  onClick={() => backInputRef.current.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleBack(e.dataTransfer.files[0]);
                  }}
                >
                  <p>Click to add a photo of the back (or drag it here).</p>
                </div>
              )}
              <input
                ref={backInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                style={{ display: "none" }}
                onChange={(e) => handleBack(e.target.files[0])}
              />
            </div>
          </div>

          {error && <div className="banner warn">{error}</div>}

          {frontFile && (
            <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
              <button className="btn" disabled={identifying} onClick={handleIdentify}>
                {identifying ? "Identifying…" : "Identify Card"}
              </button>
              <button className="btn secondary" onClick={startOver}>
                Start Over
              </button>
            </div>
          )}
        </div>
      )}

      {identified && (
        <div className="card-panel">
          <div className="grid-2">
            <img src={frontPreviewUrl} alt="Front preview" className="preview-img" />
            {backPreviewUrl && <img src={backPreviewUrl} alt="Back preview" className="preview-img" />}
          </div>

          {error && <div className="banner warn">{error}</div>}
          {identifyNote && <div className="banner warn">{identifyNote}</div>}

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
            <button className="btn secondary" onClick={startOver}>
              Start Over
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
