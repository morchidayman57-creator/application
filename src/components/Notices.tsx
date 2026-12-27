interface NoticesProps {
  messages: readonly string[];
  /** « bad » : ce qui empêche de continuer. « warn » : ce qu'il faut relire. */
  look: 'bad' | 'warn';
}

export function Notices({ messages, look }: NoticesProps) {
  if (messages.length === 0) return null;
  return (
    <ul className={`notice notice-${look}`} role={look === 'bad' ? 'alert' : undefined}>
      {messages.map((message) => (
        <li key={message}>{message}</li>
      ))}
    </ul>
  );
}
