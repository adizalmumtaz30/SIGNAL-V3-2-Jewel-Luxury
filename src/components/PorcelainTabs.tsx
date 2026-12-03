import type { ReactNode } from 'react';
import {
  JewelSegmentedControl,
  type JewelSegmentedItem,
} from './ui/JewelSegmentedControl';

export interface PorcelainTabItem<T extends string = string> {
  id: T;
  label: ReactNode;
  icon?: ReactNode;
  count?: number | string;
  title?: string;
  className?: string;
  disabled?: boolean;
}

export interface PorcelainTabsProps<T extends string = string> {
  items: PorcelainTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  layoutId: string;
  className?: string;
  tabClassName?: string;
  countClassName?: string;
  activeClassName?: string;
  size?: 'md' | 'sm';
  fullWidth?: boolean;
  columns?: 2;
}

export function PorcelainTabs<T extends string = string>(
  props: PorcelainTabsProps<T>
) {
  return (
    <JewelSegmentedControl<T>
      {...(props as unknown as {
        items: ReadonlyArray<JewelSegmentedItem<T>>;
        activeId: T;
        onChange: (id: T) => void;
        ariaLabel: string;
        layoutId?: string;
        className?: string;
        tabClassName?: string;
        countClassName?: string;
        activeClassName?: string;
        size?: 'md' | 'sm';
        fullWidth?: boolean;
        columns?: 2;
      })}
    />
  );
}
