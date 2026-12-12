import path from 'node:path';
import { app, BrowserWindow, dialog } from 'electron';
import type { FileFilter } from 'electron';
import { Dialog } from 'glkote-term/src/electrofs.js';

const FILTERS: Record<string, FileFilter[]> = {
  save: [{ name: 'Zork I 存档', extensions: ['glksave', 'sav'] }],
  data: [{ name: 'Glk 数据文件', extensions: ['glkdata'] }],
  transcript: [{ name: '文本文件', extensions: ['txt'] }],
  command: [{ name: '命令记录', extensions: ['txt'] }],
};

export class ElectronDialog extends Dialog {
  get_user_path() {
    return app.getPath('userData');
  }

  get_temp_path() {
    return app.getPath('temp');
  }

  log(message: string) {
    console.log('[glk]', message);
  }

  open(
    tosave: boolean,
    usage: string,
    _gameid: string,
    callback: (ref: { filename: string; usage: string } | null) => void
  ) {
    const win = BrowserWindow.getFocusedWindow();
    const filters = FILTERS[usage] ?? FILTERS.save;
    const defaultPath = path.join(
      app.getPath('documents'),
      usage === 'save' ? 'zork1-cn.glksave' : 'zork1-cn.txt'
    );

    const promise = tosave
      ? win
        ? dialog.showSaveDialog(win, { filters, defaultPath })
        : dialog.showSaveDialog({ filters, defaultPath })
      : win
        ? dialog.showOpenDialog(win, { filters, properties: ['openFile'] })
        : dialog.showOpenDialog({ filters, properties: ['openFile'] });

    promise
      .then((result) => {
        if (result.canceled) {
          callback(null);
          return;
        }
        const filename = 'filePath' in result ? result.filePath : result.filePaths?.[0];
        callback(filename ? { filename, usage } : null);
      })
      .catch(() => callback(null));
  }
}
