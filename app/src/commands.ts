export const COMMAND_HELP = [
  ['看', '观察四周'],
  ['北 / 南 / 东 / 西', '移动'],
  ['地图', '打开已探索地图'],
  ['物品栏', '打开物品栏'],
  ['存档', '打开存档槽'],
  ['读档', '打开读档槽'],
  ['设置', '打开设置'],
  ['诊断', '查看中文解析过程'],
  ['游戏命令', '切回游戏命令'],
  ['新手引导', '重新显示入门指引'],
  ['新游戏', '重新开始'],
  ['帮助', '显示本页'],
] as const;

export const COMMAND_NAMES = COMMAND_HELP.flatMap(([command]) =>
  command.includes(' / ') ? command.split(' / ') : [command]
);
