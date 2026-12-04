import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Safe console logger redirector to prevent WebAssembly system diagnostic outputs from false-triggering browser-error catchers
const rawConsoleError = console.error;
const rawConsoleWarn = console.warn;

function hasWasmDiagnosticKeywords(msg: any): boolean {
  if (typeof msg === 'string') {
    const low = msg.toLowerCase();
    return low.includes('xnnpack') || 
           low.includes('tensorflow') || 
           low.includes('tflite') || 
           low.includes('delegate') || 
           low.includes('wasm') ||
           low.trim().startsWith('info:');
  }
  return false;
}

console.error = function(...args: any[]) {
  if (args.some(arg => hasWasmDiagnosticKeywords(arg))) {
    console.log('[Sanitized WASM Log]:', ...args);
    return;
  }
  rawConsoleError.apply(console, args);
};

console.warn = function(...args: any[]) {
  if (args.some(arg => hasWasmDiagnosticKeywords(arg))) {
    console.log('[Sanitized WASM Warning]:', ...args);
    return;
  }
  rawConsoleWarn.apply(console, args);
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
