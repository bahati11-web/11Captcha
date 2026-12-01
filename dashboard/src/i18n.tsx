import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';

type Dict = Record<string, string>;
type Vars = Record<string, string | number>;

interface I18nValue {
  t: (key: string, vars?: Vars) => string;
  lang: string;
  setLang: (lang: string) => void;
}

const Ctx = createContext<I18nValue | null>(null);

export const useI18n = (): I18nValue => {
  const v = useContext(Ctx);
  if (!v) throw new Error('I18nProvider is missing');
  return v;
};

const fetchDict = (lang: string): Promise<Dict> =>
  fetch('/locales/' + lang + '.json')
    .then(r => (r.ok ? (r.json() as Promise<Dict>) : {}))
    .catch(() => ({}));

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<string>(() => localStorage.getItem('c11l') || navigator.language.slice(0, 2));
  const [base, setBase] = useState<Dict>({});
  const [dict, setDict] = useState<Dict>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    fetchDict('en').then(setBase);
  }, []);

  useEffect(() => {
    fetchDict(lang).then(d => {
      setDict(d);
      document.documentElement.lang = lang;
      document.documentElement.dir = d.dir === 'rtl' ? 'rtl' : 'ltr';
      setReady(true);
    });
  }, [lang]);

  const t = useCallback(
    (key: string, vars?: Vars) => {
      let s = dict[key] ?? base[key] ?? key;
      if (vars) for (const name of Object.keys(vars)) s = s.split('{' + name + '}').join(String(vars[name]));
      return s;
    },
    [dict, base]
  );

  const setLang = (l: string) => {
    localStorage.setItem('c11l', l);
    setLangState(l);
  };

  if (!ready) return null;
  return <Ctx.Provider value={{ t, lang, setLang }}>{children}</Ctx.Provider>;
}
