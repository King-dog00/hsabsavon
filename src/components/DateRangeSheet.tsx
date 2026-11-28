import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { useTheme } from '../theme';
import { addDays, addMonths, startOfDay, startOfMonth, type Range } from '../utils/dates';
import { dayName, formatDate, monthName } from '../utils/format';
import { Sheet } from './overlays';
import { Button, IconButton, Row, Txt } from './ui';

/** Small calendar to pick a custom date range (tap start day, then end day). */
export function DateRangeSheet({
  visible,
  onClose,
  initial,
  onApply,
}: {
  visible: boolean;
  onClose: () => void;
  initial: Range;
  onApply: (r: Range) => void;
}) {
  const { c } = useTheme();
  const t = useT();
  const lang = useApp((s) => s.settings.language);
  const [month, setMonth] = useState(startOfMonth(Date.now()));
  const [start, setStart] = useState<number | null>(null);
  const [end, setEnd] = useState<number | null>(null);

  useEffect(() => {
    if (!visible) return;
    const s = initial.from ?? startOfDay(Date.now());
    setStart(s);
    setEnd(initial.to ? addDays(initial.to, -1) : s);
    setMonth(startOfMonth(s));
  }, [visible, initial.from, initial.to]);

  const first = new Date(month);
  const offset = (first.getDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(first.getFullYear(), first.getMonth(), d).getTime());
  while (cells.length % 7) cells.push(null);
  const today = startOfDay(Date.now());

  const tap = (day: number) => {
    if (start === null || (start !== null && end !== null && start !== end) || day < start) {
      setStart(day);
      setEnd(day);
    } else {
      setEnd(day);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('pick_dates')}>
      <View style={{ gap: 12 }}>
        {/* Calendar grid is always laid out left-to-right with Monday first. */}
        <View style={{ flexDirection: 'row', direction: 'ltr', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconButton icon="chevron-back" onPress={() => setMonth(addMonths(month, -1))} label="previous" />
          <Txt variant="h2">
            {monthName(first.getMonth(), lang)} {first.getFullYear()}
          </Txt>
          <IconButton icon="chevron-forward" onPress={() => setMonth(addMonths(month, 1))} label="next" />
        </View>
        <View style={{ flexDirection: 'row', direction: 'ltr' }}>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <Text key={d} style={{ flex: 1, textAlign: 'center', color: c.muted, fontSize: 11, fontWeight: '600' }} numberOfLines={1}>
              {dayName(d, lang).slice(0, lang === 'ar' ? 3 : 3)}
            </Text>
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', direction: 'ltr' }}>
          {cells.map((day, i) => {
            if (day === null) return <View key={i} style={{ width: `${100 / 7}%`, height: 44 }} />;
            const selected = start !== null && end !== null && day >= start && day <= end;
            const edge = day === start || day === end;
            const future = day > today;
            return (
              <Pressable
                key={i}
                disabled={future}
                onPress={() => tap(day)}
                style={{ width: `${100 / 7}%`, height: 44, padding: 2 }}
              >
                <View
                  style={{
                    flex: 1,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: edge ? c.blue : selected ? c.blueSoft : 'transparent',
                    borderWidth: day === today && !edge ? 1.5 : 0,
                    borderColor: c.blue,
                  }}
                >
                  <Text style={{ color: edge ? '#fff' : future ? c.faint : c.text, fontWeight: edge ? '800' : '500', fontSize: 15 }}>
                    {new Date(day).getDate()}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        <Row style={{ justifyContent: 'center' }}>
          <Ionicons name="calendar-outline" size={18} color={c.muted} />
          <Txt variant="label">
            {start !== null ? formatDate(start, lang) : '—'} → {end !== null ? formatDate(end, lang) : '—'}
          </Txt>
        </Row>
        <Button
          title={t('apply')}
          disabled={start === null || end === null}
          color="blue"
          onPress={() => {
            if (start === null || end === null) return;
            onApply({ from: start, to: addDays(end, 1) });
            onClose();
          }}
        />
      </View>
    </Sheet>
  );
}
