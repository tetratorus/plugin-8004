import type { IAgentRuntime } from '@elizaos/core';

/**
 * Setting display configuration
 */
export interface SettingConfig {
    /** Setting key (env var name) */
    key: string;
    /** Human-readable description */
    description: string;
    /** Default value if not set */
    defaultValue?: string;
    /** Whether this is a secret (will be masked) */
    isSecret?: boolean;
    /** How to modify this setting */
    howToChange?: string;
}

/**
 * Plugin banner configuration
 */
export interface PluginBannerConfig {
    /** Plugin display name (max 60 chars for best display) */
    pluginName: string;
    /** Character name for context */
    characterName?: string;
    /** Settings to display */
    settings: SettingConfig[];
    /** Optional footer message */
    footer?: string;
    /** Custom ASCII art (array of strings, one per line) - overrides default header */
    asciiArt?: string[];
}

// Box width (content area, not including borders)
const WIDTH = 78;

/**
 * ANSI color codes
 */
const C = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    cyan: '\x1b[36m',
    blue: '\x1b[34m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    red: '\x1b[31m',
    magenta: '\x1b[35m',
    white: '\x1b[37m',
    gray: '\x1b[90m',
    brightCyan: '\x1b[96m',
    brightGreen: '\x1b[92m',
};

/**
 * Strip ANSI codes from string for length calculation
 */
