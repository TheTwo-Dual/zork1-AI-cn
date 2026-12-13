import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type {
  AppConfig,
  ChatResponse,
  CommandResponse,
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
  loadMap,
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
import { useFocusTrap } from './useFocusTrap';
import { COMMAND_NAMES } from './commands';

const DEFAULT_CONFIG: AppConfig = {
  llm: {
    enabled: true,
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5:7b-instruct',
    apiKey: '',
    temperature: 0.2,
    timeoutMs: 60000,
  },
  nlu: {
    backend: 'local',
    local: {
      enabled: true,
      baseUrl: 'http://127.0.0.1:8080/v1',
      model: 'qwen3-0.6b',
      apiKey: '',
      temperature: 0.1,
      timeoutMs: 12000,
    },
    cloud: {
      enabled: false,
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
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

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [status, setStatus] = useState({ room: '', score: 0, turns: 0 });
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draft, setDraft] = useState<AppConfig>(DEFAULT_CONFIG);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [exited, setExited] = useState(false);
  const [chatMode, setChatMode] = useState(false);
  const [nluStatus, setNluStatus] = useState<NluStatus | null>(null);
  const [introVisible, setIntroVisible] = useState(true);
  const [introClosing, setIntroClosing] = useState(false);
  const [map, setMap] = useState<MapState>(() => loadMap());
  const [mapOpen, setMapOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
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
  const inputRef = useRef<HTMLInputElement>(null);
  const exitedRef = useRef(false);
  const lastWarning = useRef('');
  const specialRef = useRef<string | null>(null);
  const pendingMove = useRef<{ from: string; direction: MoveDirection } | null>(null);
  const lastRoom = useRef('');
  const historyRef = useRef<string[]>([]);
  const historyIndex = useRef(-1);
  const historyDraft = useRef('');
  const inventoryLoaded = useRef(false);
  const inventoryDirty = useRef(true);
  const guideShown = useRef(false);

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
    if (!warning || warning === lastWarning.current) return;
    lastWarning.current = warning;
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
      inventoryLoaded.current = false;
      inventoryDirty.current = true;
      if (snapshot.room) {
        setMap((previous) =>
          recordVisit(previous, snapshot.room, undefined, undefined, description)
        );
      }
    } else if (next.length) {
      setMessages((previous) => trimMessages([...previous, ...next]));
    }

    lastRoom.current = snapshot.room;
    setStatus({
      room: snapshot.room,
      score: snapshot.score,
      turns: snapshot.turns,
    });

    if (!snapshot.reset && snapshot.room) {
      const move = pendingMove.current;
      if (move && snapshot.room !== move.from) {
        setMap((previous) =>
          recordVisit(previous, snapshot.room, move.from, move.direction, description)
        );
        pendingMove.current = null;
      } else {
        setMap((previous) => {
          if (!previous.rooms[snapshot.room]) {
            return recordVisit(previous, snapshot.room, undefined, undefined, description);
          }
          return description
            ? setRoomDescription(previous, snapshot.room, description)
            : previous;
        });
        if (move && snapshot.input) pendingMove.current = null;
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
        if (!loaded.nlu.freeChat) setChatMode(false);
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
    document.documentElement.style.setProperty('--game-font-size', `${config.ui.fontSize}px`);
  }, [config.ui.fontSize]);

  useEffect(() => {
    const theme = settingsOpen ? draft.ui.theme : config.ui.theme;
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [config.ui.theme, draft.ui.theme, settingsOpen]);

  useEffect(() => {
    if (!introVisible) return;
    let timer = 0;
    let done = false;
    const dismiss = () => {
      if (done) return;
      done = true;
      setIntroClosing(true);
      timer = window.setTimeout(() => {
        setIntroVisible(false);
        setIntroClosing(false);
        inputRef.current?.focus();
      }, 220);
    };
    window.addEventListener('pointerdown', dismiss, { once: true });
    window.addEventListener('keydown', dismiss, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('keydown', dismiss);
    };
  }, [introVisible]);

  useEffect(() => {
    if (settingsOpen) {
      setDraft(config);
      setTestResult(null);
    }
  }, [settingsOpen, config]);

  useEffect(() => {
    saveMap(map);
  }, [map]);

  function closeSoftPanels() {
    setMapOpen(false);
    setHelpOpen(false);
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
    if (['新手引导', '引导', 'tutorial', 'guide'].includes(key)) return showGuide;
    if (['自由对话', '对话', 'chat'].includes(key)) {
      return () => {
        if (!config.nlu.freeChat) {
          append('system', '自由对话未开启，请先在设置中启用。');
          return;
        }
        setChatMode(true);
      };
    }
    if (['游戏命令', '命令模式', 'command'].includes(key)) return () => setChatMode(false);
    if (['新游戏', '重新开始', 'restart'].includes(key)) return () => void newGame();
    if (['关闭', 'close'].includes(key)) return closeAllPanels;
    return null;
  }

  const send = async (text: string, mode: 'command' | 'chat' = chatMode ? 'chat' : 'command') => {
    const utterance = text.trim();
    if (!utterance || busy || exited) return;
    if (mode === 'command') {
      historyRef.current = [...historyRef.current, utterance].slice(-50);
      historyIndex.current = -1;
      historyDraft.current = '';
    }
    const action = uiActionFor(utterance);
    if (action) {
      append('user', utterance);
      setInput('');
      action();
      return;
    }
    if (mode === 'chat' && !config.nlu.freeChat) {
      append('system', '自由对话未开启，请先在设置中启用。');
      return;
    }
    const roomBefore = lastRoom.current || status.room;
    const utteranceDirection = directionFromCommand(utterance);
    if (utteranceDirection && roomBefore) {
      pendingMove.current = { from: roomBefore, direction: utteranceDirection };
    }
    append('user', utterance);
    setInput('');
    setBusy(true);
    try {
      if (mode === 'chat') {
        const history = messages
          .filter(
            (message): message is Message & { role: 'user' | 'assistant' } =>
              message.role === 'user' || message.role === 'assistant'
          )
          .slice(-8)
          .map((message) => ({ role: message.role, content: message.text }));
        const response: ChatResponse = await window.api.nluChat(utterance, history);
        append('assistant', response.reply);
        showWarning(response.warning);
        return;
      }
      const response: CommandResponse = await window.api.sendCommand(utterance);
      if (response.ok) {
        if (response.source !== 'rules') lastWarning.current = '';
        const direction = directionFromCommand(response.command) || utteranceDirection;
        if (direction && roomBefore) {
          pendingMove.current = { from: roomBefore, direction };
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
      append('system', `${mode === 'chat' ? '对话' : '命令'}失败：${(error as Error).message}`);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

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
    setMap(status.room ? recordVisit(next, status.room) : next);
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
      const commandKey = event.ctrlKey || event.metaKey;

      if (commandKey && event.key.toLowerCase() === 'm') {
        event.preventDefault();
        closeSoftPanels();
        setMapOpen(true);
        return;
      }
      if (commandKey && event.key.toLowerCase() === 'i') {
        if (saveModalOpen || settingsOpen) return;
        event.preventDefault();
        void openInventory();
        return;
      }
      if (commandKey && event.key.toLowerCase() === 's') {
        if (saveModalOpen || settingsOpen || inventoryOpen || mapOpen || helpOpen) return;
        event.preventDefault();
        void send('存档', 'command');
        return;
      }
      if (commandKey && event.key.toLowerCase() === 'o') {
        if (saveModalOpen || settingsOpen || inventoryOpen || mapOpen || helpOpen) return;
        event.preventDefault();
        void send('读档', 'command');
        return;
      }
      if (commandKey && event.key === ',') {
        event.preventDefault();
        closeSoftPanels();
        setSettingsOpen(true);
        return;
      }
      if ((commandKey && event.key === '/') || event.key === 'F1') {
        event.preventDefault();
        closeSoftPanels();
        setHelpOpen(true);
        return;
      }
      if (!typing && event.key === '?') {
        event.preventDefault();
        closeSoftPanels();
        setHelpOpen(true);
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
    settingsOpen,
    busy,
    exited,
    send,
  ]);

  const saveSettings = async () => {
    try {
      const saved = await window.api.setConfig(draft);
      setConfig(saved);
      if (!saved.nlu.freeChat) setChatMode(false);
      void window.api.nluStatus().then(setNluStatus).catch(() => undefined);
      setSettingsOpen(false);
    } catch (error) {
      setTestResult(`保存失败：${(error as Error).message}`);
    }
  };

  const testConnection = async () => {
    setTestResult('测试中…');
    try {
      await window.api.setConfig(draft);
      setConfig(draft);
      const result = await window.api.testNlu();
      setTestResult(result.ok ? `连接成功：${result.message}` : `连接失败：${result.message}`);
    } catch (error) {
      setTestResult(`连接失败：${(error as Error).message}`);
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
          ZORK I<span>中文版</span>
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
            onClick={() => {
              closeSoftPanels();
              setSettingsOpen(true);
            }}
            aria-label="打开设置"
            title="设置 (Ctrl+,)"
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
                <span className="dot" /> {chatMode ? '正在思考…' : '正在理解…'}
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
              aria-label={chatMode ? '自由对话输入' : '游戏命令输入'}
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="send"
              disabled={busy || exited || introVisible}
            />
          </form>
          <div className={`composer-hint engine-${engineState}`}>
            {chatMode
              ? '自由对话中 · 输入「游戏命令」切回 · 输入「帮助」查看指令与快捷键'
              : engineState === 'warming'
                ? '正在预热本地模型，首次命令可能稍慢 · 输入「帮助」查看指令与快捷键'
                : engineState === 'unavailable'
                  ? '当前为规则模式：模型未连接，常用命令仍可执行 · 输入「帮助」查看指令与快捷键'
                  : engineState === 'rules'
                    ? '当前为规则模式：未配置模型 · 输入「帮助」查看指令与快捷键'
                    : 'Enter 执行 · 中文自然语言 · 输入「帮助」查看指令与快捷键'}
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

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {settingsOpen && (
        <div className="modal-backdrop" onClick={() => setSettingsOpen(false)}>
          <div
            ref={settingsRef}
            tabIndex={-1}
            className="modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-body">
              <h2>设置</h2>

            <fieldset>
              <legend>自然语言理解</legend>
              <label>
                后端
                <select
                  value={draft.nlu.backend}
                  onChange={(event) =>
                    setNlu({
                      backend: event.target.value as AppConfig['nlu']['backend'],
                    })
                  }
                >
                  <option value="rules">仅规则映射（最快）</option>
                  <option value="local">本地 Qwen3-0.6B</option>
                  <option value="cloud">云端 OpenAI 兼容 API</option>
                </select>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={draft.nlu.freeChat}
                  onChange={(event) => setNlu({ freeChat: event.target.checked })}
                />
                启用自由对话（不执行游戏命令）
              </label>

              <label className="check">
                <input
                  type="checkbox"
                  checked={draft.nlu.local.enabled}
                  onChange={(event) =>
                    setNluEndpoint('local', { enabled: event.target.checked })
                  }
                />
                本地模型（llama.cpp / Ollama / LM Studio）
              </label>
              <label>
                本地地址
                <input
                  value={draft.nlu.local.baseUrl}
                  onChange={(event) =>
                    setNluEndpoint('local', { baseUrl: event.target.value })
                  }
                  placeholder="http://127.0.0.1:8080/v1"
                />
              </label>
              <label>
                本地模型名
                <input
                  value={draft.nlu.local.model}
                  onChange={(event) =>
                    setNluEndpoint('local', { model: event.target.value })
                  }
                  placeholder="qwen3-0.6b"
                />
              </label>
              <label>
                本地 API Key（可选）
                <input
                  type="password"
                  value={draft.nlu.local.apiKey}
                  onChange={(event) =>
                    setNluEndpoint('local', { apiKey: event.target.value })
                  }
                />
              </label>
              <div className="row">
                <label>
                  本地温度
                  <input
                    type="number"
                    min={0}
                    max={2}
                    step={0.1}
                    value={draft.nlu.local.temperature}
                    onChange={(event) =>
                      setNluEndpoint('local', {
                        temperature: Number(event.target.value),
                      })
                    }
                  />
                </label>
                <label>
                  本地超时（毫秒）
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={draft.nlu.local.timeoutMs}
                    onChange={(event) =>
                      setNluEndpoint('local', {
                        timeoutMs: Number(event.target.value),
                      })
                    }
                  />
                </label>
              </div>

              <label className="check">
                <input
                  type="checkbox"
                  checked={draft.nlu.cloud.enabled}
                  onChange={(event) =>
                    setNluEndpoint('cloud', { enabled: event.target.checked })
                  }
                />
                云端 API（OpenAI 兼容）
              </label>
              <label>
                云端地址
                <input
                  value={draft.nlu.cloud.baseUrl}
                  onChange={(event) =>
                    setNluEndpoint('cloud', { baseUrl: event.target.value })
                  }
                  placeholder="https://api.openai.com/v1"
                />
              </label>
              <label>
                云端模型名
                <input
                  value={draft.nlu.cloud.model}
                  onChange={(event) =>
                    setNluEndpoint('cloud', { model: event.target.value })
                  }
                  placeholder="gpt-4o-mini"
                />
              </label>
              <label>
                云端 API Key
                <input
                  type="password"
                  value={draft.nlu.cloud.apiKey}
                  onChange={(event) =>
                    setNluEndpoint('cloud', { apiKey: event.target.value })
                  }
                />
              </label>
              <p className="modal-note">
                Qwen3-0.6B 可用 llama.cpp 启动：
                <code>llama-server -m Qwen3-0.6B-Q4_K_M.gguf --port 8080</code>，
                地址填 <code>http://127.0.0.1:8080/v1</code>。
                云端模式会把输入发送到所填服务；模型不可用时自动退回规则映射。
              </p>
            </fieldset>

            <fieldset>
              <legend>翻译模型（可选）</legend>
              <label className="check">
                <input
                  type="checkbox"
                  checked={draft.llm.enabled}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      llm: { ...draft.llm, enabled: event.target.checked },
                    })
                  }
                />
                启用本地模型命令映射
              </label>
              <label>
                OpenAI 兼容地址
                <input
                  value={draft.llm.baseUrl}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      llm: { ...draft.llm, baseUrl: event.target.value },
                    })
                  }
                  placeholder="http://127.0.0.1:11434/v1"
                />
              </label>
              <label>
                模型名
                <input
                  value={draft.llm.model}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      llm: { ...draft.llm, model: event.target.value },
                    })
                  }
                  placeholder="qwen2.5:7b-instruct"
                />
              </label>
              <label>
                API Key（本地通常留空）
                <input
                  type="password"
                  value={draft.llm.apiKey}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      llm: { ...draft.llm, apiKey: event.target.value },
                    })
                  }
                />
              </label>
              <div className="row">
                <label>
                  温度
                  <input
                    type="number"
                    min={0}
                    max={2}
                    step={0.1}
                    value={draft.llm.temperature}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        llm: { ...draft.llm, temperature: Number(event.target.value) },
                      })
                    }
                  />
                </label>
                <label>
                  超时（毫秒）
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={draft.llm.timeoutMs}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        llm: { ...draft.llm, timeoutMs: Number(event.target.value) },
                      })
                    }
                  />
                </label>
              </div>
              <p className="modal-note">
                支持 Ollama、llama.cpp server、LM Studio 等 OpenAI 兼容本地服务。
                未启动时自动退回规则映射。
              </p>
            </fieldset>

            <fieldset>
              <legend>翻译</legend>
              <label>
                模式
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
                  <option value="tm+llm">翻译记忆 + 本地模型兜底</option>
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
                同时显示英文原文
              </label>
            </fieldset>

            <fieldset>
              <legend>界面</legend>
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
              <div className="theme-field">
                <span className="theme-label">主题</span>
                <div className="theme-switch" role="radiogroup" aria-label="主题">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={draft.ui.theme === 'dark'}
                    className={draft.ui.theme === 'dark' ? 'active' : ''}
                    onClick={() =>
                      setDraft({ ...draft, ui: { ...draft.ui, theme: 'dark' } })
                    }
                  >
                    黑底白字
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={draft.ui.theme === 'light'}
                    className={draft.ui.theme === 'light' ? 'active' : ''}
                    onClick={() =>
                      setDraft({ ...draft, ui: { ...draft.ui, theme: 'light' } })
                    }
                  >
                    白底黑字
                  </button>
                </div>
              </div>
              <label>
                字号：{draft.ui.fontSize}px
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
              <div className="modal-note">
                当前版本 {appVersion || '2.5.0.0'} · 自动更新尚未启用 ·{' '}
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
            </fieldset>

              {testResult && <p className="test-result">{testResult}</p>}
            </div>

            <div className="modal-actions">
              <button onClick={() => void testConnection()}>测试理解模型</button>
              <span className="spacer" />
              <button onClick={() => setSettingsOpen(false)}>取消</button>
              <button className="primary" onClick={() => void saveSettings()}>
                保存
              </button>
            </div>
          </div>
        </div>
      )}

      {introVisible && (
        <div
          className={`intro${introClosing ? ' intro-closing' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-label="进入 ZORK I"
        >
          <div className="intro-screen">
            <div className="intro-logo" role="img" aria-label="Zork I">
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
            <p className="intro-reset">中文重置版</p>
            <p className="intro-hint">按任意键进入游戏</p>
          </div>
        </div>
      )}
    </div>
  );
}
