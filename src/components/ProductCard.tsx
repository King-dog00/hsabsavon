import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { stockStatus, type ProductWithCategory, type StockStatus } from '../db/types';
import { useMoney } from '../hooks/data';
import { useT, type TKey } from '../i18n';
import { PRODUCT_ACCENTS, soft, useTheme, type Colors } from '../theme';
import { imageSource } from '../utils/images';
import { SelectCheck } from './selection';
import { PressScale, Row, Txt } from './ui';

export function statusColors(c: Colors, s: StockStatus) {
  if (s === 'out') return { fg: c.red, bg: c.redSoft, key: 'out_of_stock' as TKey };
  if (s === 'low') return { fg: c.orange, bg: c.orangeSoft, key: 'low_stock' as TKey };
  return { fg: c.green, bg: c.greenSoft, key: 'in_stock' as TKey };
}

export function ProductThumb({ product, size }: { product: ProductWithCategory; size: number }) {
  const { c } = useTheme();
  const uri = imageSource(product.image);
  const accent = PRODUCT_ACCENTS[product.color_index % PRODUCT_ACCENTS.length];
  if (uri) {
    return <Image source={uri} style={{ width: size, height: size, borderRadius: size / 3.5 }} />;
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 3.5,
        backgroundColor: c.card,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: size * 0.45, fontWeight: '800', color: c[accent] }}>{product.name.trim().charAt(0).toUpperCase()}</Text>
    </View>
  );
}

