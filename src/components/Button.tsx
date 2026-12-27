import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react';
import { navigate } from '../router';
import { Icon, type IconName } from './Icon';

export type ButtonStyle = 'principal' | 'secondaire' | 'discret' | 'danger';

interface Look {
  look?: ButtonStyle;
  icon?: IconName;
  children: ReactNode;
}

type ButtonProps = Look & ButtonHTMLAttributes<HTMLButtonElement>;

export function Button({ look = 'principal', icon, children, className = '', ...props }: ButtonProps) {
  return (
    <button type="button" className={`button button-${look} ${className}`} {...props}>
      {icon && <Icon name={icon} size={22} />}
      <span>{children}</span>
    </button>
  );
}

interface LinkProps {
  to: string;
  replace?: boolean;
  className?: string;
  label?: string;
  current?: boolean;
  children: ReactNode;
}

export function Link({ to, replace, className, label, current, children }: LinkProps) {
  const follow = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    navigate(to, { replace });
  };
  return (
    <a
      href={`#${to}`}
      className={className}
      aria-label={label}
      aria-current={current ? 'page' : undefined}
      onClick={follow}
    >
      {children}
    </a>
  );
}

export function ButtonLink({
  look = 'principal',
  icon,
  children,
  ...props
}: Look & Pick<LinkProps, 'to' | 'replace'>) {
  return (
    <Link className={`button button-${look}`} {...props}>
      {icon && <Icon name={icon} size={22} />}
      <span>{children}</span>
    </Link>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  label: string;
}

export function IconButton({ icon, label, className = '', ...props }: IconButtonProps) {
  return (
    <button type="button" className={`icon-button ${className}`} aria-label={label} {...props}>
      <Icon name={icon} />
    </button>
  );
}

/** Un lien vers un autre site : il s'ouvre à part, l'appli reste où elle en est. */
export function ExternalLink({
  look = 'principal',
  href,
  children,
}: Pick<Look, 'look' | 'children'> & { href: string }) {
  return (
    <a className={`button button-${look}`} href={href} target="_blank" rel="noopener noreferrer">
      <Icon name="externe" size={22} />
      <span>{children}</span>
    </a>
  );
}
