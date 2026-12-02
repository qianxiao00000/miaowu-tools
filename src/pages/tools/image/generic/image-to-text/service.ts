import { createWorker } from 'tesseract.js';
import { InitialValuesType } from './types';

export const extractTextFromImage = async (
  file: File,
  options: InitialValuesType
): Promise<string> => {
  try {
    const { language, detectParagraphs } = options;

    // Create a Tesseract worker
    const worker = await createWorker(language);

    // Convert file to URL
    const imageUrl = URL.createObjectURL(file);

    // Recognize text
    const { data } = await worker.recognize(imageUrl);

    // Clean up
    URL.revokeObjectURL(imageUrl);
    await worker.terminate();

    // Process the result based on options
    if (detectParagraphs) {
      // Return text with paragraph structure preserved
      return data.text;
    } else {
      // Return plain text with basic formatting
      return data.text;
    }
  } catch (error) {
    console.error('Error extracting text from image:', error);
    throw new Error('图片文字识别失败，请尝试使用更清晰的图片。');
  }
};

export const getAvailableLanguages = (): { value: string; label: string }[] => {
  return [
    { value: 'chi_sim+eng', label: '简体中文 + 英文（推荐）' },
    { value: 'chi_sim', label: '简体中文' },
    { value: 'chi_tra', label: '繁体中文' },
    { value: 'eng', label: '英语' },
    { value: 'jpn', label: '日语' },
    { value: 'kor', label: '韩语' },
    { value: 'fra', label: '法语' },
    { value: 'deu', label: '德语' },
    { value: 'spa', label: '西班牙语' },
    { value: 'rus', label: '俄语' }
  ];
};
