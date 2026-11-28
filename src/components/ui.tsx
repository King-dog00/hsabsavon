import { Ionicons } from '@expo/vector-icons';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useDirection } from '../i18n';
import { radius, useTheme, type Accent, type Colors } from '../theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

type Variant = 'display' | 'title' | 'h2' | 'body' | 'label' | 'caption';

const VARIANTS: Record<Variant, TextStyle> = {
  display: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.3 },
  h2: { fontSize: 18, fontWeight: '700' },
  body: { fontSize: 16, fontWeight: '400' },
  label: { fontSize: 14, fontWeight: '600' },
  caption: { fontSize: 13, fontWeight: '500' },
};

export function Txt({
  variant = 'body',
  color,
  center,
  style,
  ...rest
}: TextProps & { variant?: Variant; color?: string; center?: boolean }) {
  const { c } = useTheme();
  const dir = useDirection();
  return (
    <Text
      {...rest}
      style={[
        VARIANTS[variant],
        { color: color ?? (variant === 'caption' ? c.muted : c.text), textAlign: center ? 'center' : dir.textAlign },
        style,
      ]}
    />
  );
}

export function Row({ style, children, gap = 8 }: { style?: StyleProp<ViewStyle>; children: ReactNode; gap?: number }) {
  const dir = useDirection();
  return <View style={[{ flexDirection: dir.row, alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Card({
  children,
  style,
  onPress,
  bg,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  bg?: string;
}) {
  const { c, isDark } = useTheme();
  const base: ViewStyle = {
    backgroundColor: bg ?? c.card,
    borderRadius: radius.lg,
    padding: 16,
    ...(isDark
      ? { borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }
      : { shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 }),
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <PressScale onPress={onPress} style={[base, style]}>
      {children}
    </PressScale>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface RippleItem {
  id: number;
  x: number;
  y: number;
  anim: Animated.Value;
}
let rippleId = 0;

/** Pressable with a subtle scale animation and an optional "wave" (ripple) from the touch point. */
export function PressScale({
  children,
  onPress,
  onLongPress,
  style,
  disabled,
  accessibilityLabel,
  ripple,
}: {
  children: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Ripple color, e.g. 'rgba(0,0,0,0.12)'. */
  ripple?: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const size = useRef({ w: 0, h: 0 });
  const [ripples, setRipples] = useState<RippleItem[]>([]);
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  const interactive = !!(onPress || onLongPress);

  const startRipple = (x: number, y: number) => {
    const item: RippleItem = { id: ++rippleId, x, y, anim: new Animated.Value(0) };
    setRipples((r) => [...r.slice(-2), item]);
    Animated.timing(item.anim, { toValue: 1, duration: 550, useNativeDriver: true }).start(() =>
      setRipples((r) => r.filter((i) => i.id !== item.id)),
    );
  };
  // Radius big enough to cover the whole element from any touch point.
  const radius = Math.max(40, Math.hypot(size.current.w, size.current.h));

  return (
    <AnimatedPressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      delayLongPress={350}
      onLayout={ripple ? (e) => (size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }) : undefined}
      onPressIn={(e) => {
        if (!interactive) return;
        to(0.96);
        if (ripple) startRipple(e.nativeEvent.locationX, e.nativeEvent.locationY);
      }}
      onPressOut={() => to(1)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[style, ripple ? { overflow: 'hidden' } : null, { transform: [{ scale }] }]}
    >
      {children}
      {ripples.map((r) => (
        <Animated.View
          key={r.id}
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: r.x - radius,
            top: r.y - radius,
            width: radius * 2,
            height: radius * 2,
            borderRadius: radius,
            backgroundColor: ripple,
            opacity: r.anim.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.9, 0.7, 0] }),
            transform: [{ scale: r.anim.interpolate({ inputRange: [0, 1], outputRange: [0.05, 1] }) }],
          }}
        />
      ))}
    </AnimatedPressable>
  );
}

type ButtonKind = 'primary' | 'secondary' | 'danger' | 'ghost' | 'soft';

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  color,
  disabled,
  loading,
  size = 'md',
  style,
  full,
}: {
  title: string;
  onPress?: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  color?: Accent;
  disabled?: boolean;
  loading?: boolean;
  size?: 'sm' | 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
  full?: boolean;
}) {
  const { c } = useTheme();
  const dir = useDirection();
  const accent = c[color ?? (kind === 'danger' ? 'red' : 'green')];
  const softBg = c[`${color ?? (kind === 'danger' ? 'red' : 'green')}Soft` as keyof Colors];
  const bg =
    kind === 'primary' || kind === 'danger' ? accent : kind === 'secondary' ? c.input : kind === 'soft' ? softBg : 'transparent';
  const fg = kind === 'primary' || kind === 'danger' ? c.onColor : kind === 'secondary' ? c.text : accent;
  const height = size === 'lg' ? 58 : size === 'sm' ? 40 : 50;
  const font = size === 'lg' ? 18 : size === 'sm' ? 14 : 16;
  return (
    <PressScale
      onPress={disabled || loading ? undefined : onPress}
      disabled={disabled || loading}
      accessibilityLabel={title}
      style={[
        {
          height,
          paddingHorizontal: size === 'sm' ? 14 : 20,
          borderRadius: size === 'sm' ? 12 : 16,
          backgroundColor: bg,
          flexDirection: dir.row,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: disabled ? 0.45 : 1,
          alignSelf: full ? 'stretch' : undefined,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={font + 4} color={fg} />}
          <Text style={{ color: fg, fontSize: font, fontWeight: '700' }} numberOfLines={1}>
            {title}
          </Text>
        </>
      )}
    </PressScale>
  );
}

