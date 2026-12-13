import { useEffect, useRef, useState } from 'react';
import type {
  AppConfig,
  ChatResponse,
  CommandResponse,
  GameLine,
  GameSnapshot,
  NluStatus,
  StartResponse,
} from './types';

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

const ATMOSPHERE: Record<string, string> = {
  '白房子西侧': '木板门在风里发出干涩的轻响，邮箱的铁皮边缘已经起了锈。',
  '白房子北侧': '窗板把屋里的光挡得严严实实，只有风从木板缝里穿过。',
  '白房子南侧': '屋影落在草地上，南边的小路安静得有些过分。',
  '屋后': '厨房的窗透出一点暖光，门缝里飘来旧木头的气味。',
  '森林': '枝叶在头顶合拢，脚步声被厚厚的落叶吞掉。',
  '森林小径': '小径在树干之间蜿蜒，远处偶尔传来一声鸟鸣。',
  '树上': '风从枝桠间穿过，鸟巢就在伸手可及的地方。',
  '林间空地': '空地中央的草丛被踩出一条浅浅的痕迹。',
  '客厅': '壁炉里的灰早已冷透，奖杯柜在昏暗中泛着微光。',
  '厨房': '灶台冰冷，窗外的光落在剥落的墙纸上。',
  '阁楼': '屋梁低矮，灰尘在从缝隙漏下的光柱里缓慢浮动。',
  '地窖': '石壁渗着凉意，远处传来看不见的水声。',
  '石冢': '石堆沉默地立在荒野里，入口像一道黑色的伤口。',
  '巨魔房间': '空气里有铁锈和霉味，石壁被什么东西抓出深深的痕。',
};

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 15.2A8.5 8.5 0 0 1 8.8 4a8.5 8.5 0 1 0 11.2 11.2Z" />
    </svg>
  );
}

