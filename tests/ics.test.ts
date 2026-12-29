import { describe, expect, it } from 'vitest';
import { reminderIcs } from '../src/lib/ics';

describe('reminder', () => {
  it('is tomorrow at 09:00 with a link back', () => {
    const ics = reminderIcs('https://example.test/backseat/', new Date(2026, 11, 31, 22, 0));
    expect(ics).toContain('DTSTART:20270101T090000');
    expect(ics).toContain('URL:https://example.test/backseat/');
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR');
  });
});