export function IconButton({
  icon,
  onPress,
  color,
  bg,
  size = 44,
  label,
}: {
  icon: IconName;
  onPress?: () => void;
  color?: string;
  bg?: string;
  size?: number;
  label?: string;
}) {
  const { c } = useTheme();
  return (
    <PressScale
      onPress={onPress}
      accessibilityLabel={label}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2.6,
        backgroundColor: bg ?? c.input,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={icon} size={size * 0.5} color={color ?? c.text} />
    </PressScale>
  );
}

export function Chip({
  label,
  active,
  onPress,
  color,
  icon,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  color?: string;
  icon?: IconName;
}) {
  const { c } = useTheme();
  const accent = color ?? c.blue;
  return (
    <PressScale
      onPress={onPress}
      accessibilityLabel={label}
      style={{
        paddingHorizontal: 14,
        height: 38,
        borderRadius: 19,
        backgroundColor: active ? accent : c.card,
        borderWidth: 1,
        borderColor: active ? accent : c.border,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      }}
    >
      {icon && <Ionicons name={icon} size={16} color={active ? c.onColor : c.muted} />}
      <Text style={{ color: active ? c.onColor : c.text, fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </PressScale>
  );
}

export function Field({
  label,
  hint,
  error,
  right,
  style,
  ...input
}: TextInputProps & { label?: string; hint?: string; error?: string; right?: ReactNode }) {
  const { c } = useTheme();
  const dir = useDirection();
  return (
    <View style={[{ gap: 6 }, style]}>
      {label && <Txt variant="label">{label}</Txt>}
      <View
        style={{
          flexDirection: dir.row,
          alignItems: 'center',
          backgroundColor: c.input,
          borderRadius: 14,
          borderWidth: 1.5,
          borderColor: error ? c.red : 'transparent',
          paddingHorizontal: 14,
        }}
      >
        <TextInput
          placeholderTextColor={c.faint}
          {...input}
          style={[
            {
              flex: 1,
              minHeight: input.multiline ? 84 : 50,
              fontSize: 17,
              color: c.text,
              textAlign: dir.textAlign,
              writingDirection: dir.writingDirection,
              paddingVertical: input.multiline ? 12 : 0,
              textAlignVertical: input.multiline ? 'top' : 'center',
            },
          ]}
        />
        {right}
      </View>
      {error ? (
        <Txt variant="caption" color={c.red}>
          {error}
        </Txt>
      ) : hint ? (
        <Txt variant="caption">{hint}</Txt>
      ) : null}
    </View>
  );
}

export function SearchBar({ value, onChangeText, placeholder }: { value: string; onChangeText: (s: string) => void; placeholder: string }) {
  const { c } = useTheme();
  const dir = useDirection();
  return (
    <View
      style={{
        flexDirection: dir.row,
        alignItems: 'center',
        backgroundColor: c.card,
        borderRadius: 16,
        paddingHorizontal: 14,
        height: 50,
        gap: 8,
        borderWidth: 1,
        borderColor: c.border,
      }}
    >
      <Ionicons name="search" size={20} color={c.faint} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.faint}
        style={{ flex: 1, fontSize: 16, color: c.text, textAlign: dir.textAlign, height: '100%' }}
        returnKeyType="search"
        autoCorrect={false}
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChangeText('')} hitSlop={10} accessibilityLabel="clear">
          <Ionicons name="close-circle" size={20} color={c.faint} />
        </Pressable>
      )}
    </View>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { c } = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: 8, marginBottom: 4 }}>
      <Txt variant="h2">{title}</Txt>
      {action && (
        <Pressable onPress={onAction} hitSlop={10}>
          <Text style={{ color: c.blue, fontWeight: '600', fontSize: 14 }}>{action}</Text>
        </Pressable>
      )}
    </Row>
  );
}

export function IconBubble({ icon, color, bg, size = 40 }: { icon: IconName; color: string; bg: string; size?: number }) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2.8, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}
    >
      <Ionicons name={icon} size={size * 0.52} color={color} />
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  children,
}: {
  icon: IconName;
  title: string;
  text?: string;
  children?: ReactNode;
}) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 32, paddingHorizontal: 24, gap: 10 }}>
      <IconBubble icon={icon} color={c.blue} bg={c.blueSoft} size={72} />
      <Txt variant="h2" center>
        {title}
      </Txt>
      {text && (
        <Txt variant="caption" center style={{ fontSize: 15, lineHeight: 22 }}>
          {text}
        </Txt>
      )}
      {children}
    </View>
  );
}

export function Badge({ label, color, bg }: { label: string; color: string; bg: string }) {
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, alignSelf: 'flex-start' }}>
      <Text style={{ color, fontWeight: '700', fontSize: 12 }}>{label}</Text>
    </View>
  );
}

export function Divider() {
  const { c } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginVertical: 4 }} />;
}

export function ListRow({
  title,
  subtitle,
  icon,
  iconColor,
  iconBg,
  right,
  onPress,
  chevron = true,
}: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  iconColor?: string;
  iconBg?: string;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
}) {
  const { c } = useTheme();
  const dir = useDirection();
  const content = (
    <Row gap={12} style={{ paddingVertical: 12 }}>
      {icon && <IconBubble icon={icon} color={iconColor ?? c.blue} bg={iconBg ?? c.blueSoft} size={38} />}
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="label" style={{ fontSize: 16 }}>
          {title}
        </Txt>
        {subtitle ? <Txt variant="caption">{subtitle}</Txt> : null}
      </View>
      {right}
      {onPress && chevron && (
        <Ionicons name={dir.row === 'row' ? 'chevron-forward' : 'chevron-back'} size={18} color={c.faint} />
      )}
    </Row>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      {content}
    </Pressable>
  );
}
