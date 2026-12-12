import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import { categoryName, copy } from '../i18n';
import { ESTIMATE_OPTIONS, PROBE_MINUTES } from '../engine/session';
import { todaysSamples } from '../engine/stats';
import { MAX_CATEGORY_LABEL, type Category, type CategoryDef, type Lang, type LastOngoing, type SessionRecord, type Todo } from '../store/storage';
import type { StartInput } from '../App';
import { ReceiptSheet } from './ReceiptSheet';

const FEEDBACK_URL = import.meta.env.VITE_FEEDBACK_URL?.trim() || 'mailto:xuan.zhao@connect.hku.hk?subject=Probe%20Feedback';

export function StartScreen(props: {
  sessions: SessionRecord[];
  todos: Todo[];
  categories: CategoryDef[];
  selected: Category;
  lastOngoing?: LastOngoing;
  onSelectCategory: (id: Category) => void;
  onAddCategory: (label: string) => boolean;
  onRemoveCategory: (id: Category) => void;
  onStart: (input: StartInput) => void;
  onGrab: (category: Category) => boolean;
  onStartTodo: (todoId: string, category: Category) => void;
  onRetry: () => void;
  onAddTodo: (text: string) => void;
  onImportTodos: (text: string) => number;
  onRemoveTodo: (id: string) => void;
  onClearTodos: () => void;
  onOpenCalibration: () => void;
  onToast: (msg: string) => void;
  lang: Lang;
  onLang: (l: Lang) => void;
  analyticsOn: boolean;
}) {
  const { todos, categories, selected } = props;
  const [poolOpen, setPoolOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const today = todaysSamples(props.sessions, Date.now()).length;

  return (
    <section className="screen start">
      <header className="masthead">
        <span className="wordmark">{copy.brand}</span>
        <span className="wordmark-sub">{copy.brandSub}</span>
        <button className="link link-quiet masthead-link" onClick={props.onOpenCalibration}>
          {copy.calibrationLink}
        </button>
        <span className="lang" role="group" aria-label={copy.langAria}>
          <button className={props.lang === 'en' ? 'lang-on' : ''} aria-pressed={props.lang === 'en'} onClick={() => props.onLang('en')}>
            EN
          </button>
          <span aria-hidden>/</span>
          <button className={props.lang === 'zh' ? 'lang-on' : ''} aria-pressed={props.lang === 'zh'} onClick={() => props.onLang('zh')}>
            中文
          </button>
        </span>
      </header>
      <p className="slogan">{copy.slogan}</p>

      <div className="cluster">
        <CategoryChips
          categories={categories}
          selected={selected}
          onSelect={props.onSelectCategory}
          onAdd={props.onAddCategory}
          onRemove={props.onRemoveCategory}
        />

        <button className="primary" onClick={() => props.onStart({ mode: 'probe_5m', category: selected, plannedMinutes: PROBE_MINUTES })}>
          <span className="primary-title">{copy.probeCta}</span>
          <span className="primary-hint">{copy.probeHint}</span>
        </button>

        <div className="estimate">
          <span className="label">{copy.estimateLabel}</span>
          <div className="estimate-row">
            {ESTIMATE_OPTIONS.map((m) => (
              <button key={m} className="ghost" onClick={() => props.onStart({ mode: 'estimate', category: selected, plannedMinutes: m })}>
                {m}m
              </button>
            ))}
          </div>
        </div>

        {props.lastOngoing ? (
          <button className="continue-bar" onClick={props.onRetry}>
            {copy.continueBar(categoryName(props.lastOngoing.category, props.lastOngoing.categoryLabel), props.lastOngoing.taskName)}
          </button>
        ) : null}

        <footer className="start-foot">
          <button
            className="foot-btn"
            onClick={() => {
              if (!props.onGrab(selected)) setPoolOpen(true);
            }}
          >
            {copy.grabCta}
          </button>
          <button className="foot-btn foot-quiet" onClick={() => setPoolOpen((v) => !v)} aria-expanded={poolOpen}>
            {copy.poolToggle(todos.length)} {poolOpen ? '▴' : '▾'}
          </button>
        </footer>

        {poolOpen ? (
          <TodoPool
            todos={todos}
            onPick={(id) => props.onStartTodo(id, selected)}
            onAdd={props.onAddTodo}
            onImport={props.onImportTodos}
            onRemove={props.onRemoveTodo}
            onClear={props.onClearTodos}
            onToast={props.onToast}
          />
        ) : null}

        <button className="count" onClick={() => setReceiptOpen(true)} disabled={!props.sessions.length}>
          {copy.recorded(props.sessions.length, today)}
        </button>
        <p className="privacy">
          {props.analyticsOn ? copy.privacyAnalytics : copy.privacyLocal}
          <span aria-hidden> · </span>
          <a href={FEEDBACK_URL} {...(FEEDBACK_URL.startsWith('mailto:') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>
            {copy.feedback}
          </a>
        </p>
      </div>

      {receiptOpen ? (
        <ReceiptSheet
          sessions={props.sessions}
          onClose={() => setReceiptOpen(false)}
          onOpenCalibration={() => {
            setReceiptOpen(false);
            props.onOpenCalibration();
          }}
        />
      ) : null}
    </section>
  );
}

function CategoryChips({
  categories,
  selected,
  onSelect,
  onAdd,
  onRemove,
}: {
  categories: CategoryDef[];
  selected: Category;
  onSelect: (id: Category) => void;
  onAdd: (label: string) => boolean;
  onRemove: (id: Category) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');

  function submit(e: FormEvent) {
    e.preventDefault();
    if (onAdd(draft)) {
      setDraft('');
      setAdding(false);
    }
  }

  return (
    <div className="chips-block">
      <div className="chips-head">
        <span className="label">{copy.categoryLabel}</span>
        <button className="link link-quiet" onClick={() => setEditing((v) => !v)}>
          {editing ? copy.categoryEditDone : copy.categoryEdit}
        </button>
      </div>
      <div className="chips" role="radiogroup">
        {categories.map((c) => (
          <span key={c.id} className="chip-wrap">
            <button
              role="radio"
              aria-checked={selected === c.id}
              className={selected === c.id ? 'chip chip-on' : 'chip'}
              onClick={() => onSelect(c.id)}
            >
              {categoryName(c.id, c.label)}
            </button>
            {editing ? (
              <button className="chip-x" aria-label={copy.categoryRemove(categoryName(c.id, c.label))} onClick={() => onRemove(c.id)}>
                ×
              </button>
            ) : null}
          </span>
        ))}
        {adding ? (
          <form className="chip-form" onSubmit={submit}>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => {
                if (!draft.trim()) setAdding(false);
              }}
              placeholder={copy.categoryPlaceholder}
              maxLength={MAX_CATEGORY_LABEL}
              enterKeyHint="done"
              autoFocus
            />
          </form>
        ) : (
          <button className="chip chip-add" aria-label={copy.categoryAddAria} onClick={() => setAdding(true)}>
            +
          </button>
        )}
      </div>
    </div>
  );
}

function TodoPool({
  todos,
  onPick,
  onAdd,
  onImport,
  onRemove,
  onClear,
  onToast,
}: {
  todos: Todo[];
  onPick: (id: string) => void;
  onAdd: (text: string) => void;
  onImport: (text: string) => number;
  onRemove: (id: string) => void;
  onClear: () => void;
  onToast: (msg: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [bulk, setBulk] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  function submitTodo(e: FormEvent) {
    e.preventDefault();
    onAdd(draft);
    setDraft('');
  }

  async function fromClipboard() {
    try {
      if (!navigator.clipboard?.readText) throw new Error('unsupported');
      const text = await navigator.clipboard.readText();
      if (!text.trim()) throw new Error('empty');
      onImport(text);
    } catch {
      // Not https, permission denied, or unsupported: fall back to manual paste.
      setImportOpen(true);
      onToast(copy.toastClipboardFail);
    }
  }

  function fromFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-importing the same file
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onImport(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => onToast(copy.toastFileFail);
    reader.readAsText(file);
  }

  return (
    <div className="pool">
      <form className="pool-form" onSubmit={submitTodo}>
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={copy.poolPlaceholder} maxLength={40} />
        <button type="submit" className="ghost" disabled={!draft.trim()}>
          {copy.poolAdd}
        </button>
      </form>

      {todos.length ? (
        <>
          <p className="muted small">{copy.poolHint}</p>
          <ul className="pool-list">
            {todos.map((t) => (
              <li key={t.id}>
                <button className="pool-item" onClick={() => onPick(t.id)}>
                  <span className="pool-text">{t.text}</span>
                  <span className="pool-go" aria-hidden>
                    ▸ 5m
                  </span>
                </button>
                <button className="x" aria-label={copy.poolRemove(t.text)} onClick={() => onRemove(t.id)}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="muted small">{copy.poolEmpty}</p>
      )}

      <div className="pool-tools">
        <button className="link link-quiet" onClick={() => setImportOpen((v) => !v)} aria-expanded={importOpen}>
          {copy.importToggle} {importOpen ? '▴' : '▾'}
        </button>
        {todos.length ? (
          <button
            className="link link-quiet"
            onClick={() => {
              if (window.confirm(copy.poolClearConfirm(todos.length))) onClear();
            }}
          >
            {copy.poolClear}
          </button>
        ) : null}
      </div>

      {importOpen ? (
        <div className="import">
          <div className="import-row">
            <button className="ghost small-btn" onClick={fromClipboard}>
              {copy.importPaste}
            </button>
            <button className="ghost small-btn" onClick={() => fileRef.current?.click()}>
              {copy.importFile}
            </button>
            <input ref={fileRef} type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" hidden onChange={fromFile} />
          </div>
          <textarea value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={copy.importPlaceholder} rows={4} />
          <button
            className="ghost small-btn"
            disabled={!bulk.trim()}
            onClick={() => {
              onImport(bulk);
              setBulk('');
            }}
          >
            {copy.importSubmit}
          </button>
        </div>
      ) : null}
    </div>
  );
}
