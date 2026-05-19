'use client';
import { createContext, useContext, useState, ReactNode } from 'react';

export type EmailTemplate = {
  subject: string;
  body: string;
};

export type Templates = {
  teaser: EmailTemplate;
  nda: EmailTemplate;
  cim: EmailTemplate;
  thankyou: EmailTemplate;
  followup: EmailTemplate;
};

const defaultTemplates: Templates = {
  teaser: {
    subject: 'Confidential — Acquisition Opportunity: [Deal Name]',
    body: `Dear [Buyer Name],\n\nArdent Advisory Group is pleased to present a compelling acquisition opportunity on behalf of a confidential client.\n\nPlease find the attached Teaser for your review. Should you wish to learn more, please reply indicating your interest and we will follow up with a Non-Disclosure Agreement.\n\nThis communication is strictly confidential.\n\n[Signature]`,
  },
  nda: {
    subject: 'Next Steps — NDA for [Deal Name]',
    body: `Dear [Buyer Name],\n\nThank you for your interest in this opportunity. Please find attached a Non-Disclosure Agreement for your review and signature.\n\nOnce executed, we will provide you with the full Confidential Information Memorandum.\n\n[Signature]`,
  },
  cim: {
    subject: 'Confidential Information Memorandum — [Deal Name]',
    body: `Dear [Buyer Name],\n\nThank you for executing the NDA. Please find attached the full Confidential Information Memorandum for your review.\n\nWe look forward to discussing this opportunity further.\n\n[Signature]`,
  },
  thankyou: {
    subject: 'Thank You — [Deal Name] Opportunity',
    body: `Dear [Buyer Name],\n\nThank you for taking the time to consider this opportunity. We understand it may not be the right fit at this time.\n\nWe hope to work together on a future transaction.\n\n[Signature]`,
  },
  followup: {
    subject: 'Following Up — [Deal Name]',
    body: `Dear [Buyer Name],\n\nI wanted to follow up on my previous email regarding [Deal Name].\n\nPlease let us know if you have had a chance to review the materials or if you have any questions — we would be happy to discuss further.\n\n[Signature]`,
  },
};

type TemplatesContextType = {
  templates: Templates;
  updateTemplate: (key: keyof Templates, field: keyof EmailTemplate, value: string) => void;
};

const TemplatesContext = createContext<TemplatesContextType>({
  templates: defaultTemplates,
  updateTemplate: () => {},
});

export function TemplatesProvider({ children }: { children: ReactNode }) {
  const [templates, setTemplates] = useState<Templates>(defaultTemplates);

  const updateTemplate = (key: keyof Templates, field: keyof EmailTemplate, value: string) => {
    setTemplates(prev => ({
      ...prev,
      [key]: {
        ...prev[key],
        [field]: value,
      },
    }));
  };

  return (
    <TemplatesContext.Provider value={{ templates, updateTemplate }}>
      {children}
    </TemplatesContext.Provider>
  );
}

export function useTemplates() {
  return useContext(TemplatesContext);
}