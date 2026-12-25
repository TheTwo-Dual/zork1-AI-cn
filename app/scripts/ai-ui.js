const $ = (id) => document.getElementById(id);
      const fields = [...document.querySelectorAll('[data-key]')];
      const token = new URLSearchParams(location.hash.slice(1)).get('token') || '';
      let running = false;

      if (navigator.userAgent.includes('Electron')) {
        $('openWindow').style.display = 'none';
      }

      function setToast(text, kind = '') {
        const toast = $('toast');
        toast.textContent = text;
        toast.className = `toast ${kind}`;
      }

      function setStatus(nextRunning) {
        running = nextRunning;
        $('statusDot').className = `dot ${running ? 'running' : ''}`;
        $('statusText').textContent = running ? '运行中' : '未运行';
        $('start').disabled = running;
        $('stop').disabled = !running;
        $('save').disabled = running;
      }

      function fill(config, detectedGame = '', hasApiKey = false) {
        for (const field of fields) {
          const key = field.dataset.key;
          const value = config[key];
          if (key === 'llmApiKey') {
            field.value = '';
            field.placeholder = hasApiKey ? '已保存，留空保持不变' : '本地接口通常不需要';
          } else if (field.type === 'checkbox') field.checked = Boolean(value);
          else field.value = value ?? '';
        }
        if (!config.gameExe && detectedGame) {
          const field = fields.find((item) => item.dataset.key === 'gameExe');
          if (field) field.value = detectedGame;
        }
      }

      function collect() {
        const config = {};
        for (const field of fields) {
          const key = field.dataset.key;
          if (field.type === 'checkbox') config[key] = field.checked;
          else if (field.type === 'number') config[key] = Number(field.value || 0);
          else config[key] = field.value.trim();
        }
        return config;
      }

      function appendLog(text) {
        if (!text) return;
        const log = $('log');
        const atBottom = log.scrollTop + log.clientHeight >= log.scrollHeight - 24;
        log.textContent += text.endsWith('\n') ? text : `${text}\n`;
        if (atBottom) log.scrollTop = log.scrollHeight;
      }

      async function request(path, options = {}) {
        const headers = new Headers(options.headers || {});
        headers.set('Authorization', `Bearer ${token}`);
        const response = await fetch(path, { ...options, headers });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.ok === false) throw new Error(data.error || `HTTP ${response.status}`);
        return data;
      }

      async function storeApiKey(config) {
        if (!config.llmApiKey) return false;
        if (!window.zorkSecrets?.set) return false;
        try {
          await window.zorkSecrets.set(config.llmApiKey);
          return true;
        } catch {
          return false;
        }
      }

      async function load() {
        try {
          const data = await request('/api/config');
          $('configPath').textContent = `配置：${data.configPath}`;
          fill(data.config, data.detectedGame, Boolean(data.hasApiKey));
          setStatus(Boolean(data.running));
          if (data.logs?.length) {
            $('log').textContent = '';
            for (const line of data.logs) appendLog(line);
          }
        } catch (error) {
          setToast(`读取配置失败：${error.message}`, 'err');
        }
      }

      async function save() {
        try {
          const payload = collect();
          const stored = await storeApiKey(payload);
          const data = await request('/api/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          fill(data.config, '', Boolean(data.hasApiKey));
          setToast(
            payload.llmApiKey && !stored
              ? '配置已保存；当前环境无法持久化 API Key，本次会话仍可使用。'
              : '配置已保存。',
            'ok'
          );
        } catch (error) {
          setToast(`保存失败：${error.message}`, 'err');
        }
      }

      async function start() {
        setToast('正在启动…');
        $('log').textContent = '';
        try {
          const payload = collect();
          await storeApiKey(payload);
          const data = await request('/api/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          fill(data.config, '', Boolean(data.hasApiKey));
          setStatus(true);
          setToast('已开始，日志会显示在右侧。', 'ok');
        } catch (error) {
          setToast(`启动失败：${error.message}`, 'err');
          appendLog(`启动失败：${error.message}`);
        }
      }

      async function openWindow() {
        try {
          const data = await request('/api/open-window', { method: 'POST' });
          setToast(data.opened ? '已打开独立窗口。' : '未能自动打开，请手动访问当前地址。', data.opened ? 'ok' : 'err');
        } catch (error) {
          setToast(`打开窗口失败：${error.message}`, 'err');
        }
      }

      async function loadPrompt() {
        try {
          const data = await request('/api/prompt');
          const field = fields.find((item) => item.dataset.key === 'systemPrompt');
          if (field) field.value = data.prompt || '';
          setToast('已载入内置提示词，保存后生效。', 'ok');
        } catch (error) {
          setToast(`读取提示词失败：${error.message}`, 'err');
        }
      }

      function clearPrompt() {
        const field = fields.find((item) => item.dataset.key === 'systemPrompt');
        if (field) field.value = '';
        setToast('已恢复为内置提示词，保存后生效。', 'ok');
      }

      async function stop() {
        setToast('正在停止…');
        try {
          const data = await request('/api/stop', { method: 'POST' });
          setStatus(Boolean(data.running));
          setToast(data.running ? '仍在停止，请稍候…' : '已停止。', data.running ? '' : 'ok');
        } catch (error) {
          setToast(`停止失败：${error.message}`, 'err');
        }
      }

      $('openWindow').addEventListener('click', openWindow);
      $('loadPrompt').addEventListener('click', loadPrompt);
      $('clearPrompt').addEventListener('click', clearPrompt);
      $('save').addEventListener('click', save);
      $('start').addEventListener('click', start);
      $('stop').addEventListener('click', stop);
      $('reload').addEventListener('click', load);
      $('clearLog').addEventListener('click', () => { $('log').textContent = ''; });

      const events = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
      events.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'status') setStatus(Boolean(message.running));
          if (message.type === 'log') appendLog(message.text);
          if (message.type === 'snapshot') {
            setStatus(Boolean(message.running));
            if (Array.isArray(message.logs) && !$('log').textContent) {
              for (const line of message.logs) appendLog(line);
            }
          }
        } catch {
          // Ignore malformed events.
        }
      };

      void load();
