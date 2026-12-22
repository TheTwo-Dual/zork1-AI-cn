import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type {
  AppConfig,
  CommandDiagnostics,
  CommandResponse,
  DiagnosticsFinal,
  GameLine,
  GameSnapshot,
  InventoryItem,
  NluStatus,
  SaveSlot,
  SpecialResponse,
} from './types';
import { trimMessages } from './message-limit';
import {
  clearMap,
  directionFromCommand,
  findRoomId,
  isDisorientingLoop,
  loadMap,
  recordBlockedMove,
  recordVisit,
  saveMap,
  setRoomDescription,
  type MapState,
  type MoveDirection,
} from './map';
import { MapModal } from './components/MapModal';
import { InventoryDrawer } from './components/InventoryDrawer';
import { SaveSlotsModal } from './components/SaveSlotsModal';
import { HelpModal } from './components/HelpModal';
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  SHORTCUT_ITEMS,
  SHORTCUT_LABELS,
  formatShortcut,
  shortcutFromKeyboardEvent,
  shortcutMatches,
  type ShortcutAction,
} from '../shared/shortcuts';
import { DiagnosticsPanel } from './components/DiagnosticsPanel';
import { useFocusTrap } from './useFocusTrap';
import { COMMAND_NAMES } from './commands';

const DEFAULT_CONFIG: AppConfig = {
  llm: {
    enabled: true,
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5:7b-instruct',
    modelPath: '',
    apiKey: '',
    temperature: 0.2,
    timeoutMs: 60000,
  },
  nlu: {
    backend: 'rules',
    local: {
      enabled: false,
      baseUrl: 'http://127.0.0.1:8080/v1',
      model: 'qwen3-0.6b',
      modelPath: '',
      apiKey: '',
      temperature: 0.1,
      timeoutMs: 12000,
    },
    cloud: {
      enabled: false,
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      modelPath: '',
      apiKey: '',
      temperature: 0.2,
      timeoutMs: 30000,
    },
    freeChat: false,
    maxTokens: 512,
  },
  translation: {
    mode: 'tm',
    showOriginal: false,
  },
  ui: {
    fontSize: 16,
    theme: 'dark',
    autoSaveOnQuit: true,
    shortcuts: DEFAULT_SHORTCUTS,
  },
};

type Role = 'user' | 'game' | 'system' | 'assistant';

interface Message {
  id: number;
  role: Role;
  text: string;
  original?: string;
  translated?: boolean;
  style?: string;
}

const HIDDEN_PREFIXES = [
  'ZORK I: The Great Underground Empire',
  'Infocom interactive fiction',
  'Copyright (c) 1981',
  'ZORK is a registered trademark',
  'Release 1 / Serial number',
];

const GUIDE_LINES = [
  '指令指引：',
  '输入「看」观察四周；输入「北」「南」「东」「西」移动。',
  '输入「地图」查看已探索地图，可拖动，点击记录点看场景；输入「物品栏」查看携带物。',
  '输入「存档」「读档」管理进度；输入「帮助」查看全部指令与快捷键。',
];

function roomDescription(lines: GameLine[], room: string): string | undefined {
  const visible = lines
    .filter((line) => line.style !== 'input')
    .map((line) => (line.text ?? '').trim())
    .filter(
      (text) =>
        text && text !== '>' && !HIDDEN_PREFIXES.some((prefix) => text.startsWith(prefix))
    );
  const start = visible.findIndex((text) => text === room || text.startsWith(`${room} `));
  if (start < 0) return undefined;
  const description: string[] = [];
  for (let index = start + 1; index < visible.length; index += 1) {
    const text = visible[index];
    if (!text) {
      if (description.length) break;
      continue;
    }
    if (text.startsWith('>')) break;
    description.push(text);
    if (description.length >= 4) break;
  }
  return description.join('\n') || undefined;
}

