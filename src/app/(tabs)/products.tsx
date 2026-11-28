import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { OptionSheet } from '@/components/overlays';
import { ProductCard, ProductMini } from '@/components/ProductCard';
import { SupplyBanner } from '@/components/cafe';
import { CartBar } from '@/components/CartBar';
import { HScroll } from '@/components/HScroll';
import { Screen } from '@/components/Screen';
import { SellSheet } from '@/components/SellSheet';
import { SelectionBar } from '@/components/selection';
import { Button, Chip, EmptyState, IconButton, PressScale, Row, SearchBar, Txt } from '@/components/ui';
import { deleteProducts, listCategories, listProducts, type ProductSort } from '@/db/products';
import { productPopularity } from '@/db/stats';
import { lowSupplies } from '@/db/supplies';
import type { ProductWithCategory } from '@/db/types';
import { useMutation, useQuery } from '@/hooks/data';
import { useSelection } from '@/hooks/selection';
import { useSell } from '@/hooks/sell';
import { useDirection, useT, type TKey } from '@/i18n';
import { useApp } from '@/store/app';
import { useCart } from '@/store/cart';
import { useTheme } from '@/theme';
import { deleteImage } from '@/utils/images';

type Sort = ProductSort | 'popular';
const SORTS: Sort[] = ['popular', 'name', 'price_asc', 'price_desc', 'stock_asc', 'stock_desc'];
/** How many best sellers get the big card; the others get a small tile. */
const BIG_COUNT = 4;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export default function Products() {
  const t = useT();
  const { c } = useTheme();
  const dir = useDirection();
  const sell = useSell();
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('popular');
  const [sortOpen, setSortOpen] = useState(false);
  const [selling, setSelling] = useState<ProductWithCategory | null>(null);

  const sqlSort: ProductSort = sort === 'popular' ? 'name' : sort;
  const { data: products } = useQuery((db) => listProducts(db, { search, categoryId, sort: sqlSort }), [search, categoryId, sqlSort]);
  const { data: popularity } = useQuery((db) => productPopularity(db, 30), []);
  const { data: low } = useQuery((db) => lowSupplies(db), []);
  const { data: categories } = useQuery((db) => listCategories(db), []);

  const sel = useSelection();
  const cartLines = useCart((s) => s.lines);
  const mutate = useMutation();
  const askConfirm = useApp((s) => s.askConfirm);

  const removeSelected = async () => {
    const ids = sel.ids;
    const ok = await askConfirm({
      title: t('delete_selected_q', { n: ids.length }),
      message: t('delete_selected_text'),
      confirmLabel: t('delete'),
      destructive: true,
    });
    if (!ok) return;
    const images = (products ?? []).filter((p) => ids.includes(p.id)).map((p) => p.image);
    const n = await mutate((db) => deleteProducts(db, ids), (n) => t('products_deleted', { n }));
    if (n !== undefined) {
      images.forEach(deleteImage);
      sel.clear();
    }
  };

  const sellOne = useCallback((p: ProductWithCategory) => sell(p, 1), [sell]);

  const empty = products && products.length === 0;
  const filtering = search.trim() !== '' || categoryId !== null;

  // Best sellers (last 30 days) get big cards; the rest get small tiles, so the screen adapts as sales grow.
  const { big, small } = useMemo(() => {
    const list = products ?? [];
    if (sort !== 'popular') return { big: list, small: [] as ProductWithCategory[] };
    const units = (p: ProductWithCategory) => popularity?.[p.id] ?? 0;
    const sorted = [...list].sort((a, b) => units(b) - units(a));
    const sellers = sorted.filter((p) => units(p) > 0);
    if (sellers.length === 0 || filtering) return { big: sorted, small: [] as ProductWithCategory[] };
    const n = Math.min(BIG_COUNT, sellers.length);
    return { big: sorted.slice(0, n), small: sorted.slice(n) };
  }, [products, popularity, sort, filtering]);
  const inCartOf = (id: string) => cartLines.find((l) => l.productId === id)?.qty ?? 0;
  const openOrToggle = (id: string) => (sel.active ? sel.toggle(id) : router.push(`/product/${id}`));
  const longPress = (id: string) => (sel.active ? sel.toggle(id) : sel.start(id));

  return (
    <Screen
      title={t('products')}
      scroll={false}
      right={<IconButton icon="add" bg={c.green} color="#fff" onPress={() => router.push('/product/form')} label={t('add_product')} />}
    >
      <SupplyBanner supplies={low} style={{ marginHorizontal: 16, marginBottom: 8 }} />
      <CartBar />
      <View style={{ paddingHorizontal: 16, gap: 10, paddingBottom: 8 }}>
        <Row gap={8}>
          <View style={{ flex: 1 }}>
            <SearchBar value={search} onChangeText={setSearch} placeholder={t('search')} />
          </View>
          <PressScale
            onPress={() => setSortOpen(true)}
            accessibilityLabel={t('sort_by')}
            style={{
              height: 50,
              paddingHorizontal: 12,
              borderRadius: 16,
              backgroundColor: c.card,
              borderWidth: 1,
              borderColor: c.border,
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'row',
              gap: 4,
            }}
          >
            <Ionicons name="swap-vertical" size={20} color={c.blue} />
          </PressScale>
        </Row>
        {categories && categories.length > 0 && (
          <HScroll>
            <Chip label={t('all')} active={categoryId === null} onPress={() => setCategoryId(null)} />
            {categories.map((cat) => (
              <Chip
                key={cat.id}
                label={cat.name}
                color={cat.color}
                active={categoryId === cat.id}
                onPress={() => setCategoryId(categoryId === cat.id ? null : cat.id)}
              />
            ))}
          </HScroll>
        )}
      </View>

      {empty ? (
        filtering ? (
          <EmptyState icon="search" title={t('no_results')} />
        ) : (
          <EmptyState icon="cube-outline" title={t('no_products')} text={t('no_products_text')}>
            <Button title={t('add_product')} icon="add" onPress={() => router.push('/product/form')} />
          </EmptyState>
        )
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 12, paddingBottom: sel.active ? 150 : 32 }} keyboardShouldPersistTaps="handled">
          {small.length > 0 && <Txt variant="label">{t('best_sellers_big')}</Txt>}
          {chunk(big, 2).map((row) => (
            <View key={row[0].id} style={{ flexDirection: dir.row, gap: 12 }}>
              {row.map((item) => (
                <View key={item.id} style={{ flex: 1, maxWidth: '48.5%' }}>
                  <ProductCard
                    product={item}
                    selecting={sel.active}
                    selected={sel.has(item.id)}
                    inCart={inCartOf(item.id)}
                    onPress={() => openOrToggle(item.id)}
                    onLongPress={() => longPress(item.id)}
                    onSellOne={() => sellOne(item)}
                    onSellMany={() => setSelling(item)}
                  />
                </View>
              ))}
            </View>
          ))}
          {small.length > 0 && <Txt variant="label">{t('other_products')}</Txt>}
          {chunk(small, 3).map((row) => (
            <View key={row[0].id} style={{ flexDirection: dir.row, gap: 10 }}>
              {row.map((item) => (
                <View key={item.id} style={{ flex: 1, maxWidth: '32%' }}>
                  <ProductMini
                    product={item}
                    selecting={sel.active}
                    selected={sel.has(item.id)}
                    inCart={inCartOf(item.id)}
                    onPress={() => openOrToggle(item.id)}
                    onLongPress={() => longPress(item.id)}
                    onSellOne={() => sellOne(item)}
                  />
                </View>
              ))}
            </View>
          ))}
          <Txt variant="caption" center style={{ marginTop: 4 }}>
            {t('long_press_hint')}
          </Txt>
        </ScrollView>
      )}

      <SelectionBar
        count={sel.count}
        onClose={sel.clear}
        onSelectAll={() => sel.setAll((products ?? []).map((p) => p.id))}
        actions={[
          {
            icon: 'create-outline',
            label: t('edit'),
            hidden: sel.count !== 1,
            onPress: () => {
              const id = sel.ids[0];
              sel.clear();
              router.push({ pathname: '/product/form', params: { id } });
            },
          },
          { icon: 'trash-outline', label: t('delete'), color: 'red', onPress: removeSelected },
        ]}
      />
      <SellSheet
        product={selling}
        onClose={() => setSelling(null)}
        onConfirm={async (p, qty) => {
          if (await sell(p, qty)) setSelling(null);
        }}
      />
      <OptionSheet
        visible={sortOpen}
        onClose={() => setSortOpen(false)}
        title={t('sort_by')}
        value={sort}
        onSelect={setSort}
        options={SORTS.map((s) => ({ value: s, label: t(`sort_${s}` as TKey) }))}
      />
    </Screen>
  );
}
