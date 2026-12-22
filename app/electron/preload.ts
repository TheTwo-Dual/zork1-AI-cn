import { contextBridge, ipcRenderer } from 'electron';

type SnapshotHandler = (snapshot: any) => void;
type ErrorHandler = (message: string) => void;
type NluStatusHandler = (status: any) => void;

let snapshotHandler: ((_event: unknown, snapshot: any) => void) | null = null;
let errorHandler: ((_event: unknown, message: string) => void) | null = null;
let nluStatusHandler: ((_event: unknown, status: any) => void) | null = null;

contextBridge.exposeInMainWorld('api', {
  startGame: () => ipcRenderer.invoke('game:start'),
  restartGame: () => ipcRenderer.invoke('game:restart'),
  sendCommand: (utterance: string) => ipcRenderer.invoke('game:command', utterance),
  diagnoseCommand: (utterance: string) => ipcRenderer.invoke('game:diagnose', utterance),
  nluChat: (utterance: string, history: any[]) =>
    ipcRenderer.invoke('nlu:chat', utterance, history),
  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: (config: any) => ipcRenderer.invoke('config:set', config),
  importModel: () => ipcRenderer.invoke('model:import'),
  modelStatus: () => ipcRenderer.invoke('model:status'),
  testLlm: () => ipcRenderer.invoke('llm:test'),
  testNlu: () => ipcRenderer.invoke('nlu:test'),
  nluStatus: () => ipcRenderer.invoke('nlu:status'),
  inventory: () => ipcRenderer.invoke('game:inventory'),
  listSaves: () => ipcRenderer.invoke('saves:list'),
  respondSpecial: (response: any) => ipcRenderer.invoke('special:respond', response),
  deleteSave: (slotId: string) => ipcRenderer.invoke('saves:delete', slotId),
  onNluStatus: (handler: NluStatusHandler) => {
    if (nluStatusHandler) ipcRenderer.removeListener('nlu:status', nluStatusHandler);
    nluStatusHandler = (_event, status) => handler(status);
    ipcRenderer.on('nlu:status', nluStatusHandler);
  },
  offNluStatus: () => {
    if (nluStatusHandler) {
      ipcRenderer.removeListener('nlu:status', nluStatusHandler);
      nluStatusHandler = null;
    }
  },
  relaunchApp: () => ipcRenderer.invoke('app:relaunch'),
  appVersion: () => ipcRenderer.invoke('app:version'),
  openReleases: () => ipcRenderer.invoke('app:releases'),
  quitApp: () => ipcRenderer.invoke('app:quit'),
  openAiConsole: () => ipcRenderer.invoke('ai-console:open'),
  reloadTranslation: () => ipcRenderer.invoke('translation:reload'),
  translateTerm: (term: string) => ipcRenderer.invoke('translation:term', term),
  onSnapshot: (handler: SnapshotHandler) => {
    if (snapshotHandler) ipcRenderer.removeListener('game:snapshot', snapshotHandler);
    snapshotHandler = (_event, snapshot) => handler(snapshot);
    ipcRenderer.on('game:snapshot', snapshotHandler);
  },
  offSnapshot: () => {
    if (snapshotHandler) {
      ipcRenderer.removeListener('game:snapshot', snapshotHandler);
      snapshotHandler = null;
    }
  },
  onError: (handler: ErrorHandler) => {
    if (errorHandler) ipcRenderer.removeListener('game:error', errorHandler);
    errorHandler = (_event, message) => handler(message);
    ipcRenderer.on('game:error', errorHandler);
  },
  offError: () => {
    if (errorHandler) {
      ipcRenderer.removeListener('game:error', errorHandler);
      errorHandler = null;
    }
  },
});
