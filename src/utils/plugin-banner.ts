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

/**
 * ANSI color codes
 */
const ANSI = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',

    // Colors
    cyan: '\x1b[36m',
    blue: '\x1b[34m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    red: '\x1b[31m',
    magenta: '\x1b[35m',
    white: '\x1b[37m',
    gray: '\x1b[90m',

    // Bright colors
    brightCyan: '\x1b[96m',
    brightBlue: '\x1b[94m',
    brightGreen: '\x1b[92m',
    brightYellow: '\x1b[93m',
};

/**
 * Pad string to specific length
 */
function pad(str: string, length: number, align: 'left' | 'center' | 'right' = 'left'): string {
    const cleanStr = stripAnsi(str);
    const ansiExtra = str.length - cleanStr.length;

    if (cleanStr.length >= length) {
        return str;
    }

    const padding = length - cleanStr.length;

    if (align === 'center') {
        const leftPad = Math.floor(padding / 2);
        const rightPad = padding - leftPad;
        return ' '.repeat(leftPad) + str + ' '.repeat(rightPad);
    } else if (align === 'right') {
        return ' '.repeat(padding) + str;
    } else {
        return str + ' '.repeat(padding);
    }
}

/**
 * Strip ANSI codes from string for length calculation
 */
function stripAnsi(str: string): string {
    return str.replace(/\x1b\[[0-9;]*m/g, '');
}

/**
 * Truncate string to max length
 */
function truncate(str: string, maxLength: number, suffix: string = '...'): string {
    if (str.length <= maxLength) {
        return str;
    }
    return str.substring(0, maxLength - suffix.length) + suffix;
}

/**
 * Mask sensitive value
 */
function maskValue(value: string): string {
    if (!value || value.length < 4) {
        return '***';
    }
    return value.substring(0, 4) + '*'.repeat(Math.min(value.length - 4, 8));
}

/**
 * Generate a 2-row ANSI header for the plugin (default style)
 */
function generateHeader(pluginName: string, characterName?: string): string[] {
    const width = 78; // 80 cols minus 2 for borders
    const colors = [ANSI.cyan, ANSI.brightCyan, ANSI.blue, ANSI.brightBlue];

    // Create decorative top row with plugin name
    const nameLen = stripAnsi(pluginName).length;
    const leftPad = Math.floor((width - nameLen - 4) / 2);
    const rightPad = width - nameLen - 4 - leftPad;

    const row1 = `${ANSI.bold}${colors[0]}${' '.repeat(leftPad)}[ ${ANSI.brightCyan}${pluginName}${colors[0]} ]${' '.repeat(rightPad)}${ANSI.reset}`;

    // Create context row with character name if provided
    let row2: string;
    if (characterName) {
        const contextText = `Character: ${characterName}`;
        row2 = `${ANSI.dim}${ANSI.gray}${pad(contextText, width, 'center')}${ANSI.reset}`;
    } else {
        row2 = ' '.repeat(width);
    }

    return [row1, row2];
}

/**
 * Process custom ASCII art to fit in banner (pad/truncate to 78 chars)
 */
function processCustomArt(asciiArt: string[]): string[] {
    const width = 78;
    return asciiArt.map(line => {
        const cleanLine = stripAnsi(line);
        if (cleanLine.length >= width) {
            return truncate(line, width, '');
        }
        return pad(line, width, 'center');
    });
}

/**
 * Generate the settings table
 */
function generateSettingsTable(runtime: IAgentRuntime, settings: SettingConfig[]): string[] {
    const lines: string[] = [];

    if (settings.length === 0) {
        lines.push(`  ${ANSI.dim}No configurable settings${ANSI.reset}`);
        return lines;
    }

    // Table header
    lines.push('');
    lines.push(`  ${ANSI.bold}${ANSI.cyan}SETTING${ANSI.reset}                       ${ANSI.bold}${ANSI.cyan}VALUE${ANSI.reset}              ${ANSI.bold}${ANSI.cyan}SOURCE${ANSI.reset}  ${ANSI.bold}${ANSI.cyan}MODIFY${ANSI.reset}`);
    lines.push(`  ${ANSI.gray}${'─'.repeat(76)}${ANSI.reset}`);

    // Table rows
    for (const setting of settings) {
        const rawValue = runtime.getSetting(setting.key);
        const isUserSet = !!rawValue;
        const displayValue = rawValue || setting.defaultValue || '(not set)';
        const maskedValue = setting.isSecret && rawValue ? maskValue(rawValue) : displayValue;

        // Setting name (max 25 chars)
        const settingName = truncate(setting.key, 25);
        const nameCell = pad(`${ANSI.yellow}${settingName}${ANSI.reset}`, 32);

        // Value (max 18 chars)
        const valueCell = pad(truncate(maskedValue, 18), 26);

        // Source indicator
        const sourceColor = isUserSet ? ANSI.green : ANSI.dim;
        const sourceText = isUserSet ? 'USER' : 'DEFAULT';
        const sourceCell = `${sourceColor}${sourceText}${ANSI.reset}  `;

        // How to modify
        const modifyText = setting.howToChange || '.env';
        const modifyCell = `${ANSI.dim}${truncate(modifyText, 12)}${ANSI.reset}`;

        lines.push(`  ${nameCell} ${valueCell} ${sourceCell} ${modifyCell}`);

        // Description on next line if provided
        if (setting.description) {
            const desc = truncate(setting.description, 74);
            lines.push(`    ${ANSI.dim}${desc}${ANSI.reset}`);
        }
    }

    return lines;
}

/**
 * Display plugin initialization banner with settings
 */
export function displayPluginBanner(runtime: IAgentRuntime, config: PluginBannerConfig): void {
    const border = `+${'-'.repeat(78)}+`;
    const emptyLine = `|${' '.repeat(78)}|`;

    const output: string[] = [];

    // Top border
    output.push(`${ANSI.gray}${border}${ANSI.reset}`);

    // Header - custom ASCII art or default
    if (config.asciiArt && config.asciiArt.length > 0) {
        const artLines = processCustomArt(config.asciiArt);
        for (const artLine of artLines) {
            output.push(`${ANSI.gray}|${ANSI.reset}${artLine}${ANSI.gray}|${ANSI.reset}`);
        }
        // Add character name if provided
        if (config.characterName) {
            const contextText = `Character: ${config.characterName}`;
            const contextRow = `${ANSI.dim}${ANSI.gray}${pad(contextText, 78, 'center')}${ANSI.reset}`;
            output.push(`${ANSI.gray}|${ANSI.reset}${contextRow}${ANSI.gray}|${ANSI.reset}`);
        }
    } else {
        // Default header (2 rows)
        const [headerRow1, headerRow2] = generateHeader(config.pluginName, config.characterName);
        output.push(`${ANSI.gray}|${ANSI.reset}${headerRow1}${ANSI.gray}|${ANSI.reset}`);
        output.push(`${ANSI.gray}|${ANSI.reset}${headerRow2}${ANSI.gray}|${ANSI.reset}`);
    }

    // Separator
    output.push(`${ANSI.gray}|${'-'.repeat(78)}|${ANSI.reset}`);

    // Settings table
    const tableLines = generateSettingsTable(runtime, config.settings);
    for (const line of tableLines) {
        const cleanLine = stripAnsi(line);
        const paddedLine = pad(line, 78);
        output.push(`${ANSI.gray}|${ANSI.reset}${paddedLine}${ANSI.gray}|${ANSI.reset}`);
    }

    // Footer if provided
    if (config.footer) {
        output.push(`${ANSI.gray}|${'-'.repeat(78)}|${ANSI.reset}`);
        const footerLines = config.footer.split('\n');
        for (const footerLine of footerLines) {
            const truncated = truncate(footerLine.trim(), 74);
            const padded = pad(`  ${ANSI.dim}${truncated}${ANSI.reset}`, 78);
            output.push(`${ANSI.gray}|${ANSI.reset}${padded}${ANSI.gray}|${ANSI.reset}`);
        }
    }

    // Bottom border
    output.push(`${ANSI.gray}${border}${ANSI.reset}`);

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
        howToChange: options?.howToChange || '.env',
    };
}

