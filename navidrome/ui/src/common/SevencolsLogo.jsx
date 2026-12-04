import React from 'react'
import logoSrc from './sevencols-logo.png'

const SevencolsLogo = ({ size = 26, style }) => (
  <img
    src={logoSrc}
    alt="Sevencols Music"
    width={size}
    height={size}
    style={{
      width: size,
      height: size,
      objectFit: 'contain',
      display: 'block',
      ...style,
    }}
  />
)

export default SevencolsLogo
