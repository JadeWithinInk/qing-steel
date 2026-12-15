import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';

export const cx = (...values: (string | false | undefined)[]) => values.filter(Boolean).join(' ');
export type Size = 'sm' | 'md';
export type Tone = 'info' | 'ok' | 'warn' | 'ng' | 'fault';
export type Theme = 'dark' | 'light' | 'system';
export type TokenOverrides = CSSProperties & { [key: `--${string}`]: string | number };
const ThemeContext = createContext<{
  theme: Theme;
  setTheme: (theme: Theme) => void;
  container: HTMLDivElement | null;
}>({ theme: 'dark', setTheme: () => {}, container: null });

export function useControllable<T>(
  value: T | undefined,
  defaultValue: T,
  onChange?: (value: T) => void,
) {
  const [internal, setInternal] = useState(defaultValue);
  const current = value === undefined ? internal : value;
  const latest = useRef({ value, onChange });
  useLayoutEffect(() => {
    latest.current = { value, onChange };
  });
  const setValue = useCallback((next: T) => {
    if (latest.current.value === undefined) setInternal(next);
    latest.current.onChange?.(next);
  }, []);
  return [current, setValue] as const;
}

export function ThemeProvider({
  children,
  theme,
  defaultTheme = 'dark',
  onThemeChange,
  tokens,
  className,
}: {
  children: ReactNode;
  theme?: Theme;
  defaultTheme?: Theme;
  onThemeChange?: (theme: Theme) => void;
  tokens?: TokenOverrides;
  className?: string;
}) {
  const [current, setCurrent] = useControllable(theme, defaultTheme, onThemeChange);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const latest = useRef({ current, container });
  useLayoutEffect(() => {
    latest.current = { current, container };
  });
  const setTheme = useCallback(
    (next: Theme) => {
      const view = (latest.current.container?.ownerDocument ?? document) as Document & {
        startViewTransition?: (update: () => void) => {
          ready?: Promise<unknown>;
          finished?: Promise<unknown>;
        };
      };
      if (
        next === latest.current.current ||
        !view.startViewTransition ||
        view.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      )
        return setCurrent(next);
      const transition = view.startViewTransition(() => flushSync(() => setCurrent(next)));
      transition?.ready?.catch(() => {});
      transition?.finished?.catch(() => {});
    },
    [setCurrent],
  );
  const [system, setSystem] = useState<'dark' | 'light'>('dark');
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: light)');
    const update = () => setSystem(query.matches ? 'light' : 'dark');
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const resolved = current === 'system' ? system : current;
  const context = useMemo(
    () => ({ theme: current, setTheme, container }),
    [current, setTheme, container],
  );
  return (
    <ThemeContext.Provider value={context}>
      <div
        ref={setContainer}
        className={cx('qs-root', `qs-scheme-${resolved}`, className)}
        style={tokens}
        data-theme={resolved}
      >
        {children}
      </div>
    </ThemeContext.Provider>
  );
}
export const useTheme = () => useContext(ThemeContext);
