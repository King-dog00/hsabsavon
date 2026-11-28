import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { useTheme } from '../theme';
import { Button, Row, Txt } from './ui';

/** Bottom sheet modal used for selling, stock adjustment, pickers… */
export function Sheet({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: c.overlay }} onPress={onClose} accessibilityLabel="close" />
        <View
          style={{
            backgroundColor: c.card,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            paddingTop: 10,
            paddingHorizontal: 20,
            paddingBottom: Math.max(insets.bottom, 16) + 8,
            maxHeight: '88%',
          }}
        >
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: c.border, marginBottom: 12 }} />
          {title && (
            <Txt variant="h2" style={{ marginBottom: 12 }}>
              {title}
            </Txt>
          )}
          <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Pick one option from a list. */
export function OptionSheet<T extends string>({
  visible,
  onClose,
  title,
  options,
  value,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  options: { value: T; label: string }[];
  value: T;
  onSelect: (v: T) => void;
}) {
  const { c } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View style={{ gap: 8 }}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <Pressable
              key={o.value}
              onPress={() => {
                onSelect(o.value);
                onClose();
              }}
              style={{
                padding: 16,
                borderRadius: 16,
                backgroundColor: active ? c.greenSoft : c.input,
                borderWidth: 1.5,
                borderColor: active ? c.green : 'transparent',
              }}
            >
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt variant="label" style={{ fontSize: 16 }}>
                  {o.label}
                </Txt>
                {active && <Ionicons name="checkmark-circle" size={22} color={c.green} />}
              </Row>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

export function ToastHost() {
  const toast = useApp((s) => s.toast);
  const hide = useApp((s) => s.hideToast);
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!toast) return;
    anim.setValue(0);
    Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 8 }).start();
    const timer = setTimeout(() => {
      Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => hide());
    }, toast.kind === 'error' ? 3200 : 1800);
    return () => clearTimeout(timer);
  }, [toast, anim, hide]);

  if (!toast) return null;
  const color = toast.kind === 'error' ? c.red : toast.kind === 'info' ? c.blue : c.green;
  const icon = toast.kind === 'error' ? 'alert-circle' : toast.kind === 'info' ? 'information-circle' : 'checkmark-circle';
  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: insets.top + 8,
        left: 16,
        right: 16,
        alignItems: 'center',
        opacity: anim,
        transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] }) }],
      }}
    >
      <Pressable
        onPress={hide}
        style={{
          backgroundColor: color,
          borderRadius: 18,
          paddingVertical: 12,
          paddingHorizontal: 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          maxWidth: 480,
          shadowColor: '#000',
          shadowOpacity: 0.2,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 6,
        }}
      >
        <Ionicons name={icon} size={22} color="#fff" />
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15, flexShrink: 1 }}>{toast.message}</Text>
      </Pressable>
    </Animated.View>
  );
}

export function ConfirmHost() {
  const req = useApp((s) => s.confirm);
  const close = useApp((s) => s.closeConfirm);
  const t = useT();
  const { c } = useTheme();
  return (
    <Modal visible={!!req} transparent animationType="fade" onRequestClose={() => close(false)} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.overlay, justifyContent: 'center', padding: 24 }}>
        <View style={{ backgroundColor: c.card, borderRadius: 24, padding: 22, gap: 12, maxWidth: 440, width: '100%', alignSelf: 'center' }}>
          <Txt variant="h2">{req?.title}</Txt>
          {req?.message ? (
            <Txt variant="caption" style={{ fontSize: 15, lineHeight: 22 }}>
              {req.message}
            </Txt>
          ) : null}
          <Row style={{ marginTop: 8 }}>
            <Button title={t('cancel')} kind="secondary" onPress={() => close(false)} style={{ flex: 1 }} />
            <Button
              title={req?.confirmLabel ?? t('confirm')}
              kind={req?.destructive ? 'danger' : 'primary'}
              onPress={() => close(true)}
              style={{ flex: 1 }}
            />
          </Row>
        </View>
      </View>
    </Modal>
  );
}
