import cronstrue from 'cronstrue/i18n';
import { isValidCron } from 'cron-validator';

const LANG: Record<string, string> = {
  zh: 'zh_CN',
  'zh-CN': 'zh_CN',
  en: 'en',
  fr: 'fr',
  es: 'es',
  de: 'de',
  ja: 'ja',
  pt: 'pt_PT',
  nl: 'nl',
  ru: 'ru'
};

const getLanguage = (): string => {
  const lang = localStorage.getItem('lang') || 'zh';
  return LANG[lang] || 'zh_CN';
};

export function explainCrontab(expr: string): string {
  return cronstrue.toString(expr, { locale: getLanguage() });
}

export function validateCrontab(expr: string): boolean {
  return isValidCron(expr, { seconds: false, allowBlankDay: true });
}

export function main(input: string): string {
  if (!input?.trim()) return '';

  return input
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      if (!validateCrontab(trimmed)) {
        return `无效的 Cron 表达式："${trimmed}"（标准格式为 5 段：分 时 日 月 周）`;
      }
      return explainCrontab(trimmed);
    })
    .join('\n');
}
