<?php
/**
 * Shared <head> and brand mark for every page.
 * $base = relative path from the page to the smashcourt/ folder ("." or "..").
 */

const THEMES = ['dark', 'light', 'simple', 'court'];   // Night Court, Daylight, Simplified, Centre Court

/** Theme chosen in Settings → Appearance (stored in settings.ui_theme). Used as <html data-theme>. */
function current_theme(): string
{
    static $t = null;
    if ($t === null) {
        try {
            $t = settings()['ui_theme'] ?? 'dark';
        } catch (Throwable $e) {
            $t = 'dark'; // DB down or column missing – keep the default look
        }
        if (!in_array($t, THEMES, true)) $t = 'dark';
    }
    return $t;
}

/** Colour palette behind the theme: Simplified reuses the Daylight colours with its own Overview layout. */
function theme_palette(): string
{
    return current_theme() === 'dark' ? 'dark' : 'light';
}

/** Attributes for <html>: data-theme = palette (drives the CSS colours), data-ui = the theme the admin picked. */
function theme_attrs(): string
{
    return 'data-theme="' . theme_palette() . '" data-ui="' . current_theme() . '"';
}

function page_head(string $title, string $base, bool $withCsrf = false): void
{
    $v = '?v=16'; // bump to bust the browser cache after editing CSS/JS
    ?>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="<?= current_theme() === 'court' ? '#f5f0e6' : (theme_palette() === 'light' ? '#e9ebec' : '#0a0d0e') ?>">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="SmashCourt">
<meta name="sc-base" content="<?= h($base) ?>">
<?php if ($withCsrf): ?><meta name="csrf-token" content="<?= h(csrf_token()) ?>">
<?php endif; ?>
<title><?= h($title) ?> · SmashCourt</title>
<link rel="manifest" href="<?= h($base) ?>/manifest.webmanifest">
<link rel="icon" href="<?= h($base) ?>/assets/img/logo.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="<?= h($base) ?>/assets/img/icon-192.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Unbounded:wght@400;500;600&display=swap">
<link rel="stylesheet" href="<?= h($base) ?>/assets/css/app.css<?= $v ?>">
<link rel="stylesheet" href="<?= h($base) ?>/assets/css/theme-light.css<?= $v ?>">
<?php if (current_theme() === 'light'): ?><link rel="stylesheet" href="<?= h($base) ?>/assets/css/daylight-overview.css<?= $v ?>">
<?php elseif (current_theme() === 'simple'): ?><link rel="stylesheet" href="<?= h($base) ?>/assets/css/simple-overview.css<?= $v ?>">
<?php elseif (current_theme() === 'court'): ?><link rel="stylesheet" href="<?= h($base) ?>/assets/css/court-theme.css<?= $v ?>">
<?php endif; ?>
<?php
}

function brand_mark(): string
{
    // shuttlecock in a lime tile
    return '<svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#c8f05a"/>
      <path d="M10 8.5 16 19l6-10.5" fill="none" stroke="#11160a" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M13 8 16 19 19 8M16 19V7.5" fill="none" stroke="#11160a" stroke-width="1.4"/>
      <path d="M11.5 12.5h9" stroke="#11160a" stroke-width="1.4"/>
      <circle cx="16" cy="22.5" r="3.4" fill="#11160a"/>
    </svg>';
}