function stripAnsi(str: string): string {
    return str.replace(/\x1b\[[0-9;]*m/g, '');
}

/**
 * Count wide characters (emojis render as 2 chars wide in terminals)
 */
function countWideChars(str: string): number {
    // Common status emojis that render as 2 chars wide
    const wideEmojis = /[\u{2705}\u{26A0}\u{FE0F}?\u{274C}\u{2714}\u{2718}\u{1F534}\u{1F535}\u{1F7E2}\u{1F7E1}]/gu;
    const matches = str.match(wideEmojis);
    return matches ? matches.length : 0;
}

/**
 * Get visible length (accounting for ANSI codes and wide emojis)
 */
function visibleLength(str: string): number {
    const clean = stripAnsi(str);
    return clean.length + countWideChars(clean);
}

/**
 * Pad string to specific length (accounting for ANSI codes)
 */
function pad(str: string, length: number, align: 'left' | 'center' | 'right' = 'left'): string {
    const visible = visibleLength(str);
    if (visible >= length) return str;

    const needed = length - visible;

    if (align === 'center') {
        const left = Math.floor(needed / 2);
        const right = needed - left;
        return ' '.repeat(left) + str + ' '.repeat(right);
    } else if (align === 'right') {
        return ' '.repeat(needed) + str;
    } else {
        return str + ' '.repeat(needed);
    }
}

/**
 * Truncate string to max visible length (strip ANSI first, then truncate)
 */
function truncate(str: string, maxLen: number): string {
    const clean = stripAnsi(str);
    if (clean.length <= maxLen) return str;
    return clean.substring(0, maxLen - 3) + '...';
}

/**
 * Mask sensitive value
 */
function maskValue(value: string): string {
    if (!value || value.length <= 4) return '***';
    return value.substring(0, 4) + '*'.repeat(Math.min(value.length - 4, 8));
}

/**
 * Create a bordered line
 */
function boxLine(content: string): string {
    const padded = pad(content, WIDTH);
    return `${C.gray}|${C.reset}${padded}${C.gray}|${C.reset}`;
}

/**
 * Create a border line
 */
function borderLine(char: '-' | '='): string {
    return `${C.gray}+${char.repeat(WIDTH)}+${C.reset}`;
}

/**
 * Create a separator line (inside the box)
 */
function separatorLine(): string {
    return `${C.gray}|${'-'.repeat(WIDTH)}|${C.reset}`;
}

/**
 * Center plain text in the box width
 */
function centerText(text: string): string {
    return pad(text, WIDTH, 'center');
}

/**
 * Process custom ASCII art - center each line while preserving ANSI codes
 */
function processAsciiArt(lines: string[]): string[] {
    return lines.map((line) => {
        const visible = visibleLength(line);
        if (visible >= WIDTH) {
            return truncate(line, WIDTH);
        }

        const needed = WIDTH - visible;
        const left = Math.floor(needed / 2);
        const right = needed - left;
        return ' '.repeat(left) + line + ' '.repeat(right);
    });
}

/**
 * Generate the settings table
 */
function generateSettingsTable(runtime: IAgentRuntime, settings: SettingConfig[]): string[] {
    const lines: string[] = [];

    if (settings.length === 0) {
        lines.push(`  ${C.dim}No configurable settings${C.reset}`);
        return lines;
    }

    // Column widths: 2 + 26 + 1 + 20 + 1 + 8 + 1 + 19 = 78
    const COL_NAME = 26;
    const COL_VALUE = 20;
    const COL_SOURCE = 8;
    const COL_MODIFY = 19;

    // Table header
    lines.push('');
    const headerName = `${C.bold}${C.cyan}SETTING${C.reset}`;
    const headerValue = `${C.bold}${C.cyan}VALUE${C.reset}`;
    const headerSource = `${C.bold}${C.cyan}SOURCE${C.reset}`;
    const headerModify = `${C.bold}${C.cyan}HOW TO CHANGE${C.reset}`;

    const headerLine =
        '  ' +
        pad(headerName, COL_NAME) +
        ' ' +
        pad(headerValue, COL_VALUE) +
        ' ' +
        pad(headerSource, COL_SOURCE) +
        ' ' +
        pad(headerModify, COL_MODIFY);
    lines.push(headerLine);
    lines.push(`  ${C.gray}${'─'.repeat(WIDTH - 4)}${C.reset}`);

    // Table rows
    for (const setting of settings) {
        const rawValue = runtime.getSetting(setting.key);
        const hasValue = rawValue !== undefined && rawValue !== null;
        const rawValueStr = hasValue ? String(rawValue) : undefined;
        const isUserSet = hasValue;
        const displayValue = rawValueStr ?? setting.defaultValue ?? '(not set)';
        const maskedValue = setting.isSecret && rawValueStr !== undefined ? maskValue(rawValueStr) : displayValue;

        // Setting name
        const nameText = truncate(setting.key, COL_NAME);
        const nameCell = `${C.yellow}${nameText}${C.reset}`;

        // Value
        const valueText = truncate(maskedValue, COL_VALUE);

        // Source
        const sourceColor = isUserSet ? C.green : C.dim;
        const sourceText = isUserSet ? 'USER' : 'DEFAULT';
        const sourceCell = `${sourceColor}${sourceText}${C.reset}`;

        // Modify hint
        const modifyText = truncate(setting.howToChange || '.env or character', COL_MODIFY);
        const modifyCell = `${C.dim}${modifyText}${C.reset}`;

        const row =
            '  ' +
            pad(nameCell, COL_NAME) +
            ' ' +
            pad(valueText, COL_VALUE) +
            ' ' +
            pad(sourceCell, COL_SOURCE) +
            ' ' +
            pad(modifyCell, COL_MODIFY);
        lines.push(row);

        // Description on next line
        if (setting.description) {
            const desc = truncate(setting.description, WIDTH - 6);
            lines.push(`    ${C.dim}${desc}${C.reset}`);
        }
    }

    return lines;
}

/**
 * Display plugin initialization banner with settings
 */
export function displayPluginBanner(runtime: IAgentRuntime, config: PluginBannerConfig): void {
    const output: string[] = [];

    // Top border
    output.push(borderLine('-'));

    // ASCII Art header
    if (config.asciiArt && config.asciiArt.length > 0) {
        const artLines = processAsciiArt(config.asciiArt);
        for (const line of artLines) {
            output.push(boxLine(line));
        }
    } else {
        // Default header
        const title = `[ ${config.pluginName} ]`;
        output.push(boxLine(centerText(title)));
    }

    // Character name
    if (config.characterName) {
        output.push(boxLine(centerText(`Character: ${config.characterName}`)));
    }

    // Separator
    output.push(separatorLine());

    // Settings table
    const tableLines = generateSettingsTable(runtime, config.settings);
    for (const line of tableLines) {
        output.push(boxLine(line));
    }

    // Footer
    if (config.footer) {
        output.push(separatorLine());
        const footerLines = config.footer.split('\n');
        for (const line of footerLines) {
            const trimmed = line.trim();
            if (trimmed) {
                // Color status indicators appropriately
                let color = C.dim;
                if (trimmed.startsWith('✅')) color = C.brightGreen;
                else if (trimmed.startsWith('⚠️')) color = C.yellow;
                else if (trimmed.startsWith('❌')) color = C.red;

                const footerText = `  ${color}${truncate(trimmed, WIDTH - 4)}${C.reset}`;
                output.push(boxLine(footerText));
            }
        }
    }

    // Bottom border
    output.push(borderLine('-'));

    // Output banner
    runtime.logger.info('\n' + output.join('\n'));
}

/**
 * Helper to create common setting configurations
 */
export function createSetting(
    key: string,
    description: string,
    defaultValue?: string,
    options?: { isSecret?: boolean; howToChange?: string }
): SettingConfig {
    return {
        key,
        description,
        defaultValue,
        isSecret: options?.isSecret || false,
        howToChange: options?.howToChange || '.env or character',
    };
}
