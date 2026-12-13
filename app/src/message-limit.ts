export const MAX_MESSAGES = 600;

export function trimMessages<T>(messages: T[]): T[] {
  return messages.length > MAX_MESSAGES ? messages.slice(-MAX_MESSAGES) : messages;
}
