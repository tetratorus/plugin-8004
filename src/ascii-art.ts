/**
 * ERC-8004 Plugin ASCII Art
 * Blockchain/Standard theme with chain links and certificate design
 */

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  cyan: '\x1b[36m',
  brightCyan: '\x1b[96m',
  green: '\x1b[32m',
  brightGreen: '\x1b[92m',
};

export const ERC8004_ART = [
  `${ANSI.cyan}        ⟐━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━⟐${ANSI.reset}`,
  `${ANSI.brightCyan}        ║  ${ANSI.bold}ERC-8004${ANSI.reset}${ANSI.brightCyan} ${ANSI.green}⟐${ANSI.brightCyan} ${ANSI.bold}${ANSI.brightGreen}REPUTATION${ANSI.reset}${ANSI.brightCyan}  ║${ANSI.reset}`,
  `${ANSI.cyan}        ║   ${ANSI.brightCyan}On-Chain Identity Standard${ANSI.cyan}   ║${ANSI.reset}`,
  `${ANSI.cyan}        ║  ${ANSI.brightCyan}Register${ANSI.cyan} • ${ANSI.brightCyan}Verify${ANSI.cyan} • ${ANSI.brightCyan}Trust${ANSI.cyan} • ${ANSI.brightCyan}Build${ANSI.cyan}  ║${ANSI.reset}`,
  `${ANSI.dim}${ANSI.cyan}        ⟐━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━⟐${ANSI.reset}`,
];

