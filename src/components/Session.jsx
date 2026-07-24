import { useEffect, useRef, useState } from 'preact/hooks';
import { fetchPromptDeck, addPrompt, updatePrompt } from '../lib/promptDeck.js';
import { listPieces, createPiece, savePiece } from '../lib/pieces.js';
import { pickPrompt, computeAnsweredNumbers, listCategories, sessionCommitMessage } from '../lib/session.js';
import { saveLocalDraft, clearLocalDraft } from '../lib/autosave.js';
import { getSettings } from '../lib/theme.js';
import { MilkdownEditor } from './MilkdownEditor.jsx';
import { SyntaxHelp } from './SyntaxHelp.jsx';

const DURATION_PRESETS = [20, 30, 45, 60];
const DEFAULT_DURATION = 20;
const LOCAL_AUTOSAVE_DEBOUNCE_MS = 2000;
// How long the end-of-timer modal waits with no response before treating it
// as if "Save draft" (the modal's default) had been picked — the plan's
// "the timer must never be a way to lose work" guarantee, made concrete.
const GRACE_PERIOD_MS = 60000;

function minutesToSeconds(minutes) {
  return Math.max(1, Math.round(minutes)) * 60;
}

function formatClock(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function Session({ onBack }) {
  const [deck, setDeck] = useState(null); // null = loading
  const [deckError, setDeckError] = useState('');
  const [answered, setAnswered] = useState(new Set());

  const [categoryFilter, setCategoryFilter] = useState('');
  const [duration, setDuration] = useState(DEFAULT_DURATION);
  const [customDuration, setCustomDuration] = useState('');
  const [prompt, setPrompt] = useState(null);

  // Add/edit-a-prompt form: null when hidden. Shared between the "none of
  // these, let's make a new prompt" quick-add and editing the currently
  // dealt prompt — both write through promptDeck.js's addPrompt/updatePrompt
  // and only differ in whether a prompt already exists to prefill from.
  const [promptForm, setPromptForm] = useState(null); // { mode: 'add' | 'edit', category, question, tagsText }
  const [savingPrompt, setSavingPrompt] = useState(false);
  const [promptFormError, setPromptFormError] = useState('');

  const [phase, setPhase] = useState('picking'); // 'picking' | 'writing' | 'ended'
  const [sessionPieces, setSessionPieces] = useState([]); // [{path, title, promptNumber, status}]

  const [piece, setPiece] = useState(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [bodyVersion, setBodyVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dealing, setDealing] = useState(false);

  const [secondsLeft, setSecondsLeft] = useState(0);
  const [showTimeoutModal, setShowTimeoutModal] = useState(false);
  const [endConfirm, setEndConfirm] = useState(false);

  const localSaveTimerRef = useRef(null);
  const graceTimerRef = useRef(null);
  // The grace-period timeout fires well after the render where it was
  // scheduled, so it reads through these refs rather than closing over
  // `body`/`handleModalSaveDraft` directly — otherwise it would autosave
  // whatever was typed at the moment the modal appeared, not what's there
  // by the time the grace period actually elapses.
  const bodyRef = useRef(body);
  bodyRef.current = body;
  const handleModalSaveDraftRef = useRef();
  const milkdownApiRef = useRef(null);

  // Same reasoning as Editor.jsx: markdownUpdated doesn't fire perfectly
  // synchronously with typing, so a commit right after the last keystroke
  // should pull the true current value rather than trust `body` state.
  function getCurrentBody() {
    return milkdownApiRef.current?.getMarkdown() ?? body;
  }

  useEffect(() => {
    fetchPromptDeck()
      .then(setDeck)
      .catch((err) => setDeckError(err.message || "Couldn't parse the prompt deck."));
    listPieces()
      .then((pieces) => setAnswered(computeAnsweredNumbers(pieces)))
      .catch(() => {
        // Non-critical: the session can run without a progress count.
      });
  }, []);

  useEffect(() => {
    if (deck && !prompt) setPrompt(pickPrompt(deck, { category: categoryFilter || undefined }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck]);

  // Countdown while writing.
  useEffect(() => {
    if (phase !== 'writing' || showTimeoutModal) return;
    if (secondsLeft <= 0) {
      setShowTimeoutModal(true);
      return;
    }
    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [phase, secondsLeft, showTimeoutModal]);

  // Grace period: if the modal is up and nothing happens, autosave-as-draft.
  useEffect(() => {
    if (!showTimeoutModal) {
      if (graceTimerRef.current) clearTimeout(graceTimerRef.current);
      return;
    }
    graceTimerRef.current = setTimeout(() => {
      if (bodyRef.current.trim()) handleModalSaveDraftRef.current();
    }, GRACE_PERIOD_MS);
    return () => clearTimeout(graceTimerRef.current);
  }, [showTimeoutModal]);

  // Continuous local autosave while writing — same safety net as the editor.
  useEffect(() => {
    if (phase !== 'writing' || !piece) return;
    if (localSaveTimerRef.current) clearTimeout(localSaveTimerRef.current);
    localSaveTimerRef.current = setTimeout(() => {
      saveLocalDraft(piece.path, { title }, body);
    }, LOCAL_AUTOSAVE_DEBOUNCE_MS);
    return () => clearTimeout(localSaveTimerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, body]);

  function recordSessionPiece(p) {
    setSessionPieces((prev) => {
      const others = prev.filter((x) => x.path !== p.path);
      return [...others, { path: p.path, title: p.data.title, promptNumber: p.data.prompt, status: p.data.status }];
    });
  }

  function dealNewPrompt(excludeNumber) {
    if (!deck) return null;
    const next = pickPrompt(deck, { category: categoryFilter || undefined, excludeNumber });
    setPrompt(next);
    return next;
  }

  function handleSkip() {
    dealNewPrompt(prompt?.number);
  }

  function textToTags(text) {
    return text.split(',').map((t) => t.trim()).filter(Boolean);
  }

  function openAddPromptForm() {
    setPromptFormError('');
    setPromptForm({ mode: 'add', category: categoryFilter || '', question: '', tagsText: '' });
  }

  function openEditPromptForm() {
    if (!prompt) return;
    setPromptFormError('');
    setPromptForm({ mode: 'edit', category: prompt.category, question: prompt.question, tagsText: prompt.tags.join(', ') });
  }

  // Save just writes the prompt to the deck and (for add) hands it back as
  // the current prompt on the picking screen — same as if it had been
  // dealt normally, so "Write this" afterward is the ordinary flow, not a
  // special case.
  async function handleSavePromptForm() {
    if (!promptForm) return;
    setSavingPrompt(true);
    setPromptFormError('');
    try {
      const fields = {
        category: promptForm.category,
        question: promptForm.question,
        tags: textToTags(promptForm.tagsText),
      };
      if (promptForm.mode === 'add') {
        const created = await addPrompt(fields);
        setDeck((d) => [...d, created]);
        setPrompt(created);
      } else {
        const updated = await updatePrompt(prompt.number, fields);
        setDeck((d) => d.map((p) => (p.number === updated.number ? updated : p)));
        setPrompt((p) => (p && p.number === updated.number ? updated : p));
      }
      setPromptForm(null);
    } catch (err) {
      setPromptFormError(err.message || 'Could not save the prompt.');
    } finally {
      setSavingPrompt(false);
    }
  }

  async function beginWriting(chosenPrompt) {
    const created = await createPiece(chosenPrompt.question, { promptNumber: chosenPrompt.number });
    setPiece(created);
    setTitle(created.data.title);
    setBody('');
    setBodyVersion((v) => v + 1);
    recordSessionPiece(created);
    setSecondsLeft(minutesToSeconds(duration));
    setPhase('writing');
  }

  async function handleWriteThis() {
    if (!prompt) return;
    setDealing(true);
    setError('');
    try {
      await beginWriting(prompt);
    } catch (err) {
      setError(err.message || 'Could not start writing.');
    } finally {
      setDealing(false);
    }
  }

  async function commitCurrentPiece({ status, commitMessage } = {}) {
    if (!piece) return null;
    const nextData = { ...piece.data, title, ...(status ? { status } : {}) };
    const message = commitMessage || sessionCommitMessage(title, piece.data.prompt);
    const updated = await savePiece(piece.path, piece.sha, nextData, getCurrentBody(), message);
    setPiece(updated);
    recordSessionPiece(updated);
    clearLocalDraft(updated.path);
    return updated;
  }

  async function handleSave() {
    if (!piece || saving) return;
    setSaving(true);
    setError('');
    try {
      await commitCurrentPiece();
    } catch (err) {
      setError(err.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmEndSession() {
    setSaving(true);
    setError('');
    try {
      if (piece) await commitCurrentPiece();
      setEndConfirm(false);
      setPhase('ended');
    } catch (err) {
      setError(err.message || 'Could not save before ending.');
    } finally {
      setSaving(false);
    }
  }

  async function handleModalSaveDraft() {
    setSaving(true);
    setError('');
    try {
      await commitCurrentPiece({ status: 'draft' });
      setShowTimeoutModal(false);
      setPiece(null);
      setPhase('picking');
      dealNewPrompt(prompt?.number);
    } catch (err) {
      setError(err.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  }
  handleModalSaveDraftRef.current = handleModalSaveDraft;

  async function handleModalPublish() {
    setSaving(true);
    setError('');
    try {
      await commitCurrentPiece({ status: 'published' });
      setShowTimeoutModal(false);
      setPiece(null);
      setPhase('picking');
      dealNewPrompt(prompt?.number);
    } catch (err) {
      setError(err.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  }

  function handleModalContinue() {
    setShowTimeoutModal(false);
    setSecondsLeft(minutesToSeconds(duration));
  }

  async function handleModalNewPrompt() {
    setSaving(true);
    setError('');
    try {
      await commitCurrentPiece({ status: 'draft' });
      setShowTimeoutModal(false);
      const next = dealNewPrompt(prompt?.number);
      if (next) {
        await beginWriting(next);
      } else {
        setPiece(null);
        setPhase('picking');
      }
    } catch (err) {
      setError(err.message || 'Could not deal a new prompt.');
    } finally {
      setSaving(false);
    }
  }

  function applyDurationChoice(minutes) {
    setDuration(minutes);
    setCustomDuration('');
  }

  function handleCustomDuration(e) {
    const value = e.currentTarget.value;
    setCustomDuration(value);
    const parsed = parseInt(value, 10);
    if (!Number.isNaN(parsed) && parsed > 0) setDuration(parsed);
  }

  if (deckError) {
    return (
      <div>
        <div class="error-banner">Couldn't load the prompt deck: {deckError}</div>
        <button class="secondary" onClick={onBack}>
          Back
        </button>
      </div>
    );
  }

  if (!deck) return <p class="muted">Loading prompt deck…</p>;

  if (phase === 'ended') {
    return (
      <div>
        <h1>Session ended</h1>
        <p class="muted">This session produced:</p>
        <ul class="piece-list">
          {sessionPieces.map((p) => (
            <li key={p.path}>
              <div class="piece-row">
                <span class="piece-title">
                  {p.title} {p.promptNumber != null && <span class="muted">(#{p.promptNumber})</span>}
                </span>
                <span class={`status-pill ${p.status}`}>{p.status}</span>
              </div>
            </li>
          ))}
          {sessionPieces.length === 0 && <li class="muted">Nothing saved this session.</li>}
        </ul>
        <div class="row">
          <button class="secondary" onClick={onBack}>
            Back to home
          </button>
        </div>
      </div>
    );
  }

  const categories = listCategories(deck);

  if (phase === 'picking') {
    return (
      <div>
        <div class="top-bar">
          <button class="secondary" onClick={onBack}>
            ← Back
          </button>
          <span class="muted">
            {answered.size}/{deck.length} answered
          </span>
        </div>

        {error && <div class="error-banner">{error}</div>}

        <label for="session-category">Session from</label>
        <select
          id="session-category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.currentTarget.value);
            setPrompt(pickPrompt(deck, { category: e.currentTarget.value || undefined }));
          }}
        >
          <option value="">Any category</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        {prompt ? (
          <div class="conflict-panel">
            <p class="muted">
              #{prompt.number} · {prompt.category}
            </p>
            <h2>{prompt.question}</h2>
            {prompt.tags.length > 0 && (
              <p class="subdued">{prompt.tags.join(', ')}</p>
            )}
            {prompt.seeAlso.length > 0 && (
              <div class="row">
                {prompt.seeAlso.map((n) => (
                  <button
                    key={n}
                    type="button"
                    class="secondary"
                    onClick={() => {
                      const target = deck.find((p) => p.number === n);
                      if (target) setPrompt(target);
                    }}
                    title={prompt.connections}
                  >
                    See also #{n}
                  </button>
                ))}
              </div>
            )}
            {prompt.connections && <p class="muted">{prompt.connections}</p>}
            <div class="row">
              <button type="button" class="secondary" onClick={openEditPromptForm}>
                Edit this prompt
              </button>
            </div>
          </div>
        ) : (
          <p class="muted">No prompts in that category.</p>
        )}

        {promptForm && (
          <div class="conflict-panel">
            <h2>{promptForm.mode === 'add' ? 'New prompt' : 'Edit prompt'}</h2>
            {promptFormError && <div class="error-banner">{promptFormError}</div>}

            <label for="prompt-form-category">Category</label>
            <input
              id="prompt-form-category"
              type="text"
              list="prompt-form-categories"
              value={promptForm.category}
              onInput={(e) => setPromptForm({ ...promptForm, category: e.currentTarget.value })}
            />
            <datalist id="prompt-form-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>

            <label for="prompt-form-question">Question</label>
            <textarea
              id="prompt-form-question"
              rows="3"
              value={promptForm.question}
              onInput={(e) => setPromptForm({ ...promptForm, question: e.currentTarget.value })}
            />

            <label for="prompt-form-tags">Tags (comma-separated)</label>
            <input
              id="prompt-form-tags"
              type="text"
              value={promptForm.tagsText}
              onInput={(e) => setPromptForm({ ...promptForm, tagsText: e.currentTarget.value })}
            />

            <div class="row">
              <button
                type="button"
                onClick={handleSavePromptForm}
                disabled={savingPrompt || !promptForm.question.trim()}
              >
                {savingPrompt ? 'Saving…' : 'Save'}
              </button>
              <button type="button" class="secondary" onClick={() => setPromptForm(null)} disabled={savingPrompt}>
                Cancel
              </button>
            </div>
          </div>
        )}

        <label>Duration</label>
        <div class="row">
          {DURATION_PRESETS.map((m) => (
            <button
              key={m}
              type="button"
              class={m === duration && !customDuration ? '' : 'secondary'}
              onClick={() => applyDurationChoice(m)}
            >
              {m}m
            </button>
          ))}
          <input
            type="number"
            min="1"
            placeholder="Custom"
            value={customDuration}
            onInput={handleCustomDuration}
            style="width: 5rem;"
          />
        </div>

        <div class="row">
          <button onClick={handleWriteThis} disabled={!prompt || dealing}>
            {dealing ? 'Starting…' : 'Write this'}
          </button>
          <button class="secondary" onClick={handleSkip} disabled={!prompt}>
            Next
          </button>
          <button type="button" class="secondary" onClick={openAddPromptForm}>
            None of these — new prompt
          </button>
        </div>

        {sessionPieces.length > 0 && (
          <>
            <p class="muted">So far this session:</p>
            <ul class="piece-list">
              {sessionPieces.map((p) => (
                <li key={p.path}>
                  <div class="piece-row">
                    <span class="piece-title">{p.title}</span>
                    <span class={`status-pill ${p.status}`}>{p.status}</span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        <div class="row">
          <button class="danger" onClick={() => setPhase('ended')} disabled={sessionPieces.length === 0}>
            End session
          </button>
        </div>
      </div>
    );
  }

  // phase === 'writing'
  return (
    <div>
      <div class="top-bar">
        <span class="muted">
          #{piece?.data.prompt} · {formatClock(Math.max(0, secondsLeft))}
        </span>
        <div class="row" style="margin: 0;">
          <SyntaxHelp />
          {saving && <span class="muted">Saving…</span>}
        </div>
      </div>

      {error && <div class="error-banner">{error}</div>}

      {showTimeoutModal && (
        <div class="conflict-panel">
          <h2>Time's up</h2>
          <p class="subdued">
            Pick what to do with this draft. Doing nothing saves it as a draft automatically after
            about a minute — the timer never costs you the words.
          </p>
          <div class="row">
            <button onClick={handleModalSaveDraft} disabled={saving}>
              Save draft
            </button>
            <button class="secondary" onClick={handleModalPublish} disabled={saving}>
              Publish
            </button>
            <button class="secondary" onClick={handleModalContinue} disabled={saving}>
              Continue
            </button>
            <button class="secondary" onClick={handleModalNewPrompt} disabled={saving}>
              New prompt
            </button>
          </div>
        </div>
      )}

      {endConfirm && (
        <div class="conflict-panel">
          <h2>Save and end session?</h2>
          <p class="subdued">This saves the current draft, then shows what the session produced.</p>
          <div class="row">
            <button onClick={handleConfirmEndSession} disabled={saving}>
              Save &amp; end
            </button>
            <button class="secondary" onClick={() => setEndConfirm(false)}>
              Keep writing
            </button>
          </div>
        </div>
      )}

      <label for="session-title" class="visually-hidden">
        Title
      </label>
      <input
        id="session-title"
        class="title-field"
        type="text"
        placeholder="Title"
        value={title}
        onInput={(e) => setTitle(e.currentTarget.value)}
      />

      <hr class="piece-divider" />

      <label for="session-body" class="visually-hidden">
        Body
      </label>
      <MilkdownEditor
        key={`${piece?.path}:${bodyVersion}`}
        defaultValue={body}
        spellcheck={getSettings().spellcheck}
        onChange={setBody}
        onReady={(api) => {
          milkdownApiRef.current = api;
        }}
      />

      <div class="row">
        <button onClick={handleSave} disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button class="secondary" onClick={() => setEndConfirm(true)} disabled={saving}>
          Save &amp; end session
        </button>
      </div>
    </div>
  );
}
