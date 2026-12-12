import { describe, expect, it } from 'vitest';
import { cleanTodoLine, parseTodoImport, MAX_TODO_LENGTH } from './text';

describe('cleanTodoLine', () => {
  it.each([
    ['- [ ] 写周报', '写周报'],
    ['* 回邮件', '回邮件'],
    ['+ 订机票', '订机票'],
    ['• 读论文第三章', '读论文第三章'],
    ['1. 整理桌面', '整理桌面'],
    ['12) 交报销', '交报销'],
    ['3、打电话', '打电话'],
    ['（2）看合同', '看合同'],
    ['  >  - 引用里的事  ', '引用里的事'],
    ['1.5 小时阅读', '1.5 小时阅读'],
    ['普通一行   多空格', '普通一行 多空格'],
  ])('%s → %s', (input, out) => {
    expect(cleanTodoLine(input)).toBe(out);
  });

  it.each(['', '   ', '# 本周', '## 待办', '- [x] 已经做完', '---', '- '])('skips %j', (input) => {
    expect(cleanTodoLine(input)).toBeNull();
  });

  it('caps length', () => {
    expect(cleanTodoLine('字'.repeat(60))!.length).toBe(MAX_TODO_LENGTH);
  });
});

describe('parseTodoImport', () => {
  it('cleans, skips blanks silently, dedupes against batch and existing', () => {
    const text = '# 清单\n\n- [ ] 写周报\n- 写周报\n* 回邮件\n\r\n1. Email Boss\n2. email  boss\n- [x] 已完成\n买菜';
    const r = parseTodoImport(text, ['买菜']);
    expect(r.items).toEqual(['写周报', '回邮件', 'Email Boss']);
    // heading, dup 写周报, dup email boss, done box, existing 买菜
    expect(r.skipped).toBe(5);
  });
  it('respects remaining room in the pool', () => {
    const r = parseTodoImport('a\nb\nc', [], 2);
    expect(r.items).toEqual(['a', 'b']);
    expect(r.skipped).toBe(1);
  });
});
