import React from 'react';

/**
 * The app's only button. Variants: primary (green), secondary (paper), ghost (bare),
 * mic (saffron, reserved for listening). Red is never a button colour.
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  icon: Icon = null,
  iconRight: IconRight = null,
  full = false,
  className = '',
  type = 'button',
  ...rest
}) {
  return (
    <button
      type={type}
      className={[
        'btn',
        `btn--${variant}`,
        `btn--${size}`,
        full ? 'btn--full' : '',
        className
      ].filter(Boolean).join(' ')}
      {...rest}
    >
      {Icon ? <Icon size={size === 'lg' ? 24 : 20} strokeWidth={2.2} aria-hidden="true" /> : null}
      <span className="btn__label">{children}</span>
      {IconRight ? <IconRight size={size === 'lg' ? 24 : 20} strokeWidth={2.2} aria-hidden="true" /> : null}
    </button>
  );
}
