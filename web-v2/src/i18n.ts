// All user-facing text, Simplified Chinese + English.
// `en` is typed as `Dict` (the shape of `zh`), so a missing or extra key is a
// compile error; i18n.test.ts also checks the key sets at runtime.
import { isBuiltinCategory, type Lang } from './store/storage';

const pad2 = (n: number) => String(n).padStart(2, '0');

const zh = {
  htmlLang: 'zh-CN',
  brand: 'Probe',
  brandSub: '试探表',
  slogan: '试探自我的边界。',
  feedback: '反馈',
  calibrationLink: '校准',
  langAria: '切换语言',
  privacyLocal: '数据仅存本机 · 无需登录',
  privacyAnalytics: '数据仅存本机 · 无需登录 · 仅匿名统计使用次数',

  categories: { deep: '深度', study: '学习', admin: '杂事', rest: '休息' },
  categoryLabel: '做哪类',
  categoryEdit: '编辑',
  categoryEditDone: '完成',
  categoryAddAria: '添加分类',
  categoryPlaceholder: '新标签',
  categoryRemove: (l: string) => `删除分类 ${l}`,
  toastCategoryFull: '分类最多 8 个。',
  toastCategoryDup: '已经有这个分类了。',
  toastCategoryLast: '至少留一个分类。',

  probeCta: '先试探 5 分钟',
  probeHint: '到点随时可撤，不算出局',
  estimateLabel: '按预估开跑',
  grabCta: '选不出来，帮我抓一个',
  poolToggle: (n: number) => `待办池 · ${n}`,
  poolPlaceholder: '丢一件事进来',
  poolAdd: '加入',
  poolEmpty: '池子是空的。丢几件事进来，点一条就能直接开跑。',
  poolHint: '点一条 = 拿它试探 5 分钟',
  poolRemove: (t: string) => `移除 ${t}`,
  poolClear: '清空池子',
  poolClearConfirm: (n: number) => `清空待办池里的 ${n} 件事？`,
  importToggle: '批量导入',
  importPaste: '从剪贴板导入',
  importFile: '导入 .txt / .md',
  importPlaceholder: '每行一件事。- [ ] / * / 1. / • 等前缀会自动去掉，空行和重复会跳过。',
  importSubmit: '导入这些',
  toastImported: (n: number, skipped: number) => (n ? `导入 ${n} 件${skipped ? `，跳过 ${skipped} 行` : ''}。` : '没有可导入的新内容。'),
  toastClipboardFail: '读不到剪贴板，请手动粘贴到下面的框里。',
  toastFileFail: '这个文件读不了。',
  toastPoolFull: '待办池满了（200 件）。',

  continueBar: (label: string, task?: string) => `继续刚才（${task ? `${label} · ${task}` : label}）· 再试 5 分钟`,
  recorded: (n: number, today: number) => (n ? `已记录 ${n} 次 · 今日 ${today}` : '还没有记录'),

  modeLabel: { probe_5m: '试探', estimate: '预估', random_pick: '随机抓取' },
  untitled: '未命名',
  timeUp: '到点了',
  extendCta: '顺手，再续 10 分钟',
  finishCta: '够了，收工',
  stopEarly: '收工',
  stopProbe: '到此为止',
  extendedNote: (m: number) => `已续 ${m} 分钟`,

  anomalyTitle: '这次的时长有点可疑',
  anomalyLong: (dur: string) => `计时跑了 ${dur}，超过 3 小时。`,
  anomalyAway: '页面离开了 2 小时以上，可能忘了停。',
  anomalyKeep: (dur: string) => `按原时长记（${dur}）`,
  anomalyEdit: '改个大概分钟',
  anomalyEditUnit: '分钟',
  anomalyEditSave: '记下',
  anomalyDiscard: '丢弃本次',

  calibrateTitle: '这一轮怎么样？',
  statusDone: '✅ 干完了',
  statusOngoing: '🔄 还在做',
  statusRetreat: '🫠 卡住了，先撤',
  skip: '跳过',
  statusShort: { done: '干完了', ongoing: '还在做', retreat: '先撤', skipped: '未标' },

  cardProbe: (planned: number, actual: string) => `${planned} 分钟试探 → 实际 ${actual}`,
  cardEstimate: (planned: number, actual: string) => `预估 ${planned} 分 · 实际 ${actual}`,
  cardExtended: (m: number) => `续了 ${m} 分`,
  cardEdited: '时长已手动校正',
  cardLine: {
    done: '一件事落地了。',
    ongoing: '进度已存档，随时接着来。',
    retreat: '已记录一次高阻力样本，体面撤退。',
    skipped: '已记录。',
  },
  reasonPrompt: '卡在哪？（可跳过）',
  reasons: { too_big: '太大没拆开', missing_info: '缺资料', no_energy: '单纯没电' },
  retryCta: '继续刚才 · 再试 5 分钟',
  backHome: '回到首页',

  receiptTitle: '实验小票',
  receiptToday: '今日',
  receiptAll: '全部',
  receiptEmpty: '今天还没有有效记录。',
  receiptAllEmpty: '还没有有效记录。',
  receiptTotal: (n: number, dur: string) => `${n} 次 · 共 ${dur}`,
  receiptToCalibration: '个人校准 →',
  close: '关闭',

  calTitle: '个人时间校准',
  back: '← 返回',
  calLocked: (missing: number) => `再记录 ${missing} 次有效样本（≥1 分钟，休息不算），这里就会点亮。`,
  calLockedSub: '只看你自己的数据，不和任何人比。',
  calLockedTeaser: '攒够 5 条后自动解锁：你的真实时间倍率、黄金破冰时段与高频损耗点。可点浏览器「添加到主屏幕」像 App 一样随手用。',
  calCategories: '各分类 · 真实耗时',
  calMedian: '中位',
  calRange: (a: string, b: string) => `P25–P75 ${a}–${b}`,
  calEstimate: (planned: string, actual: string, ratio: string) => `预估 ${planned} → 真实 ${actual}（×${ratio}）`,
  calSamples: (n: number) => `${n} 次`,
  calSlots: '时段 · 5 分钟试探',
  calSlotRow: (probes: number) => `试探 ${probes} 次`,
  calContinue: '延续',
  calStuck: '卡住',
  calSlotNote: '延续 = 响铃后还在做；卡住 = 没撑过试探就撤。两者互斥。',
  calGolden: (slot: string) => `黄金破冰时段：${slot}`,
  calGoldenNone: '黄金破冰时段：样本还不够（每段至少 2 次试探）',
  calReasons: '卡住原因',
  calReasonsNone: '还没有标记过卡住原因。',
  calReasonsUnspecified: (n: number) => `另有 ${n} 次未标原因`,
  calTopReason: (r: string) => `高频：${r}`,
  calFootnote: '统一用中位数与 P25–P75 区间，不用平均值；不到 1 分钟的误触与休息不计入。',
  calRest: (dur: string) => `累计合法回血 ${dur}`,
  slots: { morning: '上午', afternoon: '下午', evening: '晚上' },

  exportJson: '导出 JSON',
  importJson: '导入 JSON',
  toastExported: '已导出备份文件。',
  toastBackupMerged: (added: number, dup: number) => `合并了 ${added} 条记录${dup ? `，${dup} 条已存在` : ''}。`,
  backupErrors: {
    invalid_json: '文件不是有效的 JSON，没有改动任何数据。',
    not_probe: '这不是 Probe 的备份文件，没有改动任何数据。',
    empty: '文件里没有可用的记录。',
  },

  toastMisclick: '不到 1 分钟，按误触处理，没有记录。',
  toastSkipped: '已记录。',
  toastDiscarded: '本次已丢弃。',
  toastPoolEmpty: '待办池是空的，先加几件事。',
  toastGrabbed: (t: string) => `抓到了：${t}`,

  titleRunning: (clock: string) => `${clock} · Probe`,
  titleTimeUp: '到点 · Probe',
  titleIdle: 'Probe · 试探表',

  fmtDuration: (seconds: number) => {
    const m = Math.round(seconds / 60);
    if (m < 60) return `${m} 分钟`;
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? `${h} 小时 ${r} 分` : `${h} 小时`;
  },
  fmtMinutes: (min: number) => {
    if (!Number.isFinite(min)) return '–';
    const m = Math.round(min);
    if (m < 60) return `${m} 分`;
    const r = m % 60;
    return r ? `${Math.floor(m / 60)}h${pad2(r)}` : `${Math.floor(m / 60)}h`;
  },
  fmtDate: (ts: number) => {
    const d = new Date(ts);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} 周${'日一二三四五六'[d.getDay()]}`;
  },
};

export type Dict = typeof zh;

const en: Dict = {
  htmlLang: 'en',
  brand: 'Probe',
  brandSub: 'test the water',
  slogan: 'Test your focus boundaries.',
  feedback: 'Feedback',
  calibrationLink: 'Calibrate',
  langAria: 'Switch language',
  privacyLocal: 'Data stays on this device · No sign-up',
  privacyAnalytics: 'Data stays on this device · No sign-up · Anonymous usage counts only',

  categories: { deep: 'Deep', study: 'Study', admin: 'Admin', rest: 'Rest' },
  categoryLabel: 'Kind of work',
  categoryEdit: 'Edit',
  categoryEditDone: 'Done',
  categoryAddAria: 'Add a tag',
  categoryPlaceholder: 'New tag',
  categoryRemove: (l: string) => `Remove tag ${l}`,
  toastCategoryFull: 'Up to 8 tags.',
  toastCategoryDup: 'That tag already exists.',
  toastCategoryLast: 'Keep at least one tag.',

  probeCta: 'Try 5 minutes',
  probeHint: 'Stop any time. It still counts.',
  estimateLabel: 'Run to an estimate',
  grabCta: "Can't choose? Pick one for me",
  poolToggle: (n: number) => `To-do pool · ${n}`,
  poolPlaceholder: 'Drop a task in',
  poolAdd: 'Add',
  poolEmpty: 'The pool is empty. Add a few tasks, then tap one to start.',
  poolHint: 'Tap a task = try it for 5 minutes',
  poolRemove: (t: string) => `Remove ${t}`,
  poolClear: 'Clear pool',
  poolClearConfirm: (n: number) => `Clear all ${n} tasks from the pool?`,
  importToggle: 'Bulk import',
  importPaste: 'From clipboard',
  importFile: 'Import .txt / .md',
  importPlaceholder: 'One task per line. Prefixes like - [ ] / * / 1. / • are removed; blank lines and duplicates are skipped.',
  importSubmit: 'Import these',
  toastImported: (n: number, skipped: number) => (n ? `Imported ${n}${skipped ? `, skipped ${skipped} lines` : ''}.` : 'Nothing new to import.'),
  toastClipboardFail: "Can't read the clipboard. Paste into the box below instead.",
  toastFileFail: "Couldn't read that file.",
  toastPoolFull: 'The pool is full (200 tasks).',

  continueBar: (label: string, task?: string) => `Continue (${task ? `${label} · ${task}` : label}) · 5 more minutes`,
  recorded: (n: number, today: number) => (n ? `${n} logged · ${today} today` : 'Nothing logged yet'),

  modeLabel: { probe_5m: 'Probe', estimate: 'Estimate', random_pick: 'Random pick' },
  untitled: 'Untitled',
  timeUp: 'Time',
  extendCta: 'On a roll: 10 more minutes',
  finishCta: "That's enough",
  stopEarly: 'Finish',
  stopProbe: 'Stop here',
  extendedNote: (m: number) => `+${m} min`,

  anomalyTitle: 'This duration looks off',
  anomalyLong: (dur: string) => `The timer ran ${dur}, over 3 hours.`,
  anomalyAway: 'The page was away for over 2 hours. Maybe it was left running.',
  anomalyKeep: (dur: string) => `Keep it (${dur})`,
  anomalyEdit: 'Enter rough minutes',
  anomalyEditUnit: 'min',
  anomalyEditSave: 'Save',
  anomalyDiscard: 'Discard this one',

  calibrateTitle: 'How did it go?',
  statusDone: '✅ Done',
  statusOngoing: '🔄 Still going',
  statusRetreat: '🫠 Stuck, stepping back',
  skip: 'Skip',
  statusShort: { done: 'Done', ongoing: 'Ongoing', retreat: 'Stepped back', skipped: 'Unmarked' },

  cardProbe: (planned: number, actual: string) => `${planned}-min probe → actual ${actual}`,
  cardEstimate: (planned: number, actual: string) => `Estimate ${planned} min · actual ${actual}`,
  cardExtended: (m: number) => `extended ${m} min`,
  cardEdited: 'Duration corrected by hand',
  cardLine: {
    done: 'One thing landed.',
    ongoing: 'Progress saved. Pick it up any time.',
    retreat: 'Logged as a high-resistance sample. A clean retreat.',
    skipped: 'Logged.',
  },
  reasonPrompt: 'What got in the way? (optional)',
  reasons: { too_big: 'Too big, not split', missing_info: 'Missing info', no_energy: 'Just out of energy' },
  retryCta: 'Continue · 5 more minutes',
  backHome: 'Back to start',

  receiptTitle: 'Receipt',
  receiptToday: 'Today',
  receiptAll: 'All',
  receiptEmpty: 'Nothing logged today.',
  receiptAllEmpty: 'Nothing logged yet.',
  receiptTotal: (n: number, dur: string) => `${n} · ${dur} total`,
  receiptToCalibration: 'Calibration →',
  close: 'Close',

  calTitle: 'Personal calibration',
  back: '← Back',
  calLocked: (missing: number) => `${missing} more valid sample${missing === 1 ? '' : 's'} (≥1 min, rest excluded) and this page lights up.`,
  calLockedSub: 'Only your own data. No comparisons with anyone.',
  calLockedTeaser: '5 samples unlock your real time multiplier, peak window, and friction patterns. Add to your home screen to use like an app.',
  calCategories: 'By tag · real time',
  calMedian: 'median',
  calRange: (a: string, b: string) => `P25–P75 ${a}–${b}`,
  calEstimate: (planned: string, actual: string, ratio: string) => `Estimate ${planned} → real ${actual} (×${ratio})`,
  calSamples: (n: number) => `${n}×`,
  calSlots: 'Time of day · 5-min probes',
  calSlotRow: (probes: number) => `${probes} probe${probes === 1 ? '' : 's'}`,
  calContinue: 'Kept going',
  calStuck: 'Stuck',
  calSlotNote: 'Kept going = still at it after the bell; stuck = stepped back before the bell. Never both.',
  calGolden: (slot: string) => `Best time to start: ${slot}`,
  calGoldenNone: 'Best time to start: not enough samples yet (2+ probes per slot)',
  calReasons: 'What gets in the way',
  calReasonsNone: 'No reasons tagged yet.',
  calReasonsUnspecified: (n: number) => `${n} more without a reason`,
  calTopReason: (r: string) => `Most often: ${r}`,
  calFootnote: 'Medians and P25–P75 ranges, never averages. Taps under 1 minute and rest are left out.',
  calRest: (dur: string) => `Rest logged in total: ${dur}`,
  slots: { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' },

  exportJson: 'Export JSON',
  importJson: 'Import JSON',
  toastExported: 'Backup file exported.',
  toastBackupMerged: (added: number, dup: number) => `Merged ${added} record${added === 1 ? '' : 's'}${dup ? `, ${dup} already here` : ''}.`,
  backupErrors: {
    invalid_json: 'Not a valid JSON file. Nothing was changed.',
    not_probe: "This isn't a Probe backup. Nothing was changed.",
    empty: 'No usable records in this file.',
  },

  toastMisclick: 'Under a minute, treated as a mis-tap. Not logged.',
  toastSkipped: 'Logged.',
  toastDiscarded: 'Discarded.',
  toastPoolEmpty: 'The pool is empty. Add a few tasks first.',
  toastGrabbed: (t: string) => `Picked: ${t}`,

  titleRunning: (clock: string) => `${clock} · Probe`,
  titleTimeUp: 'Time · Probe',
  titleIdle: 'Probe',

  fmtDuration: (seconds: number) => {
    const m = Math.round(seconds / 60);
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? `${h} h ${r} min` : `${h} h`;
  },
  fmtMinutes: (min: number) => {
    if (!Number.isFinite(min)) return '–';
    const m = Math.round(min);
    if (m < 60) return `${m}m`;
    const r = m % 60;
    return r ? `${Math.floor(m / 60)}h${pad2(r)}` : `${Math.floor(m / 60)}h`;
  },
  fmtDate: (ts: number) => {
    const d = new Date(ts);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]}`;
  },
};

