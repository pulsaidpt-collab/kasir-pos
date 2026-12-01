import React from 'react';

interface IconProps {
  name: string;
  className?: string;
  filled?: boolean;
}

export const Icon: React.FC<IconProps> = ({ name, className = '', filled = false }) => {
  return (
    <span
      className={`material-symbols-rounded select-none leading-none ${className}`}
      style={filled ? { fontVariationSettings: "'FILL' 1, 'wght' 400, 'GRAD' 0, 'opsz' 20" } : undefined}
      aria-hidden="true"
    >
      {name}
    </span>
  );
};