const QUICK_ACTIONS = [
  '看',
  '物品栏',
  '得分',
  '北',
  '南',
  '东',
  '西',
  '上',
  '下',
  '点灯',
  '存档',
  '读档',
  '拿…',
  '放…',
  '开…',
  '关…',
];

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [status, setStatus] = useState({ room: '', score: 0, turns: 0 });
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draft, setDraft] = useState<AppConfig>(DEFAULT_CONFIG);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [startInfo, setStartInfo] = useState<StartResponse | null>(null);
  const [exited, setExited] = useState(false);
  const [chatMode, setChatMode] = useState(false);
  const [nluStatus, setNluStatus] = useState<NluStatus | null>(null);
  const [debug, setDebug] = useState<{
    command?: string;
    source?: string;
    confidence?: number;
    warning?: string;
  }>({});
  const [introVisible, setIntroVisible] = useState(true);
  const messageId = useRef(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const specialNotice = useRef(false);
  const exitedRef = useRef(false);
  const lastWarning = useRef('');

  const append = (role: Role, text: string, extra: Partial<Message> = {}) => {
    setMessages((previous) => [
      ...previous,
      { id: messageId.current++, role, text, ...extra },
    ]);
  };

  const showWarning = (warning?: string) => {
    if (!warning || warning === lastWarning.current) return;
    lastWarning.current = warning;
    append('system', warning);
  };

  const handleSnapshot = (snapshot: GameSnapshot) => {
    const next: Message[] = [];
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
      setMessages(next);
      setExited(false);
    } else if (next.length) {
      setMessages((previous) => [...previous, ...next]);
    }

    setStatus({
      room: snapshot.room,
      score: snapshot.score,
      turns: snapshot.turns,
    });

    if (snapshot.exited && !exitedRef.current) {
      exitedRef.current = true;
      setExited(true);
      append('system', '游戏结束。点击“新游戏”重新开始。');
    }

    if (snapshot.special && !specialNotice.current) {
      specialNotice.current = true;
      append('system', '请在系统窗口中选择存档文件。');
    }
    if (!snapshot.special) specialNotice.current = false;
  };

  useEffect(() => {
    window.api.onSnapshot(handleSnapshot);
    window.api.onError((message) => append('system', `游戏错误：${message}`));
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
        setStartInfo(info);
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
    document.documentElement.dataset.theme = config.ui.theme;
    document.documentElement.style.colorScheme = config.ui.theme;
  }, [config.ui.theme]);

  useEffect(() => {
    const timer = window.setTimeout(() => setIntroVisible(false), 3600);
    const dismiss = () => setIntroVisible(false);
    window.addEventListener('pointerdown', dismiss, { once: true });
    window.addEventListener('keydown', dismiss, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('keydown', dismiss);
    };
  }, []);

  useEffect(() => {
    if (settingsOpen) {
      setDraft(config);
      setTestResult(null);
    }
  }, [settingsOpen, config]);

  const send = async (text: string, mode: 'command' | 'chat' = chatMode ? 'chat' : 'command') => {
    const utterance = text.trim();
    if (!utterance || busy || exited) return;
    if (mode === 'chat' && !config.nlu.freeChat) {
      append('system', '自由对话未开启，请先在设置中启用。');
      return;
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
        setDebug({
          command: response.command,
          source: response.source,
          confidence: response.confidence,
          warning: response.warning,
        });
        if (response.source !== 'rules') lastWarning.current = '';
        showWarning(response.warning);
      } else {
        setDebug({
          source: response.source,
          warning: response.warning,
        });
        append('system', response.clarify || '我没理解这句话，可以换一种说法。');
        showWarning(response.warning);
      }
    } catch (error) {
      append('system', `${mode === 'chat' ? '对话' : '命令'}失败：${(error as Error).message}`);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  const quick = (action: string) => {
    if (action.endsWith('…')) {
      setInput(action.replace('…', ' '));
      inputRef.current?.focus();
      return;
    }
    void send(action, 'command');
  };

  const newGame = async () => {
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
      setDebug({});
      exitedRef.current = false;
      setExited(false);
      append('system', '正在重新开始…');
    } catch (error) {
      append('system', `重新开始失败：${(error as Error).message}`);
    }
  };

  const toggleTheme = async () => {
    const theme: AppConfig['ui']['theme'] = config.ui.theme === 'dark' ? 'light' : 'dark';
    const next = { ...config, ui: { ...config.ui, theme } };
    setConfig(next);
    setDraft(next);
    try {
      await window.api.setConfig(next);
    } catch {
      // Theme still applies for this session even if persistence fails.
    }
  };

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

  const tmLabel = startInfo ? `${startInfo.tmSize} 条` : '—';
  const sourceLabel = (source?: string) => {
    if (source === 'local') return '本地 Qwen3-0.6B';
    if (source === 'cloud') return '云端 API';
    if (source === 'llm') return '模型';
    return '规则映射';
  };
  const nluLabel = nluStatus
    ? nluStatus.backend === 'rules'
      ? '规则映射'
      : `${nluStatus.label}${nluStatus.model ? ` · ${nluStatus.model}` : ''}`
    : '加载中…';
  const modeLabel =
    config.translation.mode === 'tm'
      ? '翻译记忆'
      : config.translation.mode === 'tm+llm'
        ? '翻译记忆 + 本地模型'
        : '仅英文';

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand">
            ZORK I <span>中文版</span>
          </div>
          <div className="brand-sub">THE GREAT UNDERGROUND EMPIRE</div>
        </div>
        <div className="statusbar">
          <span className="status-item status-room">
            <small>LOCATION</small>
            <strong>{status.room || '等待游戏开始…'}</strong>
          </span>
          <span className="status-item">
            <small>SCORE</small>
            <strong>{status.score}</strong>
          </span>
          <span className="status-item">
            <small>TURNS</small>
            <strong>{status.turns}</strong>
          </span>
        </div>
        <div className="top-actions">
          <button
            className="icon-button theme-toggle"
            onClick={() => void toggleTheme()}
            title={config.ui.theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
            aria-label={config.ui.theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
          >
            {config.ui.theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          <button
            className={chatMode ? 'active' : ''}
            onClick={() => setChatMode((value) => !value)}
            disabled={!config.nlu.freeChat}
            title={
              config.nlu.freeChat
                ? '在游戏命令和自由对话之间切换'
                : '请先在设置中启用自由对话'
            }
          >
            {chatMode ? '游戏命令' : '自由对话'}
          </button>
          <button onClick={() => void newGame()}>新游戏</button>
          <button onClick={() => setSettingsOpen(true)}>设置</button>
        </div>
      </header>

      <main className="main">
        <section className="game-panel">
          {status.room && (
            <div className="scene-strip" key={status.room}>
              <span className="scene-label">
                <span className="scene-glyph">✦</span> SCENE NOTE
              </span>
              <p>{ATMOSPHERE[status.room] ?? '光线在此处安静下来，远处传来石头与水的回声。'}</p>
            </div>
          )}
          <div className="transcript" ref={scrollRef}>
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
              onChange={(event) => setInput(event.target.value)}
              placeholder={
                chatMode
                  ? '自由对话：可以问规则、攻略、背景故事…'
                  : '用中文输入，例如：看看邮箱 / 往北走 / 拿灯笼'
              }
              disabled={busy || exited}
              autoFocus
            />
            <button type="submit" disabled={busy || exited || !input.trim()}>
              {busy ? (chatMode ? '思考中…' : '理解中…') : chatMode ? '对话' : '发送'}
            </button>
          </form>
          <div className="composer-hint">
            {chatMode
              ? '自由对话不会执行游戏命令 · 点击右上角“游戏命令”切回'
              : 'Enter 发送 · 中文自然语言 · 原版 Zork I 解析器保持不动'}
          </div>
        </section>

        <aside className="sidebar">
          <section className="card">
            <h3>状态</h3>
            <dl className="facts">
              <div>
                <dt>位置</dt>
                <dd>{status.room || '—'}</dd>
              </div>
              <div>
                <dt>分数</dt>
                <dd>{status.score}</dd>
              </div>
              <div>
                <dt>步数</dt>
                <dd>{status.turns}</dd>
              </div>
              <div>
                <dt>翻译记忆</dt>
                <dd>{tmLabel}</dd>
              </div>
              <div>
                <dt>翻译模式</dt>
                <dd>{modeLabel}</dd>
              </div>
              <div>
                <dt>理解引擎</dt>
                <dd>{nluLabel}</dd>
              </div>
              <div>
                <dt>自由对话</dt>
                <dd>{config.nlu.freeChat ? (chatMode ? '已开启 · 当前模式' : '已开启') : '未开启'}</dd>
              </div>
            </dl>
          </section>

          <section className="card">
            <h3>快捷动作</h3>
            <div className="quick-grid">
              {QUICK_ACTIONS.map((action) => (
                <button key={action} onClick={() => quick(action)} disabled={busy || exited}>
                  {action}
                </button>
              ))}
            </div>
          </section>

          <section className="card">
            <h3>调试</h3>
            <dl className="facts">
              <div>
                <dt>英文命令</dt>
                <dd className="mono">{debug.command || '—'}</dd>
              </div>
              <div>
                <dt>来源</dt>
                <dd>{debug.source ? sourceLabel(debug.source) : '—'}</dd>
              </div>
              <div>
                <dt>置信度</dt>
                <dd>{debug.confidence != null ? debug.confidence.toFixed(2) : '—'}</dd>
              </div>
            </dl>
            {debug.warning && <p className="warning">{debug.warning}</p>}
          </section>

          <section className="card hints">
            <h3>提示</h3>
            <p>“看看邮箱” → open mailbox</p>
            <p>“往北走” → north</p>
            <p>“用剑砍巨魔” → attack troll with sword</p>
            <p>自由对话可问规则、攻略和背景，不会执行游戏命令。</p>
            <p>模型不可用时会自动退回规则映射，游戏不会卡住。</p>
          </section>
        </aside>
      </main>

      {settingsOpen && (
        <div className="modal-backdrop" onClick={() => setSettingsOpen(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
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
              <label>
                主题
                <select
                  value={draft.ui.theme}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      ui: {
                        ...draft.ui,
                        theme: event.target.value as AppConfig['ui']['theme'],
                      },
                    })
                  }
                >
                  <option value="dark">夜幕 · 深色</option>
                  <option value="light">纸页 · 浅色</option>
                </select>
              </label>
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
        <div className="intro" role="presentation">
          <div className="intro-grain" />
          <div className="intro-glow" />
          <div className="intro-letterbox intro-letterbox-top" />
          <div className="intro-letterbox intro-letterbox-bottom" />
          <div className="intro-frame">
            <span className="intro-kicker">INFOCOM PRESENTS</span>
            <h1 className="intro-title" aria-label="ZORK I">
              <span>Z</span>
              <span>O</span>
              <span>R</span>
              <span>K</span>
              <em>I</em>
            </h1>
            <p className="intro-subtitle">THE GREAT UNDERGROUND EMPIRE</p>
            <div className="intro-rule">
              <i />
            </div>
            <p className="intro-cn">地下帝国 · 中文版</p>
            <p className="intro-hint">点击任意处进入</p>
          </div>
        </div>
      )}
    </div>
  );
}