export const dictionaries: Record<Lang, Dict> = { zh, en };

/** First supported browser language; anything Chinese → zh, otherwise en. */
export function detectLang(languages: readonly string[] | undefined): Lang {
  for (const l of languages ?? []) {
    const low = l.toLowerCase();
    if (low.startsWith('zh')) return 'zh';
    if (low.startsWith('en')) return 'en';
  }
  return 'en';
}

export function browserLang(): Lang {
  if (typeof navigator === 'undefined') return 'en';
  return detectLang(navigator.languages?.length ? navigator.languages : [navigator.language]);
}

// Live binding: components read `copy.x` during render; App re-renders after setLang.
export let copy: Dict = zh;
export let lang: Lang = 'zh';

export function setLang(next: Lang): void {
  lang = next;
  copy = dictionaries[next];
  if (typeof document !== 'undefined') document.documentElement.lang = copy.htmlLang;
}

/** Built-in tags are shown in the current language; custom tags as typed. */
export function categoryName(id: string, storedLabel?: string): string {
  return isBuiltinCategory(id) ? copy.categories[id] : (storedLabel ?? id);
}

export const durationText = (seconds: number) => copy.fmtDuration(seconds);
export const minutesText = (min: number) => copy.fmtMinutes(min);
export const dateOf = (ts: number) => copy.fmtDate(ts);

export function percentText(r: number | null): string {
  return r === null ? '–' : `${Math.round(r * 100)}%`;
}

export function clockOf(ts: number): string {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function cardNo(n: number): string {
  return `No.${String(n).padStart(4, '0')}`;
}
