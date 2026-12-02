import React, { createContext, useCallback, useContext, useRef } from 'react';

interface IncomingContextValue {
  setIncomingFiles: (files: File[]) => void;
  consumeIncomingFiles: () => File[];
  setIncomingText: (text: string) => void;
  consumeIncomingText: () => string | null;
}

const IncomingFileContext = createContext<IncomingContextValue>({
  setIncomingFiles: () => {},
  consumeIncomingFiles: () => [],
  setIncomingText: () => {},
  consumeIncomingText: () => null
});

export function IncomingFileProvider({
  children
}: {
  children: React.ReactNode;
}) {
  const filesRef = useRef<File[]>([]);
  const textRef = useRef<string | null>(null);

  const setIncomingFiles = useCallback((files: File[]) => {
    filesRef.current = files;
    textRef.current = null;
  }, []);

  const consumeIncomingFiles = useCallback(() => {
    const current = filesRef.current;
    filesRef.current = [];
    return current;
  }, []);

  const setIncomingText = useCallback((text: string) => {
    textRef.current = text;
    filesRef.current = [];
  }, []);

  const consumeIncomingText = useCallback(() => {
    const current = textRef.current;
    textRef.current = null;
    return current;
  }, []);

  return (
    <IncomingFileContext.Provider
      value={{
        setIncomingFiles,
        consumeIncomingFiles,
        setIncomingText,
        consumeIncomingText
      }}
    >
      {children}
    </IncomingFileContext.Provider>
  );
}

export function useIncomingFile() {
  return useContext(IncomingFileContext);
}
