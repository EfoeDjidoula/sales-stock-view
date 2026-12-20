import { documentTranslations } from "./documentTranslations";

export type DocumentLanguage = "fr" | "en";
/** Same language as the user's active session; no separate document preference. */
export const getDocumentLanguage = (): DocumentLanguage =>
  typeof document !== "undefined" && document.documentElement.lang === "en" ? "en" : "fr";
export const documentLocale = (language = getDocumentLanguage()) => language === "en" ? "en-GB" : "fr-FR";

/** For source-controlled labels only. Never pass business names, references or user notes. */
export function documentLabel(label: string, language = getDocumentLanguage()): string {
  if (language === "fr") return label;
  if (documentTranslations[label]) return documentTranslations[label];
  const core = documentTranslations[label.replace(/\s+/g, " ").trim()];
  return core ? (label.match(/^\s*/)?.[0] ?? "") + core + (label.match(/\s*$/)?.[0] ?? "") : label;
}
/** Localize a static collection when it is used, not when its module is imported. */
export function documentLabels<T>(labels: T, language = getDocumentLanguage()): T {
  if (typeof labels === "string") return documentLabel(labels, language) as T;
  if (Array.isArray(labels)) return labels.map(label => documentLabels(label, language)) as T;
  if (labels && typeof labels === "object") return Object.fromEntries(
    Object.entries(labels).map(([key, value]) => [key, documentLabels(value, language)]),
  ) as T;
  return labels;
}
/** A translated template always substitutes original values verbatim, without translating them. */
export function documentTemplateFor(language: DocumentLanguage) {
  return (parts: TemplateStringsArray, ...values: unknown[]): string => {
    const key = parts.join("{x}");
    const label = documentLabel(key, language);
    if (label === key) return parts.map((part, index) => documentLabel(part, language) +
      (index < values.length ? String(values[index]) : "")).join("");
    let i = 0;
    return label.replace(/\{x\}/g, () => String(values[i++]));
  };
}
export function documentTemplate(parts: TemplateStringsArray, ...values: unknown[]): string {
  return documentTemplateFor(getDocumentLanguage())(parts, ...values);
}
