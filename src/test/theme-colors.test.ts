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
  it('memakai Forest & Copper sebagai brand tanpa mengambil alih warna status semantik', () => {
    expect(css).toContain('--color-primary: var(--scm-copper-700)');
    expect(css).toContain('--color-interactive: var(--scm-copper-700)');
    expect(css).toContain('--color-navigation: var(--scm-forest-900)');
    expect(css).toContain('--color-success-text: #19603a');
    expect(css).toContain('--color-warning-text: #744b0e');
    expect(css).toContain('--color-danger-text: #8e2027');
    expect(css).toContain('--color-info-text: var(--scm-blue-800)');
    expect(css).toContain('--color-food-surface: #fff2e8');
    expect(css).toContain('--color-nutrition-surface: #fff0c9');
  });

  it('memakai foreground hangat yang terbaca pada domain surfaces', () => {
    expect(contrast('#1f302b', '#fff2e8')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#1f302b', '#fff0c9')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#1f302b', '#fefcfb')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#ffffff', '#b45122')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#ffffff', '#0e3028')).toBeGreaterThanOrEqual(4.5);
  });

  it('memakai surface info terpisah serta focus copper untuk pencarian', () => {
    expect(css).toContain('.context-note { display: flex; gap: 9px; padding: 11px 14px; border: 1px solid var(--color-info-border)');
    expect(css).toContain('background: var(--color-info-surface)');
    expect(css).toContain('.search-box:focus-within { border-color: var(--color-border-interactive); box-shadow: var(--focus-ring); }');
    expect(css).toContain('.lookup-search:focus-within { border-color: var(--color-border-interactive); box-shadow: var(--focus-ring); }');
  });

  it('memberi chip borderless dengan surface cerah dan teks yang terbaca', () => {
    const tones = [
      ['#334155', '#e1e1e2'],
      ['#14532d', '#d3ff6e'],
      ['#5f3b00', '#f9ca65'],
      ['#5f1010', '#ef7973'],
      ['#06458f', '#83d8fe'],
    ];

    for (const [text, surface] of tones) {
      expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
      expect(css).toContain(surface);
    }
    expect(css).toContain('.chip { display: inline-flex; width: max-content; max-width: 100%; align-items: center; gap: 6px; padding: 5px 10px; border: 0;');
    expect(css).toContain('@media (forced-colors: active) { .chip { border: 1px solid CanvasText; background: Canvas; color: CanvasText; }');
  });
});

describe('SCM authenticated typography', () => {
  it('memakai skala tipografi terpusat yang dibatasi pada workspace aplikasi', () => {
    expect(css).toContain('--font-size-caption: .75rem');
    expect(css).toContain('--font-size-small: .8125rem');
    expect(css).toContain('--font-size-control: .875rem');
    expect(css).toContain('--font-size-body: .9375rem');
    expect(css).toContain('.app-shell { font-size: var(--font-size-body); line-height: 1.55; }');
    expect(css).toContain('.app-shell .data-table { font-size: var(--font-size-control); }');
    expect(css).toContain('.app-shell .field-help,');
    expect(css).toContain('.app-shell .dashboard-primary-copy > p,');
    expect(css).not.toContain('.login-page { font-size: var(--font-size-body)');
    expect(css).not.toContain('.field-shell { font-size: var(--font-size-body)');
  });
});
