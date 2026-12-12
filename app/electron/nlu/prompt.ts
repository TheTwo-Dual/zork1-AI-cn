import type { GlossaryEntry } from '../llm';
import type { ChatMessage, NluContext } from './types';

function recentText(context: NluContext): string {
  return (
    context.recent
      .slice(-4)
      .map((item) => `玩家：${item.zh} -> 命令：${item.en}`)
      .join('\n') || '（无）'
  );
}

export function commandMessages(
  utterance: string,
  context: NluContext,
  glossary: GlossaryEntry[],
  vocabulary: Set<string>
): ChatMessage[] {
  const words = [...vocabulary]
    .filter((word) => word.length > 1)
    .slice(0, 1200)
    .join(' ');
  const terms = glossary
    .filter((entry) => entry.type !== 'verb')
    .slice(0, 180)
    .map((entry) => `${entry.zh}=${entry.en}`)
    .join('; ');

  return [
    {
      role: 'system',
      content: `你是 Zork I（1983 Infocom 文字冒险）的中文命令前端。
把玩家的中文意图转换成游戏解析器能接受的英文命令。只输出 JSON，不要解释，也不要输出思考过程：
{"command":"take lantern","confidence":0.9,"clarify":null}
如果意图不明确，输出：
{"command":null,"confidence":0.3,"clarify":"用中文问一个简短的问题"}
规则：
- command 只能是小写英文，最多 6 个词。
- 只能使用下面词汇表中出现的英文词；专有名词和物品名用术语表里的英文。
- 方向用 north/south/east/west/northeast/northwest/southeast/southwest/up/down/in/out。
- 元命令用 look/inventory/score/save/restore/again/wait/quit/yes/no。
- 玩家说“它/那个”时，结合最近对话解析成明确名词；不确定就 clarify。
- 不要编造游戏里没有的物品或出口。`,
    },
    {
      role: 'user',
      content: `可用词汇：
${words}

参考术语：
${terms}

当前状态：
房间：${context.room || '未知'}
分数：${context.score}
步数：${context.turns}

最近对话：
${recentText(context)}

玩家输入：${utterance}`,
    },
  ];
}

export function chatMessages(
  utterance: string,
  context: NluContext,
  history: Array<{ role: 'user' | 'assistant'; content: string }>
): ChatMessage[] {
  return [
    {
      role: 'system',
      content: `你是 Zork I 中文版的游戏助手，可以自由聊天、解释规则、给提示、讨论攻略。
要求：
- 用简体中文回答，简洁自然。
- 可以建议玩家下一步输入什么，但不要假装已经执行命令。
- 不要编造游戏当前状态里没有发生的事件。
- 如果玩家想执行动作，提醒他切回“游戏命令”模式。
当前房间：${context.room || '未知'}
分数：${context.score}
步数：${context.turns}
最近命令：
${recentText(context)}`,
    },
    ...history.slice(-8),
    { role: 'user', content: utterance },
  ];
}
