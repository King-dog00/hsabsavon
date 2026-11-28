import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { useDirection, useT } from '../i18n';
import { useTheme, type Accent } from '../theme';
import { Sheet } from './overlays';
import { Button, Field, Txt, type IconName } from './ui';

export interface SelectionAction {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: Accent;
  hidden?: boolean;
}

/** Floating bar shown at the bottom while items are selected. */
export function SelectionBar({
  count,
  onClose,
  onSelectAll,
  actions,
}: {
  count: number;
  onClose: () => void;
  onSelectAll?: () => void;
  actions: SelectionAction[];
}) {
  const { c } = useTheme();
  const t = useT();
  const dir = useDirection();
  const anim = useRef(new Animated.Value(0)).current;
  const visible = count > 0;

  useEffect(() => {
    Animated.spring(anim, { toValue: visible ? 1 : 0, useNativeDriver: true, speed: 18, bounciness: 6 }).start();
  }, [visible, anim]);

  if (!visible) return null;
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: 12,
        right: 12,
        bottom: 12,
        transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [120, 0] }) }],
        backgroundColor: c.card,
        borderRadius: 24,
        padding: 10,
        borderWidth: 1,
        borderColor: c.border,
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
        elevation: 10,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: dir.row, alignItems: 'center', gap: 8 }}>
        <Pressable onPress={onClose} hitSlop={8} accessibilityLabel={t('close')} style={{ padding: 6 }}>
          <Ionicons name="close" size={24} color={c.text} />
        </Pressable>
        <Txt variant="h2" style={{ flex: 1 }}>
          {t('selected_n', { n: count })}
        </Txt>
        {onSelectAll && (
          <Pressable onPress={onSelectAll} hitSlop={8} style={{ padding: 6 }}>
            <Text style={{ color: c.blue, fontWeight: '700' }}>{t('select_all')}</Text>
          </Pressable>
        )}
      </View>
      <View style={{ flexDirection: dir.row, gap: 8 }}>
        {actions
          .filter((a) => !a.hidden)
          .map((a) => (
            <Button key={a.label} title={a.label} icon={a.icon} kind="soft" color={a.color ?? 'blue'} size="sm" style={{ flex: 1 }} onPress={a.onPress} />
          ))}
      </View>
    </Animated.View>
  );
}

/** Small round check shown on selected items. */
export function SelectCheck({ selected }: { selected: boolean }) {
  const { c } = useTheme();
  return (
    <View
      style={{
        width: 26,
        height: 26,
        borderRadius: 13,
        borderWidth: 2,
        borderColor: selected ? c.blue : c.faint,
        backgroundColor: selected ? c.blue : c.card,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {selected && <Ionicons name="checkmark" size={16} color="#fff" />}
    </View>
  );
}

/** Asks for a short text (reason or note) before an action. */
export function TextPromptSheet({
  visible,
  onClose,
  title,
  message,
  label,
  placeholder,
  initial = '',
  required = true,
  confirmLabel,
  danger,
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  message?: string;
  label: string;
  placeholder?: string;
  initial?: string;
  required?: boolean;
  confirmLabel: string;
  danger?: boolean;
  onSubmit: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) setText(initial);
  }, [visible, initial]);
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View style={{ gap: 14 }}>
        {message ? (
          <Txt variant="caption" style={{ fontSize: 15, lineHeight: 22 }}>
            {message}
          </Txt>
        ) : null}
        <Field label={required ? `${label} *` : label} placeholder={placeholder} value={text} onChangeText={setText} autoFocus />
        <Button
          title={confirmLabel}
          kind={danger ? 'danger' : 'primary'}
          size="lg"
          loading={busy}
          disabled={required && !text.trim()}
          onPress={async () => {
            setBusy(true);
            try {
              await onSubmit(text);
            } finally {
              setBusy(false);
            }
          }}
        />
      </View>
    </Sheet>
  );
}
