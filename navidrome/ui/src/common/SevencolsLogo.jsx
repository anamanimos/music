import React from 'react'

const SevencolsLogo = ({ size = 20, color = '#0A0A0A', style }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 100 100"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    style={style}
  >
    <rect x="22" y="22" width="56" height="12" rx="6" fill={color} />
    <polygon points="62,27 76,27 48,74 34,74" fill={color} />
    <ellipse cx="38" cy="72" rx="11" ry="8.5" fill={color} />
    <rect x="61" y="49" width="7" height="28" rx="3.5" fill={color} />
    <rect x="72" y="41" width="7" height="36" rx="3.5" fill={color} />
  </svg>
)

export default SevencolsLogo
