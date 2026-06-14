export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  createdAt: string;
}

export interface CodeFixHistory {
  id: string;
  userId: string;
  originalCode: string;
  fixedCode: string;
  summary: string[];
  explanation?: string;
  language: string;
  createdAt: string;
}

export type SupportedLanguage = 
  | "Python" 
  | "JavaScript" 
  | "TypeScript" 
  | "Java" 
  | "C++" 
  | "Rust" 
  | "SQL";

export interface LanguageMeta {
  id: SupportedLanguage;
  name: string;
  icon: string;
  placeholder: string;
  sampleCode: string;
}

export interface WorkbenchSettings {
  mode: "STRICT" | "CREATIVE";
  customPrompt: string;
}
