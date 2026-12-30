import { describe, expect, it } from 'vitest';
import {
  appendChecklistLine,
  parseChecklistLines,
  toggleChecklistLine,
} from './markdownChecklist';

describe('markdownChecklist', () => {
  describe('parseChecklistLines', () => {
    it('returns an empty list for empty strings and notes without checkboxes', () => {
      expect(parseChecklistLines('')).toEqual([]);
      expect(parseChecklistLines('普通文本\n- 普通列表项\n* 另一个列表项\n[ ] 缺少项目符号')).toEqual(
        [],
      );
    });

    it('parses indented lines, - and * bullets, uppercase X, and empty labels', () => {
      const note = [
        '# 今日计划',
        '- [ ] 编写单元测试',
        '  - [x]   核对样式细节  ',
        '\t* [X] 大写勾选标记',
        '* [ ]',
        '- [x]   ',
        '普通结尾行',
      ].join('\n');

      expect(parseChecklistLines(note)).toEqual([
        { lineIndex: 1, checked: false, label: '编写单元测试' },
        { lineIndex: 2, checked: true, label: '核对样式细节' },
        { lineIndex: 3, checked: true, label: '大写勾选标记' },
        { lineIndex: 4, checked: false, label: '' },
        { lineIndex: 5, checked: true, label: '' },
      ]);
    });
  });

  describe('toggleChecklistLine', () => {
    it('toggles unchecked, lowercase checked, and uppercase X lines while preserving formatting', () => {
      const note = [
        '标题行',
        '- [ ] 第一项',
        '  * [x] 第二项',
        '\t- [X] 第三项',
        '- [ ]',
      ].join('\n');

      const step1 = toggleChecklistLine(note, 1);
      expect(step1).toBe(
        ['标题行', '- [x] 第一项', '  * [x] 第二项', '\t- [X] 第三项', '- [ ]'].join('\n'),
      );

      const step2 = toggleChecklistLine(step1, 2);
      expect(step2).toBe(
        ['标题行', '- [x] 第一项', '  * [ ] 第二项', '\t- [X] 第三项', '- [ ]'].join('\n'),
      );

      const step3 = toggleChecklistLine(step2, 3);
      expect(step3).toBe(
        ['标题行', '- [x] 第一项', '  * [ ] 第二项', '\t- [ ] 第三项', '- [ ]'].join('\n'),
      );

      // Empty label toggles without appending extraneous trailing space
      const step4 = toggleChecklistLine(step3, 4);
      expect(step4).toBe(
        ['标题行', '- [x] 第一项', '  * [ ] 第二项', '\t- [ ] 第三项', '- [x]'].join('\n'),
      );
    });

    it('returns original text unchanged for out-of-range indices, non-checkbox lines, and empty strings', () => {
      const note = '说明文字\n- [ ] 待办项';

      expect(toggleChecklistLine('', 0)).toBe('');
      expect(toggleChecklistLine(note, -1)).toBe(note);
      expect(toggleChecklistLine(note, 2)).toBe(note);
      expect(toggleChecklistLine(note, 99)).toBe(note);
      expect(toggleChecklistLine(note, 0)).toBe(note);
    });
  });

  describe('appendChecklistLine', () => {
    it('handles empty strings, notes without trailing newline, and notes ending with newline', () => {
      expect(appendChecklistLine('')).toBe('- [ ] ');
      expect(appendChecklistLine('工作记录')).toBe('工作记录\n- [ ] ');
      expect(appendChecklistLine('工作记录\n')).toBe('工作记录\n- [ ] ');
      expect(appendChecklistLine('- [ ] 第一项\n\n')).toBe('- [ ] 第一项\n\n- [ ] ');
    });
  });
});
