// Development-only. Loaded with a dynamic import behind `import.meta.env.DEV`,
// so production builds contain neither this component nor the mock generator.
import { lang } from '../i18n';
import { mockSessions } from '../engine/mock';
import { uuid } from '../lib/id';
import type { AppData, SessionRecord } from '../store/storage';

const text = {
  zh: { title: '开发期工具', inject: '注入 10 条模拟样本', clear: (n: number) => `清空模拟样本（${n}）`, injected: '已注入 10 条模拟样本。', cleared: (n: number) => `已清除 ${n} 条模拟样本。` },
  en: { title: 'Dev tools', inject: 'Inject 10 mock samples', clear: (n: number) => `Clear mock samples (${n})`, injected: 'Injected 10 mock samples.', cleared: (n: number) => `Cleared ${n} mock samples.` },
};

export default function DevTools({ data, onChange }: { data: AppData; onChange: (sessions: SessionRecord[], message: string) => void }) {
  const t = text[lang];
  const simulated = data.sessions.filter((s) => s.simulated).length;
  return (
    <section className="dev">
      <span className="label">{t.title}</span>
      <div className="import-row">
        <button
          className="ghost small-btn"
          onClick={() =>
            onChange([...data.sessions, ...mockSessions(10, Date.now(), data.categories, uuid)].sort((a, b) => a.startedAt - b.startedAt), t.injected)
          }
        >
          {t.inject}
        </button>
        <button className="ghost small-btn" disabled={!simulated} onClick={() => onChange(data.sessions.filter((s) => !s.simulated), t.cleared(simulated))}>
          {t.clear(simulated)}
        </button>
      </div>
    </section>
  );
}
