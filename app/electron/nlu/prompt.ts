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

function observationText(context: NluContext): string {
  const text = context.observation?.trim();
  return text ? text.slice(-1200) : '（无）';
}

export function commandMessages(
  utterance: string,
  context: NluContext,
  glossary: GlossaryEntry[]
): ChatMessage[] {
  const terms = glossary
    .filter((entry) => entry.type !== 'verb')
    .slice(0, 60)
    .map((entry) => `${entry.zh}=${entry.en}`)
    .join('; ');

  return [
    {
      role: 'system',
      content: `你是 Zork I 中文命令前端。把玩家意图翻译成简短英文命令。只输出 JSON，不要解释：
{"command":"take lantern","confidence":0.9,"clarify":null}
无法确定时输出：
{"command":null,"confidence":0.3,"clarify":"用中文问一个简短的问题"}
示例：
看看邮箱 -> {"command":"open mailbox","confidence":0.9,"clarify":null}
往北走 -> {"command":"north","confidence":0.95,"clarify":null}
拿灯笼 -> {"command":"take lantern","confidence":0.9,"clarify":null}
把宝石放进袋子里 -> {"command":"put jewel in sack","confidence":0.9,"clarify":null}
用剑砍巨魔 -> {"command":"attack troll with sword","confidence":0.9,"clarify":null}
点灯 -> {"command":"turn on lamp","confidence":0.9,"clarify":null}
把灯点着 -> {"command":"turn on lamp","confidence":0.9,"clarify":null}
这里太黑了 -> {"command":"turn on lamp","confidence":0.85,"clarify":null}
看看周围 -> {"command":"look","confidence":0.95,"clarify":null}
爬上去 -> {"command":"climb","confidence":0.9,"clarify":null}
挥动权杖 -> {"command":"wave sceptre","confidence":0.9,"clarify":null}
上楼 -> {"command":"up","confidence":0.95,"clarify":null}
规则：
- command 只能是小写英文，最多 6 个词。
- 方向用 north/south/east/west/northeast/northwest/southeast/southwest/up/down/in/out。
- 元命令用 look/inventory/score/save/restore/again/wait/quit/yes/no。
- 玩家说“它/那个”时，结合最近对话解析成明确名词；不确定就 clarify。
- 不要编造游戏里没有的物品或出口。
- 如果玩家想“进入窗户/钻进窗户”，输出 enter window；只有明显只是查看窗户时才输出 examine window。`,
    },
    {
      role: 'user',
      content: `参考术语：${terms || '（无）'}

当前状态：
房间：${context.room || '未知'}
分数：${context.score}
步数：${context.turns}
可见物品：${context.visible?.join('、') || '（未识别）'}
场景事物：${context.scenery?.join('、') || '（未识别）'}
随身物品：${context.inventory?.join('、') || '（未查看）'}

最近对话：
${recentText(context)}

最近场景：
${observationText(context)}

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