function ThemeIcon({ theme }: { theme: 'dark' | 'light' }) {
  if (theme === 'dark') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M20 15.2A8.5 8.5 0 0 1 8.8 4 8.5 8.5 0 1 0 20 15.2Z" />
    </svg>
  );
}

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [status, setStatus] = useState({ room: '', score: 0, turns: 0 });
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'basic' | 'model' | 'shortcuts'>('basic');
  const [draft, setDraft] = useState<AppConfig>(DEFAULT_CONFIG);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [recordingShortcut, setRecordingShortcut] = useState<ShortcutAction | null>(null);
  const [shortcutError, setShortcutError] = useState('');
  const [exited, setExited] = useState(false);
  const [nluStatus, setNluStatus] = useState<NluStatus | null>(null);
  const [introVisible, setIntroVisible] = useState(true);
  const [map, setMap] = useState<MapState>(() => loadMap());
  const [mapOpen, setMapOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [diagnostics, setDiagnostics] = useState<CommandDiagnostics | null>(null);
  const [diagnosticsFinal, setDiagnosticsFinal] = useState<DiagnosticsFinal | null>(null);
  const [diagnosticsQuery, setDiagnosticsQuery] = useState('');
  const [diagnosticsBusy, setDiagnosticsBusy] = useState(false);
  const [diagnosticsError, setDiagnosticsError] = useState('');
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState('');
  const [inventoryMessage, setInventoryMessage] = useState('');
  const [inventorySelected, setInventorySelected] = useState<string | null>(null);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveMode, setSaveMode] = useState<'save' | 'restore'>('save');
  const [saveSlots, setSaveSlots] = useState<SaveSlot[]>([]);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [appVersion, setAppVersion] = useState('');
  const messageId = useRef(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const settingsWasOpen = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const exitedRef = useRef(false);
  const lastWarning = useRef('');
  const specialRef = useRef<string | null>(null);
  const pendingMove = useRef<{
    from: string;
    fromId: string;
    fromSource: string;
    fromObject?: number;
    direction: MoveDirection;
  } | null>(null);
  const lastRoom = useRef('');
  const lastRoomSource = useRef('');
  const lastRoomObject = useRef<number | undefined>(undefined);
  const mapRef = useRef(map);
  const historyRef = useRef<string[]>([]);
  const historyIndex = useRef(-1);
  const historyDraft = useRef('');
  const inventoryLoaded = useRef(false);
  const inventoryDirty = useRef(true);
  const guideShown = useRef(false);
  const disorientationKey = useRef<Set<string>>(new Set());
  const busyToken = useRef(0);
  const diagnosticsToken = useRef(0);

  useFocusTrap(settingsOpen, settingsRef);

  useEffect(() => {
    void window.api
      .appVersion()
      .then((version) => setAppVersion(/^\d+\.\d+\.\d+$/.test(version) ? `${version}.0` : version))
      .catch(() => undefined);
  }, []);

  const append = (role: Role, text: string, extra: Partial<Message> = {}) => {
    setMessages((previous) =>
      trimMessages([...previous, { id: messageId.current++, role, text, ...extra }])
    );
  };

  const showWarning = (warning?: string) => {
    if (!warning) return;
    const key = warning.replace(/暂不可用|未连接/g, '不可用');
    if (key === lastWarning.current) return;
    lastWarning.current = key;
    append('system', warning);
  };

  async function refreshSaves() {
    try {
      setSaveSlots(await window.api.listSaves());
    } catch (error) {
      setSaveError(`读取存档列表失败：${(error as Error).message}`);
    }
  }

  const handleSnapshot = (snapshot: GameSnapshot) => {
    const next: Message[] = [];
    const description = snapshot.room
      ? roomDescription(snapshot.lines as GameLine[], snapshot.room)
      : undefined;
    let lastBlank = false;
    for (const line of snapshot.lines as GameLine[]) {
      if (line.style === 'input') continue;
      const text = line.text ?? '';
      if (text.trim() === '>') continue;
      if (HIDDEN_PREFIXES.some((prefix) => text.startsWith(prefix))) continue;
      if (!text.trim()) {
        if (!lastBlank) {
          next.push({ id: messageId.current++, role: 'game', text: '' });
          lastBlank = true;
        }
        continue;
      }
      lastBlank = false;
      next.push({
        id: messageId.current++,
        role: 'game',
        text,
        original: line.original,
        translated: line.translated,
        style: text.trim() === snapshot.room ? 'room-title' : line.style,
      });
    }

    if (snapshot.reset) {
      if (!guideShown.current) {
        guideShown.current = true;
        for (const text of GUIDE_LINES) {
          next.push({ id: messageId.current++, role: 'system', text });
        }
      }
      setMessages(trimMessages(next));
      setExited(false);
      pendingMove.current = null;
      disorientationKey.current.clear();
      inventoryLoaded.current = false;
      inventoryDirty.current = true;
      if (snapshot.room) {
        setMap((previous) =>
          recordVisit(
            previous,
            snapshot.room,
            undefined,
            undefined,
            description,
            undefined,
            snapshot.roomOriginal,
            snapshot.roomObject
          )
        );
      }
    } else if (next.length) {
      setMessages((previous) => trimMessages([...previous, ...next]));
    }

    busyToken.current += 1;
    setBusy(false);
    lastRoom.current = snapshot.room;
    lastRoomSource.current = snapshot.roomOriginal || '';
    lastRoomObject.current = snapshot.roomObject;
    setStatus({
      room: snapshot.room,
      score: snapshot.score,
      turns: snapshot.turns,
    });

    if (!snapshot.reset && snapshot.room) {
      const move = pendingMove.current;
      const objectChanged =
        move &&
        move.fromObject !== undefined &&
        snapshot.roomObject !== undefined &&
        snapshot.roomObject !== move.fromObject;
      const sameRoom =
        move &&
        !objectChanged &&
        snapshot.room === move.from &&
        (!snapshot.roomOriginal ||
          !move.fromSource ||
          snapshot.roomOriginal === move.fromSource);
      const blockedResponse =
        sameRoom &&
        snapshot.lines.some((line) =>
          /不能往|无法穿越|无法通过|过不去|挡住了|钉死|太窄|够不着|can't go|cannot go|impenetrable|too narrow|blocked/i.test(
            `${line.text} ${line.original || ''}`
          )
        );
      const moved =
        move &&
        !blockedResponse &&
        (objectChanged ||
          snapshot.room !== move.from ||
          (snapshot.roomOriginal && move.fromSource && snapshot.roomOriginal !== move.fromSource) ||
          Boolean(description) ||
          snapshot.lines.some((line) => line.text?.trim() === snapshot.room));
      if (move && moved) {
        const targetId = findRoomId(mapRef.current, snapshot.room, snapshot.roomObject);
        const disoriented = Boolean(
          targetId &&
            isDisorientingLoop(mapRef.current, move.fromId, targetId, move.direction)
        );
        setMap((previous) =>
          recordVisit(
            previous,
            snapshot.room,
            move.from,
            move.direction,
            description,
            move.fromId,
            snapshot.roomOriginal,
            snapshot.roomObject
          )
        );
        if (disoriented && targetId) {
          const key = `${move.fromId}->${targetId}:${move.direction}`;
          if (!disorientationKey.current.has(key)) {
            disorientationKey.current.add(key);
            append('system', '你有点迷失方向。');
          }
        }
        pendingMove.current = null;
      } else {
        setMap((previous) => {
          const known = Object.values(previous.rooms).some(
            (room) => room.name === snapshot.room
          );
          if (!known) {
            return recordVisit(
              previous,
              snapshot.room,
              undefined,
              undefined,
              description,
              undefined,
              snapshot.roomOriginal,
              snapshot.roomObject
            );
          }
          return description
            ? setRoomDescription(previous, snapshot.room, description)
            : previous;
        });
        if (move && snapshot.input) {
          setMap((previous) =>
            recordBlockedMove(previous, move.from, move.direction, move.fromId)
          );
          pendingMove.current = null;
        }
      }
    }

    if (snapshot.exited && !exitedRef.current) {
      exitedRef.current = true;
      setExited(true);
      append('system', '游戏结束。点击“新游戏”重新开始。');
    }

    if (snapshot.special) {
      const key = `${snapshot.special.filemode}:${snapshot.special.filetype}:${snapshot.special.gameid}`;
      if (specialRef.current !== key) {
        specialRef.current = key;
        setSaveMode(snapshot.special.filemode === 'write' ? 'save' : 'restore');
        setSaveError('');
        setMapOpen(false);
        setHelpOpen(false);
        setDiagnosticsOpen(false);
        setInventoryOpen(false);
        setSettingsOpen(false);
        setSaveModalOpen(true);
        void refreshSaves();
      }
    } else if (specialRef.current) {
      specialRef.current = null;
      setSaveModalOpen(false);
    }
  };

  useEffect(() => {
    window.api.onSnapshot(handleSnapshot);
    window.api.onError((message) => append('system', `游戏错误：${message}`));
    window.api.onNluStatus((next) => setNluStatus(next));
    window.api
      .getConfig()
      .then((loaded) => {
        setConfig(loaded);
        setDraft(loaded);
        void window.api.nluStatus().then(setNluStatus).catch(() => undefined);
      })
      .catch(() => undefined);
    window.api
      .startGame()
      .then((info) => {
        void window.api.nluStatus().then(setNluStatus).catch(() => undefined);
        if (info.tmSize === 0) {
          append(
            'system',
            '翻译记忆为空：当前会显示英文原文。请先翻译 translation/ 下的 CSV，生成 tm.json 后重新启动。'
          );
        }
      })
      .catch((error) => append('system', `启动失败：${(error as Error).message}`));

    return () => {
      window.api.offSnapshot();
      window.api.offError();
      window.api.offNluStatus();
    };
  }, []);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages, busy]);

  useEffect(() => {
    const fontSize = settingsOpen ? draft.ui.fontSize : config.ui.fontSize;
    document.documentElement.style.setProperty('--game-font-size', `${fontSize}px`);
  }, [config.ui.fontSize, draft.ui.fontSize, settingsOpen]);

  useEffect(() => {
    const theme = settingsOpen ? draft.ui.theme : config.ui.theme;
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [config.ui.theme, draft.ui.theme, settingsOpen]);

  useEffect(() => {
    if (!introVisible) return;
    let fallback = 0;
    let done = false;
    const dismiss = () => {
      if (done) return;
      done = true;
      window.clearTimeout(fallback);
      setIntroVisible(false);
      inputRef.current?.focus();
    };
    window.addEventListener('pointerdown', dismiss, { once: true });
    window.addEventListener('keydown', dismiss, { once: true });
    // Never let a missed input event leave an invisible overlay blocking the game.
    fallback = window.setTimeout(dismiss, 8000);
    return () => {
      window.clearTimeout(fallback);
      window.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('keydown', dismiss);
    };
  }, [introVisible]);

  useEffect(() => {
    const panelOpen =
      mapOpen || helpOpen || diagnosticsOpen || inventoryOpen || settingsOpen || saveModalOpen;
    if (!introVisible && !busy && !exited && !panelOpen) {
      inputRef.current?.focus();
    }
  }, [
    introVisible,
    busy,
    exited,
    mapOpen,
    helpOpen,
    diagnosticsOpen,
    inventoryOpen,
    settingsOpen,
    saveModalOpen,
  ]);

  useEffect(() => {
    if (settingsOpen && !settingsWasOpen.current) {
      setDraft(config);
      setTestResult(null);
    }
    if (!settingsOpen) {
      setRecordingShortcut(null);
      setShortcutError('');
    }
    settingsWasOpen.current = settingsOpen;
  }, [settingsOpen, config]);

  useEffect(() => {
    if (!recordingShortcut) return;
    const onCapture = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') {
        setRecordingShortcut(null);
        setShortcutError('');
        return;
      }
      if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        setShortcutError('请使用 Ctrl/Cmd 或 Alt 组合键。');
        return;
      }
      const shortcut = shortcutFromKeyboardEvent(event);
      if (!shortcut) {
        setShortcutError('这个键不能用作快捷键，请换一个。');
        return;
      }
      const conflict = SHORTCUT_ACTIONS.find(
        (action) => action !== recordingShortcut && draft.ui.shortcuts[action] === shortcut
      );
      if (conflict) {
        setShortcutError(`与「${SHORTCUT_LABELS[conflict]}」冲突，请换一个组合。`);
        return;
      }
      setDraft((current) => ({
        ...current,
        ui: {
          ...current.ui,
          shortcuts: { ...current.ui.shortcuts, [recordingShortcut]: shortcut },
        },
      }));
      setRecordingShortcut(null);
      setShortcutError('');
    };
    window.addEventListener('keydown', onCapture, true);
    return () => window.removeEventListener('keydown', onCapture, true);
  }, [recordingShortcut, draft.ui.shortcuts]);

  useEffect(() => {
    mapRef.current = map;
    saveMap(map);
  }, [map]);

  function closeSoftPanels() {
    setMapOpen(false);
    setHelpOpen(false);
    setDiagnosticsOpen(false);
    setInventoryOpen(false);
    setSettingsOpen(false);
  }

  function closeAllPanels() {
    closeSoftPanels();
    if (saveModalOpen) void respondSpecial({ action: 'cancel' });
  }

  function showGuide() {
    for (const line of GUIDE_LINES) append('system', line);
  }

  async function refreshDiagnostics(text: string) {
    const query = text.trim();
    if (!query) {
      setDiagnosticsError('请输入要诊断的中文命令。');
      return;
    }
    const token = ++diagnosticsToken.current;
    setDiagnosticsBusy(true);
    setDiagnosticsError('');
    try {
      const result = await window.api.diagnoseCommand(query);
      if (token !== diagnosticsToken.current) return;
      if (!result.ok || !result.diagnostics) {
        setDiagnosticsError(result.error || '解析诊断失败。');
        return;
      }
      setDiagnostics(result.diagnostics);
      setDiagnosticsFinal({
        command: result.diagnostics.rule?.command ?? null,
        source: result.diagnostics.rule?.source ?? 'rules',
        confidence: result.diagnostics.rule?.confidence,
        clarify: result.diagnostics.rule?.clarify ?? null,
      });
    } catch (error) {
      if (token === diagnosticsToken.current) {
        setDiagnosticsError(`解析诊断失败：${(error as Error).message}`);
      }
    } finally {
      if (token === diagnosticsToken.current) setDiagnosticsBusy(false);
    }
  }

  function openDiagnostics() {
    closeSoftPanels();
    setDiagnosticsOpen(true);
    const query = input.trim() || diagnostics?.utterance || '';
    setDiagnosticsQuery(query);
    if (query && (!diagnostics || diagnostics.utterance !== query)) {
      void refreshDiagnostics(query);
    }
  }

  function uiActionFor(text: string): (() => void) | null {
    const key = text.trim().toLowerCase().replace(/[\s。.!！?？]/g, '');
    if (['地图', 'map'].includes(key)) {
      return () => {
        closeSoftPanels();
        setMapOpen(true);
      };
    }
    if (['物品栏', '物品', 'inventory'].includes(key)) {
      return () => {
        closeSoftPanels();
        void openInventory();
      };
    }
    if (['帮助', '快捷键', 'help', '?'].includes(key)) {
      return () => {
        closeSoftPanels();
        setHelpOpen(true);
      };
    }
    if (['设置', 'settings'].includes(key)) {
      return () => {
        closeSoftPanels();
        setSettingsOpen(true);
      };
    }
    if (['诊断', '解析诊断', 'diagnostics', 'debug'].includes(key)) return openDiagnostics;
    if (['新手引导', '引导', 'tutorial', 'guide'].includes(key)) return showGuide;
    if (['新游戏', '重新开始', 'restart'].includes(key)) return () => void newGame();
    if (['关闭', 'close'].includes(key)) return closeAllPanels;
    return null;
  }

  const send = async (text: string) => {
    const utterance = text.trim();
    if (!utterance || busy || exited) return;
    historyRef.current = [...historyRef.current, utterance].slice(-50);
    historyIndex.current = -1;
    historyDraft.current = '';
    const action = uiActionFor(utterance);
    if (action) {
      append('user', utterance);
      setInput('');
      action();
      return;
    }
    const roomBefore = lastRoom.current || status.room;
    const roomIdBefore = mapRef.current.currentRoomId || '';
    const utteranceDirection = directionFromCommand(utterance);
    if (utteranceDirection && roomBefore) {
      pendingMove.current = {
        from: roomBefore,
        fromId: roomIdBefore,
        fromSource: lastRoomSource.current,
        fromObject: lastRoomObject.current,
        direction: utteranceDirection,
      };
    }
    append('user', utterance);
    setInput('');
    setBusy(true);
    const token = ++busyToken.current;
    let awaitingSnapshot = false;
    try {
      const response: CommandResponse = await window.api.sendCommand(utterance);
      if (response.diagnostics) {
        setDiagnostics(response.diagnostics);
        setDiagnosticsFinal({
          command: response.command ?? null,
          source: response.source,
          confidence: response.confidence,
          clarify: response.clarify ?? null,
        });
        setDiagnosticsQuery(utterance);
      }
      if (response.ok) {
        awaitingSnapshot = true;
        if (response.source !== 'rules') lastWarning.current = '';
        const direction = directionFromCommand(response.command) || utteranceDirection;
        if (direction && roomBefore) {
          pendingMove.current = {
            from: roomBefore,
            fromId: roomIdBefore,
            fromSource: lastRoomSource.current,
            direction,
          };
        }
        if (
          /^(take|drop|open|close|put|remove|wear|eat|drink|fill|empty|give|throw|attack|kill|unlock|lock|tie|untie|again)\b/.test(
            response.command || ''
          )
        ) {
          inventoryDirty.current = true;
        }
        showWarning(response.warning);
      } else {
        append(
          'system',
          response.clarify || '我没理解这句话。可以换成更直接的说法，例如：看 / 往北走 / 拿灯笼。'
        );
        showWarning(response.warning);
      }
    } catch (error) {
      append('system', `命令失败：${(error as Error).message}`);
    } finally {
      if (awaitingSnapshot) {
        window.setTimeout(() => {
          if (busyToken.current === token) setBusy(false);
        }, 8000);
      } else {
        setBusy(false);
      }
      inputRef.current?.focus();
    }
  };

  const shortcuts = config.ui.shortcuts ?? DEFAULT_SHORTCUTS;

  function togglePanel(action: ShortcutAction) {
    if (saveModalOpen && action !== 'save' && action !== 'restore') return;
    if (settingsBusy && settingsOpen) return;
    switch (action) {
      case 'map':
        if (mapOpen) {
          setMapOpen(false);
          return;
        }
        closeSoftPanels();
        setMapOpen(true);
        return;
      case 'inventory':
        if (settingsOpen) return;
        if (inventoryOpen) {
          setInventoryOpen(false);
          return;
        }
        void openInventory();
        return;
      case 'save':
      case 'restore':
        if (saveModalOpen) {
          if (saveMode === action) void respondSpecial({ action: 'cancel' });
          return;
        }
        if (settingsOpen || inventoryOpen || mapOpen || helpOpen || diagnosticsOpen) return;
        void send(action === 'save' ? '存档' : '读档');
        return;
      case 'settings':
        if (settingsOpen) {
          if (!settingsBusy) setSettingsOpen(false);
          return;
        }
        closeSoftPanels();
        setSettingsOpen(true);
        return;
      case 'help':
        if (helpOpen) {
          setHelpOpen(false);
          return;
        }
        closeSoftPanels();
        setHelpOpen(true);
        return;
      case 'diagnostics':
        if (diagnosticsOpen) {
          setDiagnosticsOpen(false);
          return;
        }
        openDiagnostics();
        return;
    }
  }

  async function loadInventory(force = false) {
    if (exitedRef.current || busy) return;
    if (!force && inventoryLoaded.current && !inventoryDirty.current) return;
    setInventoryLoading(true);
    setInventoryError('');
    setInventoryMessage('');
    try {
      const result = await window.api.inventory();
      if (!result.ok) {
        setInventoryError(result.error || '读取物品栏失败。');
        return;
      }
      setInventoryItems(result.items);
      setInventoryMessage(result.message || '');
      setInventorySelected((current) =>
        result.items.some((item) => item.id === current)
          ? current
          : (result.items[0]?.id ?? null)
      );
      inventoryLoaded.current = true;
      inventoryDirty.current = false;
    } catch (error) {
      setInventoryError(`读取物品栏失败：${(error as Error).message}`);
    } finally {
      setInventoryLoading(false);
    }
  }

  async function openInventory() {
    if (exitedRef.current || busy) return;
    closeSoftPanels();
    setInventoryOpen(true);
    await loadInventory();
  }

  useEffect(() => {
    if (busy || !inventoryDirty.current) return;
    void loadInventory(true);
  }, [busy]);

  async function newGame() {
    if (exitedRef.current) {
      await window.api.relaunchApp();
      return;
    }
    try {
      const result = await window.api.restartGame();
      if (!result.ok) {
        append('system', result.error || '现在不能重新开始。');
        return;
      }
      exitedRef.current = false;
      setExited(false);
      append('system', '正在重新开始…');
    } catch (error) {
      append('system', `重新开始失败：${(error as Error).message}`);
    }
  }

  async function respondSpecial(response: SpecialResponse) {
    setSaveBusy(true);
    setSaveError('');
    try {
      const result = await window.api.respondSpecial(response);
      if (!result.ok) {
        setSaveError(result.error || '存档操作失败。');
        return;
      }
      setSaveModalOpen(false);
      specialRef.current = null;
      if (response.action === 'save') {
        append('system', `已保存到「${response.name}」。`);
        window.setTimeout(() => void refreshSaves(), 700);
      } else if (response.action === 'restore') {
        append('system', '正在读取存档…');
        inventoryDirty.current = true;
      }
    } catch (error) {
      setSaveError(`存档操作失败：${(error as Error).message}`);
    } finally {
      setSaveBusy(false);
    }
  }

  function saveGame(name: string, slotId?: string) {
    void respondSpecial({ action: 'save', name, slotId });
  }

  function restoreGame(slotId: string) {
    void respondSpecial({ action: 'restore', slotId });
  }

  async function deleteSave(slotId: string) {
    setSaveBusy(true);
    setSaveError('');
    try {
      const result = await window.api.deleteSave(slotId);
      if (!result.ok) {
        setSaveError(result.error || '删除存档失败。');
        return;
      }
      await refreshSaves();
    } catch (error) {
      setSaveError(`删除存档失败：${(error as Error).message}`);
    } finally {
      setSaveBusy(false);
    }
  }

  function clearExploredMap() {
    if (!window.confirm('清除已探索地图？存档不会受到影响。')) return;
    const next = clearMap();
    setMap(
      status.room
        ? recordVisit(
            next,
            status.room,
            undefined,
            undefined,
            undefined,
            undefined,
            lastRoomSource.current,
            lastRoomObject.current
          )
        : next
    );
    append('system', '已清除已探索地图。');
  }

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (
      event.key === 'Tab' &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      const query = input.trim();
      if (!query) return;
      const match = COMMAND_NAMES.find((command) => command.startsWith(query));
      if (!match) return;
      event.preventDefault();
      historyIndex.current = -1;
      setInput(match);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!historyRef.current.length) return;
      if (historyIndex.current === -1) {
        historyDraft.current = input;
        historyIndex.current = historyRef.current.length - 1;
      } else {
        historyIndex.current = Math.max(0, historyIndex.current - 1);
      }
      setInput(historyRef.current[historyIndex.current]);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (historyIndex.current === -1) return;
      if (historyIndex.current < historyRef.current.length - 1) {
        historyIndex.current += 1;
        setInput(historyRef.current[historyIndex.current]);
      } else {
        historyIndex.current = -1;
        setInput(historyDraft.current);
      }
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (introVisible) return;
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable === true;
      if (recordingShortcut) return;

      if (shortcutMatches(event, shortcuts.diagnostics)) {
        event.preventDefault();
        togglePanel('diagnostics');
        return;
      }
      if (shortcutMatches(event, shortcuts.map)) {
        event.preventDefault();
        togglePanel('map');
        return;
      }
      if (shortcutMatches(event, shortcuts.inventory)) {
        event.preventDefault();
        togglePanel('inventory');
        return;
      }
      if (shortcutMatches(event, shortcuts.save)) {
        event.preventDefault();
        togglePanel('save');
        return;
      }
      if (shortcutMatches(event, shortcuts.restore)) {
        event.preventDefault();
        togglePanel('restore');
        return;
      }
      if (shortcutMatches(event, shortcuts.settings)) {
        event.preventDefault();
        togglePanel('settings');
        return;
      }
      if (shortcutMatches(event, shortcuts.help) || event.key === 'F1') {
        event.preventDefault();
        togglePanel('help');
        return;
      }
      if (!typing && event.key === '?') {
        event.preventDefault();
        togglePanel('help');
        return;
      }
      if (event.key === 'Escape') {
        if (saveModalOpen) {
          void respondSpecial({ action: 'cancel' });
          return;
        }
        if (inventoryOpen) {
          setInventoryOpen(false);
          return;
        }
        if (mapOpen) {
          setMapOpen(false);
          return;
        }
        if (helpOpen) {
          setHelpOpen(false);
          return;
        }
        if (diagnosticsOpen) {
          setDiagnosticsOpen(false);
          return;
        }
        if (settingsOpen) setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    introVisible,
    saveModalOpen,
    inventoryOpen,
    mapOpen,
    helpOpen,
    diagnosticsOpen,
    settingsOpen,
    settingsBusy,
    saveMode,
    recordingShortcut,
    shortcuts,
    busy,
    exited,
    send,
  ]);

  const importModel = async () => {
    setTestResult('正在打开模型文件…');
    try {
      const result = await window.api.importModel();
      if (result.canceled) {
        setTestResult(null);
        return;
      }
      if (!result.ok || !result.path) {
        setTestResult(result.error || '导入模型失败。');
        return;
      }
      const name = result.name || '本地模型';
      setDraft((current) => ({
        ...current,
        nlu: {
          ...current.nlu,
          backend: 'local',
          local: {
            ...current.nlu.local,
            enabled: true,
            modelPath: result.path!,
            model: name.replace(/\.gguf$/i, ''),
          },
        },
      }));
      setTestResult(`已选择 ${name}，点击“保存”后加载。`);
    } catch (error) {
      setTestResult(`导入模型失败：${(error as Error).message}`);
    }
  };

  const toggleTheme = () => {
    const theme: 'dark' | 'light' = config.ui.theme === 'dark' ? 'light' : 'dark';
    const next = { ...config, ui: { ...config.ui, theme } };
    setConfig(next);
    setDraft((current) => ({ ...current, ui: { ...current.ui, theme } }));
    void window.api
      .setConfig(next)
      .then((saved) => setConfig(saved))
      .catch((error) => append('system', `主题保存失败：${(error as Error).message}`));
  };

  const saveSettings = async () => {
    if (settingsBusy) return;
    setSettingsBusy(true);
    setTestResult(draft.nlu.local.modelPath ? '正在保存并加载模型…' : '正在保存…');
    try {
      const saved = await window.api.setConfig(draft);
      setConfig(saved);
      void window.api.nluStatus().then(setNluStatus).catch(() => undefined);
      setSettingsOpen(false);
    } catch (error) {
      setTestResult(`保存失败：${(error as Error).message}`);
    } finally {
      setSettingsBusy(false);
    }
  };

  const testConnection = async () => {
    if (settingsBusy) return;
    setSettingsBusy(true);
    setTestResult(draft.nlu.local.modelPath ? '正在加载模型并测试…' : '测试中…');
    try {
      const saved = await window.api.setConfig(draft);
      setConfig(saved);
      setDraft(saved);
      const result = await window.api.testNlu();
      setTestResult(result.ok ? `连接成功：${result.message}` : `连接失败：${result.message}`);
    } catch (error) {
      setTestResult(`连接失败：${(error as Error).message}`);
    } finally {
      setSettingsBusy(false);
    }
  };

  const setNlu = (patch: Partial<AppConfig['nlu']>) => {
    setDraft((current) => ({ ...current, nlu: { ...current.nlu, ...patch } }));
  };
  const setNluEndpoint = (
    kind: 'local' | 'cloud',
    patch: Partial<AppConfig['nlu']['local']>
  ) => {
    setDraft((current) => ({
      ...current,
      nlu: {
        ...current.nlu,
        [kind]: { ...current.nlu[kind], ...patch },
      },
    }));
  };

  const engineState = nluStatus?.state ?? 'warming';
  const engineLabel =
    !nluStatus
      ? '检测中…'
      : engineState === 'ready'
        ? '模型就绪'
        : engineState === 'warming'
          ? '预热中…'
          : '规则模式';
  const nluDetail = nluStatus?.detail ?? '正在检测理解引擎…';
  const currentSummary = `${status.room || '未知地点'} · ${status.score} 分 · ${status.turns} 步`;
  const saveDefaultName = status.room
    ? `${status.room} · ${new Date().toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })}`
    : '未命名存档';

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          ZORK I<span>地下帝国 · 中文版</span>
        </div>
        <div className="statusbar" aria-label="游戏状态">
          <span className="status-item status-room">{status.room || '未开始'}</span>
          <span className="status-item">{status.score} 分</span>
          <span className="status-item">{status.turns} 步</span>
          <span
            className={`status-item status-engine engine-${engineState}`}
            title={nluDetail}
          >
            {engineLabel}
          </span>
          <button
            type="button"
            className="topbar-settings"
            onClick={() => togglePanel('map')}
            aria-pressed={mapOpen}
            aria-label="打开或关闭地图"
            title={`地图 (${formatShortcut(shortcuts.map)})`}
          >
            地图
          </button>
          <button
            type="button"
            className="topbar-settings"
            onClick={() => togglePanel('inventory')}
            aria-pressed={inventoryOpen}
            aria-label="打开或关闭物品栏"
            title={`物品栏 (${formatShortcut(shortcuts.inventory)})`}
          >
            物品
          </button>
          <button
            type="button"
            className="topbar-settings"
            onClick={() => togglePanel('save')}
            aria-pressed={saveModalOpen && saveMode === 'save'}
            aria-label="打开或关闭存档面板"
            title={`存档 (${formatShortcut(shortcuts.save)})`}
          >
            存档
          </button>
          <button
            type="button"
            className="topbar-settings"
            onClick={() => togglePanel('restore')}
            aria-pressed={saveModalOpen && saveMode === 'restore'}
            aria-label="打开或关闭读档面板"
            title={`读档 (${formatShortcut(shortcuts.restore)})`}
          >
            读档
          </button>
          <button
            type="button"
            className="topbar-settings"
            onClick={() => togglePanel('help')}
            aria-pressed={helpOpen}
            aria-label="打开或关闭帮助"
            title={`帮助 (${formatShortcut(shortcuts.help)})`}
          >
            帮助
          </button>
          <button
            type="button"
            className="topbar-settings"
            onClick={() => togglePanel('diagnostics')}
            aria-pressed={diagnosticsOpen}
            aria-label="打开或关闭解析诊断"
            title={`解析诊断 (${formatShortcut(shortcuts.diagnostics)})`}
          >
            诊断
          </button>
          <button
            type="button"
            className="topbar-theme"
            onClick={toggleTheme}
            aria-label={config.ui.theme === 'dark' ? '切换为白底黑字' : '切换为黑底白字'}
            title={config.ui.theme === 'dark' ? '切换为白底黑字' : '切换为黑底白字'}
          >
            <ThemeIcon theme={config.ui.theme} />
          </button>
          <button
            type="button"
            className="topbar-settings"
            onClick={() => void window.api.openAiConsole()}
            aria-label="打开 AI 试玩控制台"
            title="AI 试玩控制台"
          >
            AI
          </button>
          <button
            type="button"
            className="topbar-settings"
            onClick={() => togglePanel('settings')}
            aria-pressed={settingsOpen}
            aria-label="打开或关闭设置"
            title={`设置 (${formatShortcut(shortcuts.settings)})`}
          >
            设置
          </button>
        </div>
      </header>

      <main className="main">
        <section className="game-panel">
          <div
            className="transcript"
            ref={scrollRef}
            role="log"
            aria-live="polite"
            aria-relevant="additions"
          >
            {messages.map((message) => {
              if (message.role === 'user') {
                return (
                  <div key={message.id} className="user-row">
                    <div className="user-bubble">{message.text}</div>
                  </div>
                );
              }
              if (message.role === 'assistant') {
                return (
                  <div key={message.id} className="assistant-row">
                    <div className="assistant-bubble">{message.text}</div>
                  </div>
                );
              }
              if (message.role === 'system') {
                return (
                  <div key={message.id} className="system-row">
                    {message.text}
                  </div>
                );
              }
              if (!message.text.trim()) {
                return <div key={message.id} className="blank-line" />;
              }
              const untranslated =
                config.translation.mode !== 'off' &&
                !message.translated &&
                /[A-Za-z]/.test(message.text) &&
                message.style !== 'input';
              return (
                <div key={message.id} className={`game-line style-${message.style || 'normal'}`}>
                  <span className="game-text">{message.text}</span>
                  {untranslated && <span className="badge">未翻译</span>}
                  {config.translation.showOriginal &&
                    message.original &&
                    message.original !== message.text && (
                      <span className="original">{message.original}</span>
                    )}
                </div>
              );
            })}
            {busy && (
              <div className="system-row thinking">
                <span className="dot" /> 正在理解…
              </div>
            )}
          </div>

          <form
            className="composer"
            onSubmit={(event) => {
              event.preventDefault();
              void send(input);
            }}
          >
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => {
                setInput(event.target.value);
                historyIndex.current = -1;
              }}
              onKeyDown={handleInputKeyDown}
              aria-label="游戏命令输入"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="send"
              disabled={busy || exited || introVisible}
            />
            <button
              type="submit"
              className="composer-send"
              disabled={busy || exited || introVisible || !input.trim()}
            >
              发送
            </button>
          </form>
          <div className={`composer-hint engine-${engineState}`}>
            {engineState === 'warming'
              ? '正在加载本地模型，首次命令可能稍慢 · 例：看 / 往北走 · 输入「帮助」查看全部指令'
              : engineState === 'unavailable'
                ? '当前为规则模式：模型未连接，常用命令仍可执行 · 例：看 / 往北走 · 输入「帮助」查看全部指令'
                : engineState === 'rules'
                  ? '当前为规则模式：未导入模型 · 例：看 / 往北走 / 拿灯笼 · 输入「帮助」查看全部指令'
                  : '回车执行 · 中文自然语言 · 例：看 / 往北走 · 输入「帮助」查看全部指令'}
          </div>
        </section>
      </main>

      <InventoryDrawer
        open={inventoryOpen}
        items={inventoryItems}
        loading={inventoryLoading}
        error={inventoryError}
        message={inventoryMessage}
        selectedId={inventorySelected}
        showOriginal={config.translation.showOriginal}
        onSelect={setInventorySelected}
        onRefresh={() => void loadInventory(true)}
        onClose={() => setInventoryOpen(false)}
      />

      <SaveSlotsModal
        open={saveModalOpen}
        mode={saveMode}
        slots={saveSlots}
        defaultName={saveDefaultName}
        currentSummary={currentSummary}
        busy={saveBusy}
        error={saveError}
        onSave={saveGame}
        onRestore={restoreGame}
        onDelete={(slotId) => void deleteSave(slotId)}
        onRefresh={() => void refreshSaves()}
        onCancel={() => void respondSpecial({ action: 'cancel' })}
      />

      <MapModal
        open={mapOpen}
        map={map}
        currentRoom={status.room}
        onClear={clearExploredMap}
        onClose={() => setMapOpen(false)}
      />

      <HelpModal open={helpOpen} shortcuts={shortcuts} onClose={() => setHelpOpen(false)} />

      <DiagnosticsPanel
        open={diagnosticsOpen}
        diagnostics={diagnostics}
        final={diagnosticsFinal}
        query={diagnosticsQuery}
        busy={diagnosticsBusy}
        error={diagnosticsError}
        onQueryChange={setDiagnosticsQuery}
        onDiagnose={(value) => void refreshDiagnostics(value)}
        onClose={() => setDiagnosticsOpen(false)}
      />

      {settingsOpen && (
        <div className="modal-backdrop" onClick={() => !settingsBusy && setSettingsOpen(false)}>
          <div
            ref={settingsRef}
            tabIndex={-1}
            className="modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-body">
              <div className="panel-heading settings-heading">
                <h2>设置</h2>
                <button
                  type="button"
                  className="drawer-close"
                  onClick={() => setSettingsOpen(false)}
                  disabled={settingsBusy}
                  aria-label="关闭设置"
                >
                  ×
                </button>
              </div>

            <div className="settings-tabs" role="tablist" aria-label="设置分类">
              {(
                [
                  ['basic', '基础'],
                  ['model', '模型'],
                  ['shortcuts', '快捷键'],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={settingsTab === tab}
                  className={settingsTab === tab ? 'active' : ''}
                  onClick={() => setSettingsTab(tab)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="settings-cards">
              {settingsTab === 'basic' && (
              <section className="settings-card">
                <h3>基础</h3>
                <label>
                  字号：{draft.ui.fontSize} 像素
                  <input
                    type="range"
                    min={13}
                    max={24}
                    value={draft.ui.fontSize}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        ui: { ...draft.ui, fontSize: Number(event.target.value) },
                      })
                    }
                  />
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={draft.ui.autoSaveOnQuit}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        ui: { ...draft.ui, autoSaveOnQuit: event.target.checked },
                      })
                    }
                  />
                  退出时自动存档（覆盖「自动存档」槽）
                </label>
                <label>
                  翻译模式
                  <select
                    value={draft.translation.mode}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        translation: {
                          ...draft.translation,
                          mode: event.target.value as AppConfig['translation']['mode'],
                        },
                      })
                    }
                  >
                    <option value="tm">仅翻译记忆（推荐）</option>
                    <option value="tm+llm">翻译记忆 + 本地模型补译</option>
                    <option value="off">仅英文</option>
                  </select>
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={draft.translation.showOriginal}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        translation: {
                          ...draft.translation,
                          showOriginal: event.target.checked,
                        },
                      })
                    }
                  />
                  同时显示英文原文（物品栏也会显示）
                </label>
                <div className="row">
                  <button
                    type="button"
                    className="modal-inline-button"
                    onClick={() => {
                      setSettingsOpen(false);
                      showGuide();
                    }}
                  >
                    在对话区显示指令指引
                  </button>
                  <button
                    type="button"
                    className="modal-inline-button"
                    onClick={() => {
                      clearExploredMap();
                    }}
                  >
                    清除已探索地图
                  </button>
                </div>
              </section>
              )}

              {settingsTab === 'model' && (
              <section className="settings-card">
                <h3>模型</h3>
                <label>
                  中文命令理解
                  <select
                    value={draft.nlu.backend}
                    onChange={(event) =>
                      setNlu({
                        backend: event.target.value as AppConfig['nlu']['backend'],
                      })
                    }
                  >
                    <option value="rules">仅规则映射（无需模型）</option>
                    <option value="local">导入的本地模型</option>
                    <option value="cloud">云端模型接口（兼容开放协议）</option>
                  </select>
                </label>
                <div className="model-import-row">
                  <button type="button" onClick={() => void importModel()}>
                    导入本地模型
                  </button>
                  <span className="model-import-name">
                    {draft.nlu.local.modelPath
                      ? draft.nlu.local.modelPath.split(/[\\/]/).pop()
                      : '尚未导入模型'}
                  </span>
                </div>
                {draft.nlu.local.modelPath && (
                  <p className="modal-note model-path">{draft.nlu.local.modelPath}</p>
                )}
                <p className={`model-status state-${nluStatus?.state ?? 'warming'}`}>
                  {nluStatus?.detail || '保存后会在本机加载模型。'}
                </p>
                <p className="modal-note">
                  模型由应用内置的推理引擎在本机运行，不上传文件，也不需要填写服务地址。
                  导入后点击“保存”或“保存并测试”开始加载。
                </p>
                <details className="settings-advanced">
                  <summary>云端接口（可选）</summary>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={draft.nlu.cloud.enabled}
                      onChange={(event) =>
                        setNluEndpoint('cloud', { enabled: event.target.checked })
                      }
                    />
                    启用云端模型
                  </label>
                  <label>
                    云端地址
                    <input
                      value={draft.nlu.cloud.baseUrl}
                      onChange={(event) =>
                        setNluEndpoint('cloud', { baseUrl: event.target.value })
                      }
                      placeholder="例如：https://你的服务地址/v1"
                    />
                  </label>
                  <label>
                    云端模型名
                    <input
                      value={draft.nlu.cloud.model}
                      onChange={(event) =>
                        setNluEndpoint('cloud', { model: event.target.value })
                      }
                      placeholder="例如：模型名称"
                    />
                  </label>
                  <label>
                    云端接口密钥
                    <input
                      type="password"
                      value={draft.nlu.cloud.apiKey}
                      onChange={(event) =>
                        setNluEndpoint('cloud', { apiKey: event.target.value })
                      }
                    />
                  </label>
                  <p className="modal-note">
                    云端模式会把输入发送到所填服务；网络或额度不可用时自动退回规则映射。
                  </p>
                </details>
              </section>
              )}

              {settingsTab === 'shortcuts' && (
              <section className="settings-card">
                <h3>快捷键</h3>
                <dl className="settings-shortcuts">
                  {SHORTCUT_ITEMS.map(({ action, label }) => (
                    <div key={action}>
                      <dt>
                        <kbd>{formatShortcut(draft.ui.shortcuts[action] ?? DEFAULT_SHORTCUTS[action])}</kbd>
                      </dt>
                      <dd>{label}</dd>
                      <button
                        type="button"
                        className="shortcut-edit"
                        onClick={() => {
                          setShortcutError('');
                          setRecordingShortcut(recordingShortcut === action ? null : action);
                        }}
                      >
                        {recordingShortcut === action ? '按下新键…' : '修改'}
                      </button>
                    </div>
                  ))}
                </dl>
                {shortcutError && <p className="shortcut-error">{shortcutError}</p>}
                <p className="modal-note">
                  点击「修改」后按下新的组合键，Esc 取消。同一快捷键可再次按下关闭对应面板。
                </p>
                <button
                  type="button"
                  className="modal-inline-button"
                  onClick={() => {
                    setDraft((current) => ({
                      ...current,
                      ui: { ...current.ui, shortcuts: { ...DEFAULT_SHORTCUTS } },
                    }));
                    setShortcutError('');
                    setRecordingShortcut(null);
                  }}
                >
                  恢复默认快捷键
                </button>
              </section>
              )}
            </div>

            <div className="settings-about">
              当前版本 {appVersion || '3.0.1.0'} · 自动更新尚未启用 ·{' '}
              <button
                type="button"
                className="modal-inline-button"
                onClick={() => void window.api.openReleases()}
              >
                查看发布页
              </button>
              {' · '}
              <button
                type="button"
                className="modal-inline-button"
                onClick={() => void window.api.quitApp()}
              >
                退出应用
              </button>
            </div>

              {testResult && <p className="test-result">{testResult}</p>}
            </div>

            <div className="modal-actions">
              <button disabled={settingsBusy} onClick={() => void testConnection()}>
                {settingsBusy ? '处理中…' : '保存并测试'}
              </button>
              <span className="spacer" />
              <button disabled={settingsBusy} onClick={() => setSettingsOpen(false)}>
                取消
              </button>
              <button
                className="primary"
                disabled={settingsBusy}
                onClick={() => void saveSettings()}
              >
                {settingsBusy ? '保存中…' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}

      {introVisible && (
        <div
          className="intro"
          role="dialog"
          aria-modal="true"
          aria-label="进入游戏"
        >
          <div className="intro-screen">
            <div className="intro-logo" role="img" aria-label="Zork 游戏标志">
              <span className="intro-word">
                <span className="intro-zo">Zo</span>
                <span className="intro-rk">rk</span>
              </span>
              <svg
                className="intro-sword"
                viewBox="0 0 120 240"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M60 3 L71 15 L65 31 L55 31 L49 15 Z" />
                <path d="M54 27 L66 27 L65 56 L55 56 Z" />
                <path d="M8 55 L112 55 L116 59 L112 64 L8 64 L4 59 Z" />
                <path d="M52 64 L68 64 L66 199 L60 231 L54 199 Z" />
              </svg>
            </div>
            <p className="intro-reset">地下帝国 · 中文版</p>
            <p className="intro-hint">按任意键进入游戏</p>
          </div>
        </div>
      )}
    </div>
  );
}
