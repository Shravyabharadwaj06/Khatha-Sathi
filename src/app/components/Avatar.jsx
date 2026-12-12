import React from 'react';
import { initials } from '../lib/format.js';

export default function Avatar({ name, size = 44, className = '' }) {
  const seed = String(name || '?').charCodeAt(0) || 0;
  const tone = seed % 3;
  return (
    <span
      className={`avatar avatar--t${tone} ${className}`.trim()}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}
