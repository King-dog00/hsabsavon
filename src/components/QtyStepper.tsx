import { Ionicons } from '@expo/vector-icons';
import { TextInput, View } from 'react-native';
import { useTheme } from '../theme';
import { PressScale } from './ui';

export function QtyStepper({
  value,
  onChange,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
}) {
  const { c } = useTheme();
  const btn = (icon: 'remove' | 'add', disabled: boolean, next: number) => (
    <PressScale
      onPress={() => !disabled && onChange(next)}
      disabled={disabled}
      accessibilityLabel={icon === 'add' ? '+' : '-'}
      style={{
        width: 60,
        height: 60,
        borderRadius: 20,
        backgroundColor: disabled ? c.input : icon === 'add' ? c.greenSoft : c.redSoft,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Ionicons name={icon} size={30} color={disabled ? c.faint : icon === 'add' ? c.green : c.red} />
    </PressScale>
  );
  return (
    // Always left-to-right: minus on the left, plus on the right, like a number line.
    <View style={{ flexDirection: 'row', direction: 'ltr', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
      {btn('remove', value <= min, Math.max(min, value - 1))}
      <TextInput
        value={String(value)}
        onChangeText={(s) => {
          const n = parseInt(s.replace(/\D/g, ''), 10);
          if (Number.isNaN(n)) onChange(min);
          else onChange(Math.min(max, Math.max(min, n)));
        }}
        keyboardType="number-pad"
        selectTextOnFocus
        style={{ minWidth: 90, textAlign: 'center', fontSize: 40, fontWeight: '800', color: c.text }}
        accessibilityLabel="quantity"
      />
      {btn('add', value >= max, Math.min(max, value + 1))}
    </View>
  );
}
