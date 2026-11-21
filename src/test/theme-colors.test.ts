import { describe, expect, it } from 'vitest';
import css from '../styles.css?raw';

function luminance(hex: string) {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
    .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(foreground: string, background: string) {
  const light = Math.max(luminance(foreground), luminance(background));
  const dark = Math.min(luminance(foreground), luminance(background));
  return (light + 0.05) / (dark + 0.05);
}

describe('SCM color semantics', () => {
  it('mempertahankan biru sebagai primary dan membatasi Nutrigo pada domain surfaces', () => {
    expect(css).toContain('--color-primary: var(--scm-blue-700)');
    expect(css).toContain('--color-interactive: var(--scm-blue-600)');
    expect(css).toContain('--color-food-surface: #fff2e8');
    expect(css).toContain('--color-nutrition-surface: #fff0c9');
    expect(css).not.toContain('--color-primary: #b5f56e');
    expect(css).not.toContain('--color-navigation: #61af06');
  });

  it('memakai foreground SCM yang terbaca pada soft Nutrigo surfaces', () => {
    expect(contrast('#0d1e38', '#fff2e8')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#0d1e38', '#fff0c9')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#0d1e38', '#fefcfb')).toBeGreaterThanOrEqual(4.5);
  });

  it('memakai surface biru-netral untuk context note dan pencarian', () => {
    expect(css).toContain('.context-note { display: flex; gap: 9px; padding: 11px 14px; border: 1px solid var(--color-info-border)');
    expect(css).toContain('background: var(--color-info-surface)');
    expect(css).toContain('.search-box:focus-within { border-color: var(--color-border-interactive); box-shadow: var(--focus-ring); }');
    expect(css).toContain('.lookup-search:focus-within { border-color: var(--color-border-interactive); box-shadow: var(--focus-ring); }');
  });
});