function ProductCardImpl({
  product,
  onPress,
  onLongPress,
  onSellOne,
  onSellMany,
  selecting,
  selected,
  inCart = 0,
}: {
  product: ProductWithCategory;
  onPress: () => void;
  onLongPress?: () => void;
  onSellOne: () => void;
  onSellMany: () => void;
  selecting?: boolean;
  selected?: boolean;
  inCart?: number;
}) {
  const { c, isDark } = useTheme();
  const t = useT();
  const money = useMoney();
  const status = stockStatus(product);
  const sc = statusColors(c, status);
  const accent = PRODUCT_ACCENTS[product.color_index % PRODUCT_ACCENTS.length];
  const out = status === 'out';
  const uri = imageSource(product.image);
  const sellDisabled = out || selecting || inCart >= product.stock;

  return (
    <PressScale
      onPress={onPress}
      onLongPress={onLongPress}
      ripple={isDark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.12)'}
      accessibilityLabel={product.name}
      style={{
        backgroundColor: soft(c, accent),
        borderRadius: 24,
        padding: 10,
        gap: 8,
        flex: 1,
        borderWidth: selected ? 3 : status === 'ok' ? 0 : 2,
        borderColor: selected ? c.blue : status === 'ok' ? 'transparent' : sc.fg,
      }}
    >
      {/* Big picture (or big initial) */}
      <View style={{ borderRadius: 18, overflow: 'hidden', height: 128, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}>
        {uri ? (
          <Image source={uri} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        ) : (
          <Text style={{ fontSize: 60, fontWeight: '800', color: c[accent] }}>{product.name.trim().charAt(0).toUpperCase()}</Text>
        )}
        <View
          style={{
            position: 'absolute',
            top: 8,
            left: 8,
            backgroundColor: sc.bg,
            borderRadius: 10,
            paddingHorizontal: 8,
            paddingVertical: 4,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: sc.fg }} />
          <Text style={{ color: sc.fg, fontWeight: '800', fontSize: 13 }}>{product.stock}</Text>
        </View>
        {inCart > 0 && (
          <View
            style={{
              position: 'absolute',
              bottom: 8,
              left: 8,
              right: 8,
              backgroundColor: c.green,
              borderRadius: 10,
              paddingVertical: 4,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{t('in_cart_n', { n: inCart })}</Text>
          </View>
        )}
        {selecting && (
          <View style={{ position: 'absolute', top: 8, right: 8 }}>
            <SelectCheck selected={!!selected} />
          </View>
        )}
      </View>

      <View style={{ paddingHorizontal: 4, gap: 4 }}>
        <Txt variant="label" numberOfLines={2} style={{ fontSize: 17, fontWeight: '700', minHeight: 44 }}>
          {product.name}
        </Txt>
        <Txt style={{ fontSize: 22, fontWeight: '800' }} color={c[accent]} numberOfLines={1} adjustsFontSizeToFit>
          {money(product.sell_price)}
        </Txt>
        <Txt variant="caption" color={sc.fg} style={{ fontWeight: '700' }} numberOfLines={1}>
          {out ? t('out_of_stock') : `${t('stock_n', { n: product.stock })}${status === 'low' ? ' · ' + t('low_stock') : ''}`}
        </Txt>
        {product.purchase_price !== null && (
          <Txt variant="caption" numberOfLines={1}>
            {t('cost_n', { v: money(product.purchase_price) })}
          </Txt>
        )}
      </View>

      <Row gap={6}>
        <PressScale
          onPress={sellDisabled ? undefined : onSellOne}
          disabled={sellDisabled}
          ripple="rgba(255,255,255,0.35)"
          accessibilityLabel={t('sell_one')}
          style={{
            flex: 1,
            height: 48,
            borderRadius: 14,
            backgroundColor: out ? c.border : c.green,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: selecting ? 0.4 : 1,
          }}
        >
          <Text style={{ color: out ? c.muted : '#fff', fontWeight: '800', fontSize: 15 }} numberOfLines={1}>
            {out ? t('out_of_stock') : t('sell_one')}
          </Text>
        </PressScale>
        <Pressable
          onPress={sellDisabled ? undefined : onSellMany}
          disabled={sellDisabled}
          accessibilityLabel={t('sell_more')}
          style={({ pressed }) => ({
            width: 48,
            height: 48,
            borderRadius: 14,
            backgroundColor: c.card,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: sellDisabled ? 0.4 : pressed ? 0.6 : 1,
          })}
        >
          <Ionicons name="calculator-outline" size={22} color={c.green} />
        </Pressable>
      </Row>
    </PressScale>
  );
}

export const ProductCard = memo(ProductCardImpl);

/** Smaller tile for products that sell less: name, price, stock, and a quick +1 button. */
function ProductMiniImpl({
  product,
  onPress,
  onLongPress,
  onSellOne,
  selecting,
  selected,
  inCart = 0,
}: {
  product: ProductWithCategory;
  onPress: () => void;
  onLongPress?: () => void;
  onSellOne: () => void;
  selecting?: boolean;
  selected?: boolean;
  inCart?: number;
}) {
  const { c, isDark } = useTheme();
  const t = useT();
  const money = useMoney();
  const status = stockStatus(product);
  const sc = statusColors(c, status);
  const accent = PRODUCT_ACCENTS[product.color_index % PRODUCT_ACCENTS.length];
  const out = status === 'out';
  const sellDisabled = out || selecting || inCart >= product.stock;
  return (
    <PressScale
      onPress={onPress}
      onLongPress={onLongPress}
      ripple={isDark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.12)'}
      accessibilityLabel={product.name}
      style={{
        backgroundColor: soft(c, accent),
        borderRadius: 18,
        padding: 8,
        gap: 6,
        flex: 1,
        borderWidth: selected ? 3 : status === 'ok' ? 0 : 2,
        borderColor: selected ? c.blue : status === 'ok' ? 'transparent' : sc.fg,
      }}
    >
      <Row gap={6} style={{ justifyContent: 'space-between' }}>
        <ProductThumb product={product} size={34} />
        <View>
          {selecting ? (
            <SelectCheck selected={!!selected} />
          ) : (
            <View style={{ backgroundColor: sc.bg, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }}>
              <Text style={{ color: sc.fg, fontWeight: '800', fontSize: 12 }}>{product.stock}</Text>
            </View>
          )}
        </View>
      </Row>
      <Txt variant="label" numberOfLines={2} style={{ fontSize: 14, fontWeight: '700', minHeight: 36 }}>
        {product.name}
      </Txt>
      <Txt style={{ fontSize: 16, fontWeight: '800' }} color={c[accent]} numberOfLines={1} adjustsFontSizeToFit>
        {money(product.sell_price)}
      </Txt>
      <PressScale
        onPress={sellDisabled ? undefined : onSellOne}
        disabled={sellDisabled}
        ripple="rgba(255,255,255,0.35)"
        accessibilityLabel={t('sell_one')}
        style={{
          height: 40,
          borderRadius: 12,
          backgroundColor: out ? c.border : c.green,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: selecting ? 0.4 : 1,
        }}
      >
        <Text style={{ color: out ? c.muted : '#fff', fontWeight: '800', fontSize: 14 }} numberOfLines={1}>
          {out ? t('out_of_stock') : inCart > 0 ? `+1 · ${inCart}` : '+1'}
        </Text>
      </PressScale>
    </PressScale>
  );
}

export const ProductMini = memo(ProductMiniImpl);
