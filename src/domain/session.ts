/*
 * La file d'attente d'une séance.
 * Une carte ratée revient quelques cartes plus loin, jusqu'à ce qu'elle soit réussie.
 */

/** Nombre de cartes entre une erreur et la nouvelle tentative. */
export const RETRY_GAP = 4;

export interface QueueEntry {
  itemId: string;
  /** Vrai quand la carte revient après une erreur dans la même séance. */
  retry: boolean;
}

export interface Session {
  queue: QueueEntry[];
  total: number;
  done: number;
}

export function startSession(itemIds: readonly string[]): Session {
  return {
    queue: itemIds.map((itemId) => ({ itemId, retry: false })),
    total: itemIds.length,
    done: 0,
  };
}

export function answerCurrent(session: Session, success: boolean): Session {
  const [current, ...rest] = session.queue;
  if (!current) return session;
  if (success) return { ...session, queue: rest, done: session.done + 1 };
  const again: QueueEntry = { itemId: current.itemId, retry: true };
  return { ...session, queue: [...rest.slice(0, RETRY_GAP), again, ...rest.slice(RETRY_GAP)] };
}

/** Retire une carte supprimée pendant la séance. */
export function dropCard(session: Session, itemId: string): Session {
  const queue = session.queue.filter((entry) => entry.itemId !== itemId);
  if (queue.length === session.queue.length) return session;
  return { ...session, queue, total: session.total - 1 };
}
