'use client';
import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import {
  defaultTemplates, defaultCompany,
  type Templates, type EmailTemplate, type Company,
} from '../lib/defaultSettings';

export type { Templates, EmailTemplate, Company };
export { defaultTemplates, defaultCompany };

type TemplatesContextType = {
  templates: Templates;
  company: Company;
  updateTemplate: (key: keyof Templates, field: keyof EmailTemplate, value: string) => void;
  updateCompany: (field: keyof Company, value: string) => void;
  saveSettings: () => Promise<void>;
  loaded: boolean;
};

const TemplatesContext = createContext<TemplatesContextType>({
  templates: defaultTemplates,
  company: defaultCompany,
  updateTemplate: () => {},
  updateCompany: () => {},
  saveSettings: async () => {},
  loaded: false,
});

export function TemplatesProvider({ children }: { children: ReactNode }) {
  const [templates, setTemplates] = useState<Templates>(defaultTemplates);
  const [company, setCompany] = useState<Company>(defaultCompany);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.json())
      .then(data => {
        if (data.templates) setTemplates({ ...defaultTemplates, ...data.templates });
        if (data.company)   setCompany({ ...defaultCompany, ...data.company });
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const updateTemplate = useCallback((key: keyof Templates, field: keyof EmailTemplate, value: string) => {
    setTemplates(prev => ({ ...prev, [key]: { ...prev[key], [field]: value } }));
  }, []);

  const updateCompany = useCallback((field: keyof Company, value: string) => {
    setCompany(prev => ({ ...prev, [field]: value }));
  }, []);

  const saveSettings = useCallback(async () => {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ templates, company }),
    });
    // Throw on HTTP errors so callers (settings page) show "Error" instead of a false "Saved".
    if (!res.ok) throw new Error('Failed to save settings');
  }, [templates, company]);

  return (
    <TemplatesContext.Provider value={{ templates, company, updateTemplate, updateCompany, saveSettings, loaded }}>
      {children}
    </TemplatesContext.Provider>
  );
}

export function useTemplates() {
  return useContext(TemplatesContext);
}
