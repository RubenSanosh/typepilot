declare module '*.css';
declare module '*.svg';
declare module '*.png';
declare module '*.md?raw' {
  const content: string;
  export default content;
}

interface ChromeMessageListener {
  (message: unknown, sender: unknown, sendResponse: (response?: unknown) => void): void | boolean;
}

interface ChromeDebuggee {
  tabId?: number;
  extensionId?: string;
  targetId?: string;
}

interface ChromeTab {
  id?: number;
  windowId?: number;
  url?: string;
  title?: string;
}

interface ChromeApi {
  runtime: {
    onMessage: {
      addListener(listener: ChromeMessageListener): void;
      removeListener(listener: ChromeMessageListener): void;
    };
    sendMessage(message: unknown): Promise<unknown>;
  };
  commands: {
    onCommand: {
      addListener(listener: (command: string, tab?: ChromeTab) => void): void;
    };
  };
  tabs: {
    query(query: { active: boolean; currentWindow: boolean }): Promise<ChromeTab[]>;
    get(tabId: number): Promise<ChromeTab>;
    update(tabId: number, props: { active?: boolean }): Promise<ChromeTab>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
  };
  debugger: {
    attach(target: ChromeDebuggee, requiredVersion: string): Promise<void>;
    detach(target: ChromeDebuggee): Promise<void>;
    sendCommand(
      target: ChromeDebuggee,
      method: string,
      commandParams?: object,
    ): Promise<unknown>;
    onDetach: {
      addListener(listener: (source: ChromeDebuggee, reason: string) => void): void;
    };
    onEvent: {
      addListener(
        listener: (source: ChromeDebuggee, method: string, params?: object) => void,
      ): void;
    };
  };
  storage: {
    local: {
      get(keys?: string[] | string | Record<string, unknown> | null): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
      remove(keys: string[] | string): Promise<void>;
    };
  };
  windows: {
    create(data: { url?: string; type?: string; focused?: boolean }): Promise<unknown>;
    update(windowId: number, data: { focused?: boolean }): Promise<unknown>;
  };
}

declare const chrome: ChromeApi;
