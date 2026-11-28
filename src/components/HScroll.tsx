import { Children, useRef, type ReactNode } from 'react';
import { ScrollView, type ScrollViewInstance } from 'react-native';
import { useDirection } from '../i18n';

/**
 * Horizontal chip scroller that starts from the reading edge:
 * in RTL the first item sits on the right and the list scrolls leftwards.
 */
export function HScroll({ children }: { children: ReactNode }) {
  const dir = useDirection();
  const ref = useRef<ScrollViewInstance>(null);
  const reversed = dir.row === 'row-reverse';
  const items = Children.toArray(children);
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, flexGrow: 1, justifyContent: reversed ? 'flex-end' : 'flex-start' }}
      onContentSizeChange={() => reversed && ref.current?.scrollToEnd({ animated: false })}
    >
      {reversed ? items.reverse() : items}
    </ScrollView>
  );
}
